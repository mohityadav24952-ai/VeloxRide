const places = require('../data/places.json');

// Suggestions without any outside service: places around Dehradun, Mussoorie, Rishikesh
// and Haridwar from OpenStreetMap (ODbL), collected by tools/places.py.
const CENTRE = { lat: 30.32, lng: 78.04 };
const REGION_KM = 80;

const words = text => text.normalize('NFD').replace(/[\u0300-\u036f'’]/g, '').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
const km = (a, b) => Math.hypot(a.lat - b.lat, (a.lng - b.lng) * 0.863) * 111.2;

const index = places.map(([ address, lat, lng, rank, other ]) => {
    const title = words(address.split(', ')[ 0 ]);
    const main = title.filter(word => ![ 'of', 'the', 'and' ].includes(word));
    return { address, lat, lng, rank, title, short: main.length > 2 ? main.map(w => w[ 0 ]).join('') : '', all: [ ...words(address), ...words(other) ] };
});

// Every word that was typed must start a word of the place. "fri" also finds
// Forest Research Institute.
function search(input, near) {
    const typed = words(input);
    if (!typed.length || (near && km(near, CENTRE) > REGION_KM)) return [];

    return index
        .filter(place => place.short === typed[ 0 ] && typed.length === 1
            || typed.every(part => place.all.some(word => word.startsWith(part))))
        .map(place => {
            const inTitle = typed.filter(part => place.title.some(word => word.startsWith(part))).length / typed.length;
            const exact = typed.join(' ') === place.title.join(' ') || place.short === typed[ 0 ];
            const starts = place.title.join(' ').startsWith(typed.join(' '));
            return { place, score: place.rank + inTitle * 6 + (exact ? 5 : 0) + (starts ? 3 : 0) - km(near || CENTRE, place) / 4 };
        })
        .sort((a, b) => b.score - a.score)
        .slice(0, 6)
        .map(({ place: { address, lat, lng } }) => ({ address, lat, lng }));
}

// "Near ..." for a point, when no service can name it
function near(lat, lng) {
    let best = null;
    for (const place of index) {
        const away = km(place, { lat, lng });
        if (away < 0.6 && (!best || away < best.away)) best = { place, away };
    }
    return best ? `Near ${best.place.address}` : '';
}

module.exports = { search, near };
