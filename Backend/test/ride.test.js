const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startServer } = require('./helpers/server');

let app;
before(async () => { app = await startServer(); });
after(() => app.stop());

test('a full ride: book, accept, OTP, track, pay, rate', async () => {
    const [ rider, captain ] = [ await app.rider(), await app.captain() ];

    const booked = await app.book(rider.token);
    assert.equal(booked.status, 201);
    // 6 km, 10 min × 1.5 for traffic: 50 + 90 + 45
    assert.equal(booked.data.fare, 185);
    assert.match(booked.data.otp, /^\d{6}$/);
    const { id, otp } = booked.data;

    const offer = await captain.waitFor('new-ride');
    assert.equal(offer.id, id);
    assert.equal(offer.otp, undefined, 'the offer must not contain the OTP');

    const accepted = await app.call('POST', `/rides/${id}/accept`, { token: captain.token });
    assert.equal(accepted.status, 200);
    assert.equal(accepted.data.otp, undefined, 'the captain must not receive the OTP');
    const confirmed = await rider.waitFor('ride-confirmed');
    assert.equal(confirmed.otp, otp);
    assert.equal(confirmed.captain.vehicle.plate, 'UK07 AB 1234');

    captain.socket.emit('update-location', { lat: 30.32, lng: 78.04 });
    assert.deepEqual((await rider.waitFor('captain-location')).position, { lat: 30.32, lng: 78.04 });

    const wrong = await app.call('POST', `/rides/${id}/start`, {
        token: captain.token, body: { otp: otp === '111111' ? '222222' : '111111' },
    });
    assert.equal(wrong.status, 400);
    const started = await app.call('POST', `/rides/${id}/start`, { token: captain.token, body: { otp } });
    assert.equal(started.data.status, 'ongoing');
    await rider.waitFor('ride-started');

    const cancel = await app.call('POST', `/rides/${id}/cancel`, { token: rider.token });
    assert.equal(cancel.status, 409, 'a started ride cannot be cancelled');

    const ended = await app.call('POST', `/rides/${id}/end`, { token: captain.token, body: { paymentMethod: 'upi' } });
    assert.equal(ended.data.paymentMethod, 'upi');
    await rider.waitFor('ride-ended');

    const rate = () => app.call('POST', `/rides/${id}/rate`, { token: rider.token, body: { rating: 4 } });
    assert.equal((await rate()).status, 200);
    assert.equal((await rate()).status, 409, 'a ride is rated once');

    const profile = await app.call('GET', '/captains/profile', { token: captain.token });
    assert.deepEqual(profile.data.rating, { average: 4, count: 1 });
    const stats = await app.call('GET', '/captains/stats', { token: captain.token });
    assert.deepEqual(stats.data, { totalEarnings: 185, totalRides: 1, todayEarnings: 185, todayRides: 1 });
    const history = await app.call('GET', '/rides/history', { token: rider.token });
    assert.equal(history.data[ 0 ].status, 'completed');
    captain.socket.disconnect();
});

test('only one captain gets the ride, and the others are told', async () => {
    const [ rider, first, second ] = [ await app.rider(), await app.captain(), await app.captain() ];
    const { data: ride } = await app.book(rider.token);
    await Promise.all([ first.waitFor('new-ride', { rideId: ride.id }), second.waitFor('new-ride', { rideId: ride.id }) ]);

    const answers = await Promise.all([ first, second ].map(c =>
        app.call('POST', `/rides/${ride.id}/accept`, { token: c.token })));
    assert.deepEqual(answers.map(a => a.status).sort(), [ 200, 409 ]);

    const loser = answers[ 0 ].status === 409 ? first : second;
    assert.equal((await loser.waitFor('offer-withdrawn')).rideId, ride.id);
    first.socket.disconnect();
    second.socket.disconnect();
});

test('a captain who comes online later still gets the waiting ride', async () => {
    const rider = await app.rider();
    const { data: ride } = await app.book(rider.token, 'moto');
    const captain = await app.captain({ type: 'moto' });
    assert.equal((await captain.waitFor('new-ride')).id, ride.id);

    const offers = await app.call('GET', '/rides/captain/offers', { token: captain.token });
    assert.equal(offers.data.length, 1);
    await app.call('POST', `/rides/${ride.id}/decline`, { token: captain.token });
    const left = await app.call('GET', '/rides/captain/offers', { token: captain.token });
    assert.equal(left.data.length, 0);

    await app.call('POST', `/rides/${ride.id}/cancel`, { token: rider.token });
    await captain.waitFor('offer-withdrawn');
    captain.socket.disconnect();
});

test('captains cannot take rides they were not offered, or two at once', async () => {
    const [ riderA, riderB, auto, car ] = [
        await app.rider(), await app.rider(), await app.captain({ type: 'auto' }), await app.captain(),
    ];
    const { data: rideA } = await app.book(riderA.token);
    const { data: rideB } = await app.book(riderB.token);
    await car.waitFor('new-ride');
    await car.waitFor('new-ride');

    const accept = (ride, by) => app.call('POST', `/rides/${ride.id}/accept`, { token: by.token });
    assert.equal((await accept(rideA, auto)).status, 409, 'wrong vehicle type');
    assert.equal((await accept(rideA, car)).status, 200);
    const second = await accept(rideB, car);
    assert.equal(second.status, 409);
    assert.match(second.data.message, /current ride/);
    auto.socket.disconnect();
    car.socket.disconnect();
});

test('double-clicking "book" creates one ride', async () => {
    const rider = await app.rider();
    const answers = await Promise.all([ app.book(rider.token), app.book(rider.token) ]);
    assert.deepEqual(answers.map(a => a.status).sort(), [ 201, 409 ]);
});

test('guessing the OTP is stopped', async () => {
    const [ rider, captain ] = [ await app.rider(), await app.captain() ];
    const { data: ride } = await app.book(rider.token);
    await captain.waitFor('new-ride', { rideId: ride.id });
    const accepted = await app.call('POST', `/rides/${ride.id}/accept`, { token: captain.token });
    assert.equal(accepted.status, 200, JSON.stringify(accepted.data));

    const wrong = ride.otp === '111111' ? '222222' : '111111';
    const guess = otp => app.call('POST', `/rides/${ride.id}/start`, { token: captain.token, body: { otp } });
    for (let i = 0; i < 8; i++) assert.equal((await guess(wrong)).status, 400);
    assert.equal((await guess(ride.otp)).status, 429, 'even the right code is refused now');

    await app.call('POST', `/rides/${ride.id}/captain-cancel`, { token: captain.token });
    assert.equal((await rider.waitFor('ride-cancelled')).rideId, ride.id);
    captain.socket.disconnect();
});

test('riders cannot see or cancel each other\'s rides', async () => {
    const [ owner, other ] = [ await app.rider(), await app.rider() ];
    const { data: ride } = await app.book(owner.token);
    assert.equal((await app.call('GET', `/rides/${ride.id}`, { token: other.token })).status, 404);
    assert.equal((await app.call('POST', `/rides/${ride.id}/cancel`, { token: other.token })).status, 409);
});

test('closing one of two tabs keeps the captain connected', async () => {
    const captain = await app.captain({ type: 'auto' });
    const secondTab = await app.connect('captain', captain.token);
    secondTab.socket.disconnect();
    await new Promise(resolve => setTimeout(resolve, 300));

    const rider = await app.rider();
    await app.book(rider.token, 'auto');
    await captain.waitFor('new-ride');
});

test('a motorcycle ride works from booking to rating, and only motorcycle captains are asked', async () => {
    const [ rider, driver, biker ] = [ await app.rider(), await app.captain({ type: 'car' }), await app.captain({ type: 'moto' }) ];
    const { status, data: ride } = await app.book(rider.token, 'moto');
    assert.equal(status, 201);
    assert.equal(ride.vehicleType, 'moto');
    assert.equal(ride.fare, 91); // 20 + 6 km x 8 + 15 min (10, slowed by traffic) x 1.5
    await biker.waitFor('new-ride', { rideId: ride.id });
    assert.equal(driver.events.some(event => event.name === 'new-ride' && event.data.id === ride.id), false);

    assert.equal((await app.call('POST', `/rides/${ride.id}/accept`, { token: driver.token })).status >= 400, true);
    assert.equal((await app.call('POST', `/rides/${ride.id}/accept`, { token: biker.token })).status, 200);
    assert.equal((await rider.waitFor('ride-confirmed', { rideId: ride.id })).captain.vehicle.type, 'moto');
    assert.equal((await app.call('POST', `/rides/${ride.id}/start`, { token: biker.token, body: { otp: ride.otp } })).status, 200);
    assert.equal((await app.call('POST', `/rides/${ride.id}/end`, { token: biker.token, body: { paymentMethod: 'cash' } })).status, 200);
    await rider.waitFor('ride-ended', { rideId: ride.id });
    assert.equal((await app.call('POST', `/rides/${ride.id}/rate`, { token: rider.token, body: { rating: 5 } })).status, 200);
});
