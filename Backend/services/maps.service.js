const { HttpError } = require('../utils/http');
const ttlCache = require('../utils/ttlCache');
const { siteUrl } = require('../utils/config');
const knownPlaces = require('./places.service');

// Free, key-less OpenStreetMap services:
//  - Photon: place search while typing, and names of points. It refuses many cloud hosts.
//  - Nominatim: the same, but only when a person asks for it. Its rules forbid search
//    while typing and more than one request a second.
//  - OSRM: driving distance, time and the route line
// All are shared public servers meant for light use, so answers are cached.
const photonUrl = () => process.env.PHOTON_URL || 'https://photon.komoot.io';
// NOMINATIM_URL=off stops using it
const nominatimUrl = () => process.env.NOMINATIM_URL || 'https://nominatim.openstreetmap.org';
const osrmUrl = () => process.env.OSRM_URL || 'https://router.project-osrm.org';
const country = () => process.env.MAPS_COUNTRY ?? 'IN';

const placeCache = ttlCache();
const routeCache = ttlCache();

const MAX_TRIP_KM = 150;
const MIN_TRIP_METERS = 100;
// OSRM assumes empty roads; city traffic takes roughly this much longer.
const TRAFFIC_FACTOR = 1.5;
// Used only when OSRM is unreachable: roads are longer than a straight line.
const DETOUR_FACTOR = 1.35;
const CITY_SPEED_MPS = 25 / 3.6;

async function getJson(url, patience = 8000) {
    const response = await fetch(url, {
        headers: { 'User-Agent': process.env.MAPS_USER_AGENT || `ride-app/1.0 (+${siteUrl()})` },
        signal: AbortSignal.timeout(patience),
    });
    if (!response.ok) throw Object.assign(new Error(`${new URL(url).host} answered ${response.status}`), { status: response.status });
    return response.json();
}

// Leaves a service alone after it failed: for an hour if it said no, else for a minute.
function careful(name) {
    let until = 0;
    const ask = async (url, patience) => {
        if (Date.now() < until) throw new Error(`${name} is resting`);
        try {
            return await getJson(url, patience);
        } catch (err) {
            until = Date.now() + ([ 401, 403, 429 ].includes(err.status) ? 60 : 1) * 60 * 1000;
            console.error(`${name} failed:`, err.message, err.cause?.code || '');
            throw err;
        }
    };
    ask.reset = () => { until = 0; };
    return ask;
}
const askPhoton = careful('Photon');
const askNominatim = careful('Nominatim');

// One request a second for the whole app
let nextTurn = 0;
async function nominatim(path, params) {
    if (nominatimUrl() === 'off') throw new Error('Nominatim is off');
    const turn = Math.max(Date.now(), nextTurn);
    if (turn - Date.now() > 5000) throw new Error('Too many people are searching');
    nextTurn = turn + 1100;
    await new Promise(resolve => setTimeout(resolve, turn - Date.now()));
    return askNominatim(`${nominatimUrl()}/${path}?${new URLSearchParams({ ...params, format: 'jsonv2', addressdetails: '1', 'accept-language': 'en' })}`);
}

// Straight-line distance in metres
function distanceBetween(a, b) {
    const rad = degrees => degrees * Math.PI / 180;
    const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2
        + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
    return 2 * 6371000 * Math.asin(Math.sqrt(h));
}

// Photon feature -> { address, lat, lng }
function toPlace({ properties: p, geometry }) {
    const street = [ p.housenumber, p.street ].filter(Boolean).join(' ');
    const parts = [ p.name, street, p.locality, p.district, p.city, p.state ].filter(Boolean);
    return {
        address: [ ...new Set(parts) ].join(', '),
        lat: geometry.coordinates[ 1 ],
        lng: geometry.coordinates[ 0 ],
    };
}

// Nominatim result -> { address, lat, lng }
function fromNominatim({ name, address: a = {}, lat, lon }) {
    const parts = [ name, [ a.house_number, a.road ].filter(Boolean).join(' '), a.neighbourhood || a.hamlet, a.suburb || a.village, a.city || a.town, a.state ];
    return { address: [ ...new Set(parts.filter(Boolean)) ].join(', '), lat: Number(lat), lng: Number(lon) };
}

const distinct = places => [ ...new Map(places.filter(p => p.address).map(p => [ p.address, p ])).values() ].slice(0, 6);

// For the "search everywhere" button: one request for one press
async function searchEverywhere(input) {
    const q = input.trim().toLowerCase();
    const cached = placeCache.get(`all:${q}`);
    if (cached) return cached;
    let found;
    try {
        found = await nominatim('search', { q, limit: '10', ...(country() && { countrycodes: country().toLowerCase() }) });
    } catch {
        throw new HttpError(502, 'Place search is not responding. Try again in a moment.');
    }
    const places = distinct(found.map(fromNominatim));
    placeCache.set(`all:${q}`, places);
    return places;
}

async function searchPlaces(input, near) {
    const params = new URLSearchParams({ q: input.trim(), limit: '12', lang: 'en' });
    if (near) {
        // Rounded so people in the same area share cached answers
        params.set('lat', near.lat.toFixed(1));
        params.set('lon', near.lng.toFixed(1));
    }

    const key = params.toString().toLowerCase();
    const cached = placeCache.get(key);
    if (cached) return cached;

    let data;
    try {
        data = await askPhoton(`${photonUrl()}/api/?${params}`, 3000);
    } catch {
        return knownPlaces.search(input, near);
    }

    const places = distinct(data.features
        .filter(feature => !country() || feature.properties.countrycode === country())
        .map(toPlace));
    placeCache.set(key, places);
    return places;
}

async function reverseGeocode({ lat, lng }) {
    const params = new URLSearchParams({ lat: lat.toFixed(4), lon: lng.toFixed(4), lang: 'en' });
    const key = `reverse:${params}`;
    let address = placeCache.get(key);

    if (!address) {
        try {
            const data = await askPhoton(`${photonUrl()}/reverse?${params}`, 3000);
            address = data.features[ 0 ] && toPlace(data.features[ 0 ]).address;
        } catch {
            address = await nominatim('reverse', { lat: lat.toFixed(4), lon: lng.toFixed(4), zoom: '18' })
                .then(place => {
                    // Only a city says too little to find someone
                    const a = place.address || {};
                    const exact = place.name || a.road || a.neighbourhood || a.hamlet || a.suburb || a.village;
                    return (!exact && knownPlaces.near(lat, lng)) || (place.lat && fromNominatim(place).address);
                }).catch(() => '');
        }
        if (address) placeCache.set(key, address);
    }
    // The point itself is what matters, so a missing name is not an error.
    return { address: address || knownPlaces.near(lat, lng) || `Pinned location (${lat.toFixed(4)}, ${lng.toFixed(4)})`, lat, lng };
}

// { distance: metres, duration: seconds, route: [[lat, lng], ...], estimated }
async function getRoute(from, to) {
    const straight = distanceBetween(from, to);
    if (straight > MAX_TRIP_KM * 1000) {
        throw new HttpError(400, `Trips are limited to ${MAX_TRIP_KM} km. Pick a closer destination.`);
    }

    const point = p => `${p.lng.toFixed(5)},${p.lat.toFixed(5)}`;
    const key = `${point(from)};${point(to)}`;
    const cached = routeCache.get(key);
    if (cached) return cached;

    try {
        const data = await getJson(
            `${osrmUrl()}/route/v1/driving/${key}?overview=full&geometries=geojson`
        );
        const best = data.routes?.[ 0 ];
        if (!best) throw new Error('no route in the answer');

        const result = {
            distance: Math.round(best.distance),
            duration: Math.round(best.duration * TRAFFIC_FACTOR),
            route: thin(best.geometry.coordinates.map(([ lng, lat ]) => [ lat, lng ])),
            estimated: false,
        };
        routeCache.set(key, result);
        return result;
    } catch (err) {
        console.error('Routing failed, using an estimate:', err.message);
        const distance = Math.round(straight * DETOUR_FACTOR);
        return {
            distance,
            duration: Math.round(distance / CITY_SPEED_MPS),
            route: [ [ from.lat, from.lng ], [ to.lat, to.lng ] ],
            estimated: true,
        };
    }
}

// Long routes have thousands of points; a few hundred draw the same line.
function thin(points, max = 300) {
    if (points.length <= max) return points;
    const step = (points.length - 1) / (max - 1);
    return Array.from({ length: max }, (_, i) => points[ Math.round(i * step) ]);
}

async function getTripRoute(pickup, destination) {
    if (distanceBetween(pickup, destination) < MIN_TRIP_METERS) {
        throw new HttpError(400, 'Pickup and destination are the same place.');
    }
    return getRoute(pickup, destination);
}

module.exports = {
    distanceBetween, searchPlaces, searchEverywhere, reverseGeocode, getRoute, getTripRoute,
    clearCaches: () => { placeCache.clear(); routeCache.clear(); askPhoton.reset(); askNominatim.reset(); },
};
