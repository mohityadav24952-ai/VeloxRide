const crypto = require('crypto');
const db = require('../db');
const maps = require('./maps.service');
const rides = require('./ride.service');
const { sendTo } = require('../socket');

// A simulated captain for demos: accepts, drives to the pickup, starts the trip and
// finishes it. The app always labels it as a demo captain. Enabled by DEMO_MODE=true.
const STEP_MS = Number(process.env.DEMO_STEP_MS) || 1000;
const APPROACH_STEPS = 20;
const TRIP_STEPS = 45;

const VEHICLES = {
    car: { color: 'White', plate: 'UK07 TA 1001', capacity: 4 },
    moto: { color: 'Black', plate: 'UK07 TB 2002', capacity: 1 },
    auto: { color: 'Green', plate: 'UK07 TC 3003', capacity: 3 },
};

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

async function freeDemoCaptain(type) {
    const free = await db.one(
        `select id from velox.captains c where is_demo and vehicle_type = $1 and not exists
            (select 1 from velox.rides r where r.captain_id = c.id and r.status in ('accepted', 'ongoing'))
         limit 1`, [ type ]
    );
    if (free) return free.id;

    const vehicle = VEHICLES[ type ];
    // The password is not a valid hash, so nobody can log in to this account.
    const created = await db.one(
        `insert into velox.captains (firstname, lastname, email, password, vehicle_type, vehicle_color,
            vehicle_plate, vehicle_capacity, is_demo)
         values ('Demo', 'Captain', $1, '!', $2, $3, $4, $5, true) returning id`,
        [ `${crypto.randomUUID()}@demo.invalid`, type, vehicle.color, vehicle.plate, vehicle.capacity ]
    );
    return created.id;
}

// Evenly spaced points along a route
function pointsAlong(route, steps) {
    const legs = route.slice(1).map((point, i) => ({
        from: route[ i ],
        to: point,
        length: maps.distanceBetween({ lat: route[ i ][ 0 ], lng: route[ i ][ 1 ] }, { lat: point[ 0 ], lng: point[ 1 ] }),
    }));
    const total = legs.reduce((sum, leg) => sum + leg.length, 0);

    return Array.from({ length: steps }, (_, i) => {
        let left = total * (i + 1) / steps;
        const leg = legs.find(l => l.length >= left || (left -= l.length, false)) || legs.at(-1);
        const t = leg.length ? Math.min(1, left / leg.length) : 1;
        return {
            lat: leg.from[ 0 ] + (leg.to[ 0 ] - leg.from[ 0 ]) * t,
            lng: leg.from[ 1 ] + (leg.to[ 1 ] - leg.from[ 1 ]) * t,
        };
    });
}

// Moves the captain along the route. Returns false if the ride left `status`.
async function drive(ride, route, steps, status) {
    for (const position of pointsAlong(route, steps)) {
        await wait(STEP_MS);
        const still = await db.one(
            `with moved as (update velox.captains set lat = $2, lng = $3 where id = $4)
             select 1 from velox.rides where id = $1 and status = $5`,
            [ ride.id, position.lat, position.lng, ride.captain_id, status ]
        );
        if (!still) return false;
        sendTo('user', ride.user_id, 'captain-location', { rideId: ride.id, position });
    }
    return true;
}

async function runTrip(ride, start) {
    const pickup = { lat: ride.pickup_lat, lng: ride.pickup_lng };
    const approach = await maps.getRoute(start, pickup);
    if (!await drive(ride, approach.route, APPROACH_STEPS, 'accepted')) return;

    await wait(STEP_MS * 4);
    const started = await rides.startRide(ride.id, ride.captain_id, ride.otp);
    sendTo('user', ride.user_id, 'ride-started', rides.present(started, 'user'));

    if (!await drive(ride, ride.route, TRIP_STEPS, 'ongoing')) return;
    const ended = await rides.endRide(ride.id, ride.captain_id, 'cash');
    sendTo('user', ride.user_id, 'ride-ended', rides.present(ended, 'user'));
}

// Returns true if the demo captain took the ride.
async function takeRide(rideId) {
    const pending = await rides.findRide(rideId);
    const captainId = await freeDemoCaptain(pending.vehicle_type);
    const start = { lat: pending.pickup_lat + 0.007, lng: pending.pickup_lng + 0.006 }; // about 1 km away

    await db.rows('update velox.captains set lat = $2, lng = $3 where id = $1', [ captainId, start.lat, start.lng ]);
    await db.rows('insert into velox.ride_offers (ride_id, captain_id) values ($1, $2) on conflict do nothing',
        [ rideId, captainId ]);

    let ride;
    try {
        ride = await rides.acceptRide(rideId, captainId);
    } catch (err) {
        if (err.status === 409) return false; // a real captain or a cancellation came first
        throw err;
    }
    sendTo('user', ride.user_id, 'ride-confirmed', rides.present(ride, 'user'));
    runTrip(ride, start).catch(err => {
        // 404/409 only mean that the rider cancelled at that very moment
        if (!err.status) console.error('Demo trip failed:', err.message);
    });
    return true;
}

// Demo trips live in memory, so a restart leaves them stuck. Close them.
const cleanUp = () => db.rows(
    `update velox.rides r set status = 'cancelled', cancelled_by = 'system'
     from velox.captains c where c.id = r.captain_id and c.is_demo and r.status in ('accepted', 'ongoing')`
);

module.exports = { takeRide, cleanUp, pointsAlong };
