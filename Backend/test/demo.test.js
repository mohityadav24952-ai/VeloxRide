const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startServer } = require('./helpers/server');

let app;
before(async () => { app = await startServer({ DEMO_MODE: 'true', DEMO_STEP_MS: '10', DEMO_AFTER_SECONDS: '1' }); });
after(() => app.stop());

test('the demo captain completes a trip on its own', async () => {
    const rider = await app.rider();
    const { data: ride } = await app.book(rider.token, 'auto');

    const confirmed = await rider.waitFor('ride-confirmed');
    assert.equal(confirmed.captain.isDemo, true);
    await rider.waitFor('captain-location');
    await rider.waitFor('ride-started');
    const ended = await rider.waitFor('ride-ended');
    assert.equal(ended.id, ride.id);
    assert.equal(ended.status, 'completed');
});

test('a demo trip can be cancelled, then booked again', async () => {
    const rider = await app.rider();
    const { data: ride } = await app.book(rider.token, 'car');
    await app.call('POST', `/rides/${ride.id}/cancel`, { token: rider.token });
    assert.equal((await app.book(rider.token, 'car')).status, 201);
    await rider.waitFor('ride-ended');
});
