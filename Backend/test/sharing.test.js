const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const http = require('http');
const jwt = require('jsonwebtoken');
const { startServer, CLOCK_TOWER, ISBT } = require('./helpers/server');

const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const CLIENT = 'test.apps.googleusercontent.com';
const FAR = { address: 'Rajpur, Dehradun', lat: 30.388, lng: 78.093 };
let app;
let certs;
before(async () => {
    // Stands in for Google's key server
    certs = http.createServer((req, res) => res.end(JSON.stringify({ keys: [ { ...publicKey.export({ format: 'jwk' }), kid: 'k1' } ] })));
    await new Promise(resolve => certs.listen(0, '127.0.0.1', resolve));
    app = await startServer({ GOOGLE_CLIENT_ID: CLIENT, GOOGLE_CERTS_URL: `http://127.0.0.1:${certs.address().port}` });
});
after(() => {
    certs.close();
    return app.stop();
});

const share = (rider, extra = {}) => app.book(rider.token, 'car', { shared: true, ...extra });
const active = async rider => (await app.call('GET', '/rides/active', { token: rider.token })).data;
const trips = async captain => (await app.call('GET', '/rides/captain/active', { token: captain.token })).data;

// Two riders in one car: `first` was accepted by the captain, `second` joined
async function sharedTrip() {
    const [ asha, bina, captain ] = [ await app.rider(), await app.rider(), await app.captain() ];
    const first = (await share(asha)).data;
    await captain.waitFor('new-ride', { rideId: first.id });
    assert.equal((await app.call('POST', `/rides/${first.id}/accept`, { token: captain.token })).status, 200);
    const second = (await share(bina)).data;
    await captain.waitFor('ride-joined', { rideId: second.id });
    return { asha, bina, captain, first, second };
}

async function finish(captain, ride) {
    assert.equal((await app.call('POST', `/rides/${ride.id}/start`, { token: captain.token, body: { otp: ride.otp } })).status, 200);
    assert.equal((await app.call('POST', `/rides/${ride.id}/end`, { token: captain.token, body: { paymentMethod: 'cash' } })).status, 200);
}

test('two riders going the same way share one captain and pay half each', async () => {
    const { asha, bina, captain, first, second } = await sharedTrip();
    assert.equal(first.fare, 185);
    const updated = await asha.waitFor('ride-updated');
    assert.deepEqual([ updated.fare, updated.coRider.firstname ], [ 93, 'Asha' ]);
    assert.equal((await bina.waitFor('ride-confirmed')).fare, 93);
    assert.equal((await trips(captain)).length, 2);

    // Both riders see the captain move
    captain.socket.emit('update-location', CLOCK_TOWER);
    await asha.waitFor('captain-location', { rideId: first.id });
    await bina.waitFor('captain-location', { rideId: second.id });

    await finish(captain, first);
    await finish(captain, second);
    const stats = await app.call('GET', '/captains/stats', { token: captain.token });
    assert.deepEqual([ stats.data.todayRides, stats.data.todayEarnings ], [ 2, 186 ]);
    captain.socket.disconnect();
});

test('if one leaves before the start, the other is back to the booked fare and can be joined again', async () => {
    const { asha, bina, captain, first } = await sharedTrip();
    assert.equal((await app.call('POST', `/rides/${first.id}/cancel`, { token: asha.token })).status, 200);
    const alone = await active(bina);
    assert.deepEqual([ alone.fare, alone.coRider, alone.status ], [ 185, null, 'accepted' ]);

    const chandan = await app.rider();
    const third = (await share(chandan)).data;
    await captain.waitFor('ride-joined', { rideId: third.id });
    assert.deepEqual([ (await active(bina)).fare, (await active(chandan)).fare ], [ 93, 93 ]);
    captain.socket.disconnect();
});

test('leaving after the other trip started does not change its fare', async () => {
    const { asha, bina, captain, first, second } = await sharedTrip();
    await app.call('POST', `/rides/${first.id}/start`, { token: captain.token, body: { otp: first.otp } });
    await app.call('POST', `/rides/${second.id}/cancel`, { token: bina.token });
    assert.equal((await active(asha)).fare, 93);
    captain.socket.disconnect();
});

test('nobody joins a private ride, a full car or a trip in another direction', async () => {
    const { captain } = await sharedTrip();
    const [ third, other ] = [ await app.rider(), await app.rider() ];
    await share(third);
    await share(other, { destination: FAR });
    await app.rider().then(rider => app.book(rider.token));
    await new Promise(resolve => setTimeout(resolve, 1000));
    assert.equal((await trips(captain)).length, 2);
    assert.equal((await active(third)).status, 'pending');
    assert.equal((await active(other)).status, 'pending');
    captain.socket.disconnect();
});

test('two shared rides booked together go to one captain', async () => {
    const [ one, two ] = [ await app.rider(), await app.rider() ];
    const away = { pickup: { ...FAR }, destination: CLOCK_TOWER };
    const [ first, second ] = [ (await share(one, away)).data, (await share(two, away)).data ];
    const [ captain, idle ] = [ await app.captain({ at: FAR }), await app.captain({ at: FAR }) ];
    await captain.waitFor('new-ride', { rideId: first.id });
    await app.call('POST', `/rides/${first.id}/accept`, { token: captain.token });
    await captain.waitFor('ride-joined', { rideId: second.id });
    assert.ok(!idle.events.some(e => e.name === 'new-ride' && e.data.id === second.id));
    captain.socket.disconnect();
    idle.socket.disconnect();
});

test('a motorcycle cannot be shared', async () => {
    const rider = await app.rider();
    assert.equal((await app.book(rider.token, 'moto', { shared: true })).status, 400);
});

test('the demand map hides squares with a single booking', async () => {
    const captain = await app.captain();
    const lonely = { address: 'Mussoorie Library', lat: 30.459, lng: 78.066 };
    await app.rider().then(rider => app.book(rider.token, 'car', { pickup: lonely }));
    const { data } = await app.call('GET', '/rides/captain/demand', { token: captain.token });
    assert.ok(data.some(c => Math.abs(c.lat - CLOCK_TOWER.lat) < 0.003 && c.rides > 1));
    assert.ok(!data.some(c => c.lat > 30.45));
    assert.equal((await app.call('GET', '/rides/captain/demand')).status, 401);
    captain.socket.disconnect();
});

const googleToken = (claims = {}, options = {}) => jwt.sign(
    { email: 'meera@gmail.com', email_verified: true, given_name: 'Meera', family_name: 'Rana', ...claims }, options.key || privateKey,
    { algorithm: 'RS256', keyid: 'k1', audience: CLIENT, issuer: 'https://accounts.google.com', subject: 'g-1', expiresIn: 60, ...options.sign }
);
const google = credential => app.call('POST', '/users/google', { body: { credential } });

test('Google login creates one account and opens it again', async () => {
    const first = await google(googleToken());
    assert.equal(first.status, 200, JSON.stringify(first.data));
    assert.deepEqual([ first.data.account.firstname, first.data.account.hasPassword ], [ 'Meera', false ]);
    assert.equal((await google(googleToken())).data.account.id, first.data.account.id);
    // "!" marks "no password" in the database and must not work as one
    assert.equal((await app.call('POST', '/users/login', { body: { email: 'meera@gmail.com', password: '!' } })).status, 401);
});

test('Google login refuses forged, foreign, expired and unverified tokens', async () => {
    const stranger = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey;
    const bad = [
        googleToken({}, { key: stranger }), googleToken({}, { sign: { audience: 'other-app' } }), googleToken({}, { sign: { expiresIn: -5 } }),
        googleToken({}, { sign: { issuer: 'https://evil.example' } }), googleToken({ email_verified: false }),
        jwt.sign({ email: 'a@b.co', email_verified: true }, 'x', { audience: CLIENT, issuer: 'https://accounts.google.com', keyid: 'k1' }),
        googleToken({}, { sign: { keyid: 'unknown' } }),
    ];
    for (const token of bad) assert.equal((await google(token)).status, 401);
});

test('Google login does not take over an account that has a password', async () => {
    const body = { firstname: 'Someone', email: 'victim@gmail.com', password: 'secret1' };
    await app.call('POST', '/users/register', { body });
    assert.equal((await google(googleToken({ email: 'victim@gmail.com' }, { sign: { subject: 'g-2' } }))).status, 409);
});

test('notifications accept only real push services', async () => {
    const rider = await app.rider();
    const keys = { p256dh: 'B'.repeat(87), auth: 'a'.repeat(22) };
    const subscribe = endpoint => app.call('POST', '/push/subscribe', { token: rider.token, body: { endpoint, keys, lang: 'hi' } });
    for (const url of [ 'http://127.0.0.1/', 'https://localhost/x', 'https://fcm.googleapis.com.evil.example/x', 'https://evil.example/fcm.googleapis.com', 'https://fcm.googleapis.com:8443/x' ]) {
        assert.equal((await subscribe(url)).status, 400, url);
    }
    const endpoint = 'https://fcm.googleapis.com/fcm/send/abc';
    assert.equal((await subscribe(endpoint)).status, 201);
    assert.equal((await app.call('POST', '/push/unsubscribe', { token: rider.token, body: { endpoint } })).status, 200);
    const keysNow = await Promise.all([ 1, 2 ].map(() => app.call('GET', '/push/key')));
    assert.equal(keysNow[ 0 ].data.key, keysNow[ 1 ].data.key);
});

test('notification texts: both languages, and never for your own message', () => {
    const { compose } = require('../services/push.service');
    const ride = { fare: 100, discount: 20, pickup: CLOCK_TOWER, destination: ISBT };
    assert.equal(compose('captain', 'new-ride', ride, 'en').title, 'New ride: ₹120');
    assert.match(compose('captain', 'new-ride', ride, 'hi').title, /नई राइड/);
    assert.equal(compose('user', 'message', { sender: 'user', body: 'x' }, 'en'), null);
    assert.equal(compose('user', 'captain-location', {}, 'en'), null);
});
