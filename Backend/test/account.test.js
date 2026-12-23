const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startServer } = require('./helpers/server');

let app;
before(async () => { app = await startServer({ SEARCH_SECONDS: '1', PLAN_LEAD_MINUTES: '30' }); });
after(() => app.stop());

const register = body => app.call('POST', '/users/register', { body: { firstname: 'Om', password: 'secret1', ...body } });

test('emails are not case-sensitive', async () => {
    assert.equal((await register({ email: 'Mixed@Example.com' })).status, 201);
    assert.equal((await register({ email: 'mixed@example.com' })).status, 409);
    const login = await app.call('POST', '/users/login', { body: { email: 'MIXED@example.com', password: 'secret1' } });
    assert.equal(login.status, 200);
    assert.equal(login.data.account.password, undefined);
});

test('a rider token does not work as a captain token', async () => {
    const { data } = await register({ email: 'role@example.com' });
    assert.equal((await app.call('GET', '/users/profile', { token: data.token })).status, 200);
    assert.equal((await app.call('GET', '/captains/profile', { token: data.token })).status, 401);
    await assert.rejects(app.connect('captain', data.token));
});

test('logout ends the session', async () => {
    const { data } = await register({ email: 'logout@example.com' });
    assert.equal((await app.call('POST', '/users/logout', { token: data.token })).status, 200);
    assert.equal((await app.call('GET', '/users/profile', { token: data.token })).status, 401);
});

test('profile and password can be changed', async () => {
    const { data: { token } } = await register({ email: 'edit@example.com' });
    const renamed = await app.call('PUT', '/users/profile', { token, body: { firstname: 'Omkar', lastname: 'Rai' } });
    assert.equal(renamed.data.firstname, 'Omkar');

    const change = currentPassword => app.call('PUT', '/users/password', { token, body: { currentPassword, newPassword: 'secret2' } });
    assert.equal((await change('wrong')).status, 400);
    const changed = await change('secret1');
    assert.equal(changed.status, 200);
    // Every older session ends; the new token keeps this one going
    assert.equal((await app.call('GET', '/users/profile', { token: changed.data.token })).status, 200);
    const login = await app.call('POST', '/users/login', { body: { email: 'edit@example.com', password: 'secret2' } });
    assert.equal(login.status, 200);
});

test('bad input gets a readable 400, never a 500', async () => {
    const cases = [
        [ '/users/login', { email: { $gt: '' }, password: 'x' } ],
        [ '/users/login', { email: 'a@b.co', password: { a: 1 } } ],
        [ '/users/register', { email: 'a@b.co', password: 'secret1' } ],
        [ '/captains/register', { firstname: 'Ravi', email: 'c@b.co', password: 'secret1' } ],
    ];
    for (const [ route, body ] of cases) {
        const { status, data } = await app.call('POST', route, { body });
        assert.equal(status, 400, route);
        assert.equal(typeof data.message, 'string');
    }
});

test('a ride nobody accepts is closed and the rider is told', async () => {
    const rider = await app.rider();
    const { data: ride } = await app.book(rider.token);
    assert.equal((await rider.waitFor('no-captains')).rideId, ride.id);
    const { data } = await app.call('GET', `/rides/${ride.id}`, { token: rider.token });
    assert.equal(data.cancelledBy, 'system');
});

test('a planned ride starts its search when the time comes', async () => {
    const rider = await app.rider();
    const planned = await app.book(rider.token, 'car', { scheduledFor: new Date(Date.now() + 11 * 60000).toISOString() });
    assert.equal(planned.data.status, 'scheduled');
    const activated = await rider.waitFor('ride-activated');
    assert.deepEqual([ activated.id, activated.status ], [ planned.data.id, 'pending' ]);
    await rider.waitFor('no-captains'); // the search window counts from now, not from the booking
});
