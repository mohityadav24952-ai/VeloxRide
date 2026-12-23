const crypto = require('crypto');
const db = require('../db');
const maps = require('./maps.service');
const promos = require('./promo.service');
const { UNIQUE_VIOLATION } = require('./account.service');
const { HttpError } = require('../utils/http');

// Fare = base + km × perKm + minutes × perMin, in ₹
const RATES = {
    auto: { base: 30, perKm: 10, perMin: 2 },
    car: { base: 50, perKm: 15, perMin: 3 },
    moto: { base: 20, perKm: 8, perMin: 1.5 },
};
const MAX_OTP_ATTEMPTS = 8;
const MAX_SCHEDULED = 3;

function calculateFare({ distance, duration }) {
    return Object.fromEntries(Object.entries(RATES).map(([ type, rate ]) => [
        type,
        Math.round(rate.base + distance / 1000 * rate.perKm + duration / 60 * rate.perMin),
    ]));
}

const generateOtp = () => String(crypto.randomInt(100000, 1000000));

const RIDE_SELECT = `
    select r.*,
        u.firstname as u_first, u.lastname as u_last,
        c.firstname as c_first, c.lastname as c_last, c.vehicle_color, c.vehicle_plate,
        c.vehicle_type as c_type, c.upi_id, c.rating_sum, c.rating_count, c.lat as c_lat, c.lng as c_lng, c.is_demo,
        p.id as partner_id, p.firstname as partner_first
    from velox.rides r
    join velox.users u on u.id = r.user_id
    left join velox.captains c on c.id = r.captain_id
    left join lateral (
        select o.id, ou.firstname from velox.rides o join velox.users ou on ou.id = o.user_id
        where o.pool_id = r.pool_id and o.id <> r.id and o.status in ('accepted', 'ongoing')
        limit 1
    ) p on true`;

// What each side may see. Only the rider gets the OTP: it proves to the
// captain's app that the two have actually met.
function present(row, viewer) {
    if (!row) return null;
    const ride = {
        id: row.id,
        pickup: { address: row.pickup, lat: row.pickup_lat, lng: row.pickup_lng },
        destination: { address: row.destination, lat: row.destination_lat, lng: row.destination_lng },
        vehicleType: row.vehicle_type,
        fare: row.fare,
        discount: row.discount,
        promoCode: row.promo_code,
        scheduledFor: row.scheduled_for,
        shared: row.shared,
        coRider: row.partner_id && { firstname: row.partner_first },
        distance: row.distance,
        duration: row.duration,
        route: row.route,
        status: row.status,
        cancelledBy: row.cancelled_by,
        paymentStatus: row.payment_status,
        paymentMethod: row.payment_method,
        rating: row.rating,
        createdAt: row.created_at,
        user: { id: row.user_id, firstname: row.u_first, lastname: row.u_last },
        captain: row.captain_id && {
            id: row.captain_id,
            firstname: row.c_first,
            lastname: row.c_last,
            vehicle: { type: row.c_type, color: row.vehicle_color, plate: row.vehicle_plate },
            upiId: row.upi_id,
            rating: { average: row.rating_count ? row.rating_sum / row.rating_count : 0, count: row.rating_count },
            position: row.c_lat === null ? null : { lat: row.c_lat, lng: row.c_lng },
            isDemo: row.is_demo,
        },
    };
    if (viewer === 'user') {
        ride.shareToken = row.share_token;
        // Seconds, not a time: the rider's clock may be wrong
        if (row.status === 'pending') ride.waited = Math.max(0, Math.floor((Date.now() - new Date(row.searching_since)) / 1000));
        if ([ 'pending', 'accepted' ].includes(row.status)) ride.otp = row.otp;
    }
    return ride;
}

const findRide = id => db.one(`${RIDE_SELECT} where r.id = $1`, [ id ]);

// Turns a unique-index violation into a message a person can act on.
async function guardUnique(run, message) {
    try {
        return await run();
    } catch (err) {
        if (err.code === UNIQUE_VIOLATION) throw new HttpError(409, message);
        throw err;
    }
}

async function getFare({ userId, pickup, destination, promoCode }) {
    const trip = await maps.getTripRoute(pickup, destination);
    const fare = calculateFare(trip);
    const quote = { fare, ...trip, discount: {}, promoError: '' };
    if (promoCode) {
        try {
            const promo = await promos.findUsable(db.one, promoCode, userId);
            quote.discount = Object.fromEntries(Object.entries(fare).map(([ type, amount ]) => [ type, promos.discountFor(promo, amount) ]));
        } catch (err) {
            // A wrong code must not hide the fare
            if (!err.status) throw err;
            quote.promoError = err.message;
        }
    }
    return quote;
}

async function createRide({ userId, pickup, destination, vehicleType, promoCode, scheduledFor, shared = false }) {
    if (shared && vehicleType === 'moto') throw new HttpError(400, 'A motorcycle has one seat. Choose an auto or a car to share.');
    const trip = await maps.getTripRoute(pickup, destination);
    const fullFare = calculateFare(trip)[ vehicleType ];

    const { id } = await guardUnique(() => db.transaction(async one => {
        // Locks this rider, so two bookings at once cannot use a code twice or pass the limit
        await one('select 1 from velox.users where id = $1 for update', [ userId ]);
        if (scheduledFor) {
            const { count } = await one('select count(*)::int as count from velox.rides where user_id = $1 and status = \'scheduled\'', [ userId ]);
            if (count >= MAX_SCHEDULED) throw new HttpError(409, `You can plan ${MAX_SCHEDULED} rides at a time. Cancel one first.`);
        }
        const promo = promoCode ? await promos.findUsable(one, promoCode, userId, { lock: true }) : null;
        const discount = promo ? promos.discountFor(promo, fullFare) : 0;
        if (promo && !discount) throw new HttpError(400, `This code needs a fare of at least ₹${promo.min_fare}.`);

        return one(
            `insert into velox.rides (user_id, pickup, pickup_lat, pickup_lng, destination, destination_lat,
                destination_lng, vehicle_type, fare, distance, duration, route, otp, discount, promo_code, scheduled_for, status, shared)
             values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12::jsonb, $13, $14, $15, $16, $17, $18) returning id`,
            [ userId, pickup.address, pickup.lat, pickup.lng, destination.address, destination.lat, destination.lng,
                vehicleType, fullFare - discount, trip.distance, trip.duration, JSON.stringify(trip.route), generateOtp(),
                discount, promo?.code || null, scheduledFor || null, scheduledFor ? 'scheduled' : 'pending', shared ]
        );
    }), 'You already have an active ride.');
    return findRide(id);
}

const getScheduled = userId => db.rows(
    `${RIDE_SELECT} where r.user_id = $1 and r.status = 'scheduled' order by r.scheduled_for`, [ userId ]
);

// Creates the public tracking link, or returns the one the ride already has.
async function shareRide(rideId, userId) {
    const ride = await db.one(
        `update velox.rides set share_token = coalesce(share_token, $3)
         where id = $1 and user_id = $2 and status in ('accepted', 'ongoing') returning share_token`,
        [ rideId, userId, crypto.randomBytes(16).toString('base64url') ]
    );
    if (!ride) throw new HttpError(409, 'You can share a ride once a captain has accepted it.');
    return ride.share_token;
}

// What anyone with the link sees: enough to follow the trip, nothing private.
async function getShared(token) {
    const row = await db.one(`${RIDE_SELECT} where r.share_token = $1`, [ token ]);
    if (!row) throw new HttpError(404, 'This link is not valid.');
    const ride = present(row, 'public');
    const live = [ 'accepted', 'ongoing' ].includes(ride.status);
    return {
        status: ride.status,
        rider: ride.user.firstname,
        vehicleType: ride.vehicleType,
        captain: { firstname: ride.captain.firstname, vehicle: ride.captain.vehicle, position: live ? ride.captain.position : null },
        ...(live && { pickup: ride.pickup, destination: ride.destination, route: ride.route }),
    };
}

async function acceptRide(rideId, captainId) {
    // Matching on 'pending' lets only one captain win. Matching on the offer
    // stops captains from taking rides they were never sent.
    const accepted = await guardUnique(() => db.transaction(async one => {
        // Locks this captain, so two accepts at once cannot fill both places
        await one('select 1 from velox.captains where id = $1 for update', [ captainId ]);
        if (await one('select 1 from velox.rides where captain_id = $1 and status in (\'accepted\', \'ongoing\') limit 1', [ captainId ])) {
            throw new HttpError(409, 'Finish your current ride first.');
        }
        return one(
            `update velox.rides r set status = 'accepted', captain_id = $2
             where r.id = $1 and r.status = 'pending'
               and exists (select 1 from velox.ride_offers o where o.ride_id = r.id and o.captain_id = $2)
             returning id`,
            [ rideId, captainId ]
        );
    }), 'Finish your current ride first.');
    if (!accepted) throw new HttpError(409, 'This ride is no longer available.');
    return findRide(rideId);
}

const declineRide = (rideId, captainId) => db.rows(
    'update velox.ride_offers set declined = true where ride_id = $1 and captain_id = $2', [ rideId, captainId ]
);

async function startRide(rideId, captainId, otp) {
    // Counting the attempt first means parallel guesses cannot slip past the limit.
    const ride = await db.one(
        `update velox.rides set otp_attempts = otp_attempts + 1
         where id = $1 and captain_id = $2 and status = 'accepted' returning otp, otp_attempts`,
        [ rideId, captainId ]
    );
    if (!ride) throw new HttpError(404, 'This ride is not waiting to start.');
    if (ride.otp_attempts > MAX_OTP_ATTEMPTS) {
        throw new HttpError(429, 'Too many wrong codes. Cancel this ride and ask the rider to book again.');
    }
    if (ride.otp !== otp) throw new HttpError(400, 'That code is wrong. Ask the rider to read it again.');

    const started = await db.one(
        'update velox.rides set status = \'ongoing\' where id = $1 and status = \'accepted\' returning id', [ rideId ]
    );
    if (!started) throw new HttpError(409, 'This ride was cancelled.');
    return findRide(rideId);
}

async function endRide(rideId, captainId, paymentMethod) {
    // A ride already paid online keeps that method.
    const ended = await db.one(
        `update velox.rides set status = 'completed', completed_at = now(), payment_status = 'paid',
            payment_method = case when payment_status = 'paid' then payment_method else $3 end
         where id = $1 and captain_id = $2 and status = 'ongoing' returning id`,
        [ rideId, captainId, paymentMethod ]
    );
    if (!ended) throw new HttpError(404, 'This ride is not in progress.');
    return findRide(rideId);
}

// Riders can cancel until the trip starts, captains only after accepting,
// and the system only while the ride is still looking for a captain.
const CANCEL_RULES = {
    user: { owner: 'and user_id = $3', statuses: [ 'scheduled', 'pending', 'accepted' ] },
    captain: { owner: 'and captain_id = $3', statuses: [ 'accepted' ] },
    system: { owner: '', statuses: [ 'scheduled', 'pending' ] },
};

async function cancelRide(rideId, by, accountId) {
    const { owner, statuses } = CANCEL_RULES[ by ];
    const allowed = statuses.map(status => `'${status}'`).join(', ');
    const partner = await db.transaction(async one => {
        // The same lock as accepting and joining, so a rider cannot join a ride that is being cancelled
        await one('select 1 from velox.captains where id = (select captain_id from velox.rides where id = $1) for update', [ rideId ]);
        const cancelled = await one(
            `update velox.rides set status = 'cancelled', cancelled_by = $2
             where id = $1 and status in (${allowed}) ${owner} returning id, pool_id`,
            owner ? [ rideId, by, accountId ] : [ rideId, by ]
        );
        if (!cancelled) throw new HttpError(409, 'This ride can no longer be cancelled.');
        // Alone again before the start: back to the fare from the booking. A trip on the road keeps its price.
        return cancelled.pool_id && one(
            `update velox.rides set fare = solo_fare, discount = solo_discount, pool_id = null
             where pool_id = $1 and id <> $2 and status = 'accepted' returning id`, [ cancelled.pool_id, rideId ]
        );
    });
    return { ...await findRide(rideId), stays: partner?.id };
}

const ownerColumn = role => (role === 'captain' ? 'captain_id' : 'user_id');

const getActiveRide = userId => db.one(
    `${RIDE_SELECT} where r.user_id = $1 and r.status in ('pending', 'accepted', 'ongoing')`, [ userId ]
);

// Two when the trip is shared
const getCaptainRides = captainId => db.rows(
    `${RIDE_SELECT} where r.captain_id = $1 and r.status in ('accepted', 'ongoing') order by r.created_at`, [ captainId ]
);

// Where riders booked in the last 30 days, in squares of about 500 m. Squares
// with a single booking stay out: they could point to somebody's home.
const getDemand = () => db.rows(
    `select round(pickup_lat * 200) / 200 as lat, round(pickup_lng * 200) / 200 as lng, count(*)::int as rides
     from velox.rides where created_at > now() - interval '30 days'
     group by 1, 2 having count(*) > 1 order by 3 desc limit 200`
);

const getRideFor = (role, rideId, id) => db.one(
    `${RIDE_SELECT} where r.id = $1 and r.${ownerColumn(role)} = $2`, [ rideId, id ]
);

const getHistory = (role, id) => db.rows(
    `${RIDE_SELECT} where r.${ownerColumn(role)} = $1 and r.status in ('completed', 'cancelled')
     order by r.created_at desc limit 30`, [ id ]
);

// Offers a captain can still accept, so a page refresh does not lose them.
const getOpenOffers = captainId => db.rows(
    `${RIDE_SELECT} join velox.ride_offers o on o.ride_id = r.id
     where o.captain_id = $1 and not o.declined and r.status = 'pending' order by r.created_at`, [ captainId ]
);

async function rateRide(rideId, userId, rating, feedback) {
    // One statement, so the ride and the captain's average cannot disagree.
    const rated = await db.one(
        `with rated as (
            update velox.rides set rating = $3, feedback = $4
            where id = $1 and user_id = $2 and status = 'completed' and rating is null
            returning captain_id
         )
         update velox.captains c set rating_sum = rating_sum + $3, rating_count = rating_count + 1
         from rated where c.id = rated.captain_id returning c.id`,
        [ rideId, userId, rating, feedback || null ]
    );
    if (!rated) throw new HttpError(409, 'This ride is already rated.');
}

const getCaptainStats = captainId => db.one(
    `with done as (
        select fare + discount as fare, completed_at >= date_trunc('day', now() at time zone 'Asia/Kolkata')
            at time zone 'Asia/Kolkata' as today
        from velox.rides where captain_id = $1 and status = 'completed'
     )
     select coalesce(sum(fare), 0)::int as "totalEarnings", count(*)::int as "totalRides",
        coalesce(sum(fare) filter (where today), 0)::int as "todayEarnings",
        (count(*) filter (where today))::int as "todayRides"
     from done`, [ captainId ]
);

module.exports = {
    RATES, MAX_OTP_ATTEMPTS, calculateFare, generateOtp, present, findRide, getFare, createRide, getScheduled, shareRide, getShared, acceptRide,
    declineRide, startRide, endRide, cancelRide, getActiveRide, getCaptainRides, getDemand, getRideFor, getHistory, getOpenOffers,
    rateRide, getCaptainStats,
};
