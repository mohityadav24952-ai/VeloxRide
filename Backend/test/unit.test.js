const { test, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const maps = require('../services/maps.service');
const { calculateFare, generateOtp } = require('../services/ride.service');
const { isValidSignature } = require('../services/payment.service');
const { pointsAlong } = require('../services/demo.service');

const realFetch = globalThis.fetch;
afterEach(() => {
    globalThis.fetch = realFetch;
    maps.clearCaches();
});
const answer = data => { globalThis.fetch = async () => ({ ok: true, json: async () => data }); };
const A = { lat: 30.3244, lng: 78.0418 };
const B = { lat: 30.2880, lng: 77.9980 };

test('fare for 5 km and 15 minutes', () => {
    assert.deepEqual(calculateFare({ distance: 5000, duration: 900 }), { auto: 110, car: 170, moto: 83 });
});

test('OTP is always 6 digits', () => {
    for (let i = 0; i < 1000; i++) assert.match(generateOtp(), /^\d{6}$/);
});

test('place search keeps Indian places and removes duplicates', async () => {
    const feature = (name, countrycode) => ({
        properties: { name, street: 'Rajpur Road', city: 'Dehradun', state: 'Uttarakhand', countrycode },
        geometry: { coordinates: [ 78.04, 30.32 ] },
    });
    answer({ features: [ feature('Clock Tower', 'IN'), feature('Clock Tower', 'IN'), feature('Clock Tower', 'GB') ] });
    assert.deepEqual(await maps.searchPlaces('clock tower', A), [
        { address: 'Clock Tower, Rajpur Road, Dehradun, Uttarakhand', lat: 30.32, lng: 78.04 },
    ]);
});

test('routes are cached', async () => {
    let calls = 0;
    globalThis.fetch = async () => {
        calls++;
        return { ok: true, json: async () => ({ routes: [ { distance: 6000, duration: 600, geometry: { coordinates: [ [ 78, 30 ], [ 78.1, 30.1 ] ] } } ] }) };
    };
    await maps.getTripRoute(A, B);
    const trip = await maps.getTripRoute(A, B);
    assert.equal(calls, 1);
    assert.deepEqual([ trip.distance, trip.duration, trip.route[ 0 ] ], [ 6000, 900, [ 30, 78 ] ]);
});

test('booking still works from an estimate when the route server is down', async () => {
    globalThis.fetch = async () => { throw new Error('offline'); };
    const trip = await maps.getTripRoute(A, B);
    assert.equal(trip.estimated, true);
    assert.ok(trip.distance > 6000 && trip.distance < 10000);
});

test('trips that are too short or too long are refused', async () => {
    await assert.rejects(maps.getTripRoute(A, A), { status: 400 });
    await assert.rejects(maps.getTripRoute(A, { lat: 19.07, lng: 72.87 }), { status: 400 });
});

test('Razorpay signatures', () => {
    const signature = crypto.createHmac('sha256', 's').update('order_1|pay_1').digest('hex');
    assert.equal(isValidSignature('order_1', 'pay_1', signature, 's'), true);
    assert.equal(isValidSignature('order_1', 'pay_2', signature, 's'), false);
    assert.equal(isValidSignature('order_1', 'pay_1', 'é'.repeat(32), 's'), false);
    assert.equal(isValidSignature('order_1', 'pay_1', undefined, 's'), false);
});

test('demo positions are evenly spaced and end at the destination', () => {
    const points = pointsAlong([ [ 30, 78 ], [ 30, 78.01 ], [ 30, 78.04 ] ], 4);
    points.forEach((point, i) => assert.ok(Math.abs(point.lng - (78 + 0.01 * (i + 1))) < 1e-6));
});

test('when Photon refuses us, suggestions come from our own list and Photon is left alone', async () => {
    let calls = 0;
    globalThis.fetch = async () => { calls++; return { ok: false, status: 403 }; };
    const near = { lat: 30.3, lng: 78 };
    assert.match((await maps.searchPlaces('dehradun railway', near))[ 0 ].address, /^Dehradun Railway Station/);
    assert.match((await maps.searchPlaces('fri', near))[ 0 ].address, /^Forest Research Institute/);
    assert.match((await maps.searchPlaces('robbers cave', near))[ 0 ].address, /^Robber's Cave/);
    assert.equal(calls, 1);
    assert.deepEqual(await maps.searchPlaces('clock tower', { lat: 26.9, lng: 75.8 }), [], 'nothing from Dehradun in Jaipur');
});

test('a tapped point gets its name from Nominatim, or from the nearest known place', async () => {
    const point = { lat: 30.2736, lng: 78.0048 };
    globalThis.fetch = async url => (url.includes('photon') ? { ok: false, status: 403 }
        : { ok: true, json: async () => ({ name: '', lat: '30.27', lon: '78', address: { hamlet: 'Ogalwala', city: 'Dehradun', state: 'Uttarakhand' } }) });
    assert.deepEqual(await maps.reverseGeocode(point), { address: 'Ogalwala, Dehradun, Uttarakhand', ...point });
    maps.clearCaches();
    globalThis.fetch = async () => { throw new Error('offline'); };
    assert.match((await maps.reverseGeocode(point)).address, /^Near /);
});
