const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startServer } = require('./helpers/server');

const ADMIN_PASSWORD = 'dashboard-password';
let app;
let admin;
before(async () => {
    app = await startServer({ ADMIN_PASSWORD });
    admin = (await app.call('POST', '/admin-api/login', { body: { password: ADMIN_PASSWORD } })).data.token;
});
after(() => app.stop());

const inMinutes = minutes => new Date(Date.now() + minutes * 60000).toISOString();

async function acceptedRide(extra) {
    const [ rider, captain ] = [ await app.rider(), await app.captain() ];
    const { data: ride } = await app.book(rider.token, 'car', extra);
    await captain.waitFor('new-ride', { rideId: ride.id });
    const accepted = await app.call('POST', `/rides/${ride.id}/accept`, { token: captain.token });
    assert.equal(accepted.status, 200, JSON.stringify(accepted.data));
    return { rider, captain, ride };
}

test('a promo code lowers the fare once, and the captain still earns the full fare', async () => {
    const { rider, captain, ride } = await acceptedRide({ promoCode: 'welcome50' });
    assert.deepEqual([ ride.fare, ride.discount, ride.promoCode ], [ 125, 60, 'WELCOME50' ]); // 185 - 60

    await app.call('POST', `/rides/${ride.id}/start`, { token: captain.token, body: { otp: ride.otp } });
    await app.call('POST', `/rides/${ride.id}/end`, { token: captain.token, body: { paymentMethod: 'cash' } });
    const stats = await app.call('GET', '/captains/stats', { token: captain.token });
    assert.equal(stats.data.todayEarnings, 185);

    const again = await app.book(rider.token, 'car', { promoCode: 'WELCOME50' });
    assert.equal(again.status, 400);
    assert.match(again.data.message, /already used/);
    captain.socket.disconnect();
});

test('a code with a limit of one works for one of two riders booking at once', async () => {
    const created = await app.call('POST', '/admin-api/promos', {
        token: admin, body: { code: 'once', kind: 'flat', value: 20, usageLimit: 1 },
    });
    assert.equal(created.status, 201);
    const riders = [ await app.rider(), await app.rider() ];
    const answers = await Promise.all(riders.map(r => app.book(r.token, 'moto', { promoCode: 'ONCE' })));
    assert.deepEqual(answers.map(a => a.status).sort(), [ 201, 400 ]);
});

test('a wrong code still shows the fare', async () => {
    const rider = await app.rider();
    const { CLOCK_TOWER, ISBT } = require('./helpers/server');
    const { status, data } = await app.call('POST', '/rides/fare', {
        token: rider.token, body: { pickup: CLOCK_TOWER, destination: ISBT, promoCode: 'NOPE' },
    });
    assert.equal(status, 200);
    assert.equal(data.fare.car, 185);
    assert.match(data.promoError, /does not exist/);
});

test('planned rides: limits, list, cancel, and an immediate ride alongside', async () => {
    const rider = await app.rider();
    const plan = minutes => app.book(rider.token, 'car', { scheduledFor: inMinutes(minutes) });
    assert.equal((await plan(5)).status, 400, 'too soon');
    assert.equal((await plan(60 * 24 * 8)).status, 400, 'too far ahead');

    const first = await plan(60);
    assert.equal(first.data.status, 'scheduled');
    assert.equal((await plan(120)).status, 201);
    assert.equal((await plan(180)).status, 201);
    assert.equal((await plan(240)).status, 409, 'three at most');

    assert.equal((await app.call('GET', '/rides/active', { token: rider.token })).data, null);
    assert.equal((await app.book(rider.token)).status, 201);
    await app.call('POST', `/rides/${first.data.id}/cancel`, { token: rider.token });
    const left = await app.call('GET', '/rides/scheduled', { token: rider.token });
    assert.equal(left.data.length, 2);
});

test('chat reaches the other side, and only the two people on the ride can use it', async () => {
    const { rider, captain, ride } = await acceptedRide();
    const route = `/rides/${ride.id}/messages`;
    assert.equal((await app.call('POST', route, { token: rider.token, body: { body: ' At the gate ' } })).status, 201);
    const received = await captain.waitFor('message');
    assert.deepEqual([ received.sender, received.body ], [ 'user', 'At the gate' ]);

    await app.call('POST', route, { token: captain.token, body: { body: 'Coming' } });
    const list = await app.call('GET', route, { token: rider.token });
    assert.deepEqual(list.data.map(m => m.body), [ 'At the gate', 'Coming' ]);

    const stranger = await app.rider();
    assert.equal((await app.call('GET', route, { token: stranger.token })).status, 404);
    assert.equal((await app.call('GET', route)).status, 401);
    await app.call('POST', `/rides/${ride.id}/cancel`, { token: rider.token });
    assert.equal((await app.call('POST', route, { token: rider.token, body: { body: 'Hi' } })).status, 409);
    captain.socket.disconnect();
});

test('a shared link shows the trip without private details, then closes', async () => {
    const { rider, captain, ride } = await acceptedRide();
    const { data: { token } } = await app.call('POST', `/rides/${ride.id}/share`, { token: rider.token });
    const shared = await app.call('GET', `/track/${token}`);
    assert.equal(shared.data.captain.vehicle.plate, 'UK07 AB 1234');
    assert.ok(shared.data.captain.position);
    const text = JSON.stringify(shared.data);
    [ ride.otp, 'otp', 'upi', 'email', ride.id ].forEach(secret => assert.ok(!text.includes(secret), secret));

    await app.call('POST', `/rides/${ride.id}/cancel`, { token: rider.token });
    const closed = await app.call('GET', `/track/${token}`);
    assert.deepEqual([ closed.data.status, closed.data.captain.position, closed.data.route ], [ 'cancelled', null, undefined ]);
    assert.equal((await app.call('GET', '/track/unknown')).status, 404);
    captain.socket.disconnect();
});

test('forgot password: the link works once and ends old sessions', async () => {
    const { data } = await app.call('POST', '/users/register', { body: { firstname: 'Asha', email: 'forgot@example.com', password: 'secret1' } });
    const forgot = email => app.call('POST', '/users/forgot-password', { body: { email } });
    assert.deepEqual(await forgot('forgot@example.com'), await forgot('nobody@example.com'), 'same answer for unknown emails');

    let token;
    for (let i = 0; i < 100 && !token; i++) {
        token = app.log().match(/reset-password#role=user&token=(\w{64})/)?.[ 1 ];
        await new Promise(resolve => setTimeout(resolve, 20));
    }
    await new Promise(resolve => setTimeout(resolve, 1000)); // sessions are compared by the second
    const reset = (role = 'users') => app.call('POST', `/${role}/reset-password`, { body: { token, password: 'secret2' } });
    assert.equal((await reset('captains')).status, 400, 'a rider link cannot reset a captain');
    assert.equal((await reset()).status, 200);
    assert.equal((await reset()).status, 400, 'the link works once');
    assert.equal((await app.call('GET', '/users/profile', { token: data.token })).status, 401);
    const login = await app.call('POST', '/users/login', { body: { email: 'forgot@example.com', password: 'secret2' } });
    assert.equal(login.status, 200);
});

test('admin: wrong password, other roles, overview and blocking', async () => {
    assert.equal((await app.call('POST', '/admin-api/login', { body: { password: 'wrong' } })).status, 401);
    const rider = await app.rider();
    assert.equal((await app.call('GET', '/admin-api/overview', { token: rider.token })).status, 401);
    assert.equal((await app.call('GET', '/users/profile', { token: admin })).status, 401);

    const { data } = await app.call('GET', '/admin-api/overview', { token: admin });
    assert.equal(data.days.length, 14);
    assert.equal(data.days.at(-1).rides, data.totals.completed);
    assert.ok((await app.call('GET', '/admin-api/rides', { token: admin })).data.length);

    const captain = await app.captain();
    const id = captain.account.id;
    const block = blocked => app.call('PATCH', `/admin-api/captains/${id}`, { token: admin, body: { blocked } });
    assert.equal((await block(true)).status, 200);
    assert.equal((await app.call('GET', '/captains/profile', { token: captain.token })).status, 401);
    assert.equal((await block(false)).status, 200);
    assert.equal((await app.call('GET', '/captains/profile', { token: captain.token })).status, 200);
});
