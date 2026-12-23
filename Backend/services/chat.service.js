const db = require('../db');
const rides = require('./ride.service');
const { HttpError } = require('../utils/http');
const { sendTo } = require('../socket');

const present = row => ({ id: row.id, rideId: row.ride_id, sender: row.sender, body: row.body, createdAt: row.created_at });

// The ride, if this account is part of it and it is still going on.
async function openRide(role, rideId, accountId) {
    const ride = await rides.getRideFor(role, rideId, accountId);
    if (!ride) throw new HttpError(404, 'Ride not found.');
    if (![ 'accepted', 'ongoing' ].includes(ride.status)) throw new HttpError(409, 'Chat is open only during a ride.');
    return ride;
}

async function save(ride, sender, body) {
    const message = present(await db.one(
        'insert into velox.messages (ride_id, sender, body) values ($1, $2, $3) returning *', [ ride.id, sender, body ]
    ));
    // Both sides, so the sender's other tabs show it too
    sendTo('user', ride.user_id, 'message', message);
    sendTo('captain', ride.captain_id, 'message', message);
    return message;
}

async function list(role, rideId, accountId) {
    await openRide(role, rideId, accountId);
    const messages = await db.rows('select * from velox.messages where ride_id = $1 order by created_at limit 200', [ rideId ]);
    return messages.map(present);
}

async function send(role, rideId, accountId, body) {
    const ride = await openRide(role, rideId, accountId);
    const message = await save(ride, role, body);
    if (ride.is_demo) {
        setTimeout(() => save(ride, 'captain', 'This is an automatic reply: I am a demo captain. A real captain would answer you here.')
            .catch(err => console.error('Demo reply failed:', err.message)), 1200);
    }
    return message;
}

module.exports = { list, send };
