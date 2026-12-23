const db = require('../db');
const rides = require('./ride.service');
const demo = require('./demo.service');
const pool = require('./pool.service');
const { sendTo } = require('../socket');
const { UNIQUE_VIOLATION } = require('./account.service');
const { demoMode } = require('../utils/config');

// Finds captains for pending rides. While a ride waits, it is offered again every
// few seconds in a growing radius, so captains who come online later still get it.
const TICK_MS = Number(process.env.DISPATCH_TICK_MS) || 4000;
const SEARCH_SECONDS = Number(process.env.SEARCH_SECONDS) || 90;
const DEMO_AFTER_SECONDS = Number(process.env.DEMO_AFTER_SECONDS) || 8;
const radiusKm = waited => (waited < 15 ? 2 : waited < 40 ? 4 : 7);

let timer = null;
let running = false;

const offeredCaptains = async rideId =>
    (await db.rows('select captain_id from velox.ride_offers where ride_id = $1', [ rideId ])).map(o => o.captain_id);

// Tells every other captain who saw the offer that it is gone.
async function withdrawOffers(rideId, exceptCaptainId) {
    for (const id of await offeredCaptains(rideId)) {
        if (id !== exceptCaptainId) sendTo('captain', id, 'offer-withdrawn', { rideId });
    }
}

async function offerRide(ride, waited) {
    const added = await db.rows(
        `insert into velox.ride_offers (ride_id, captain_id)
         select $1::uuid, c.id from velox.captains c
         where c.status = 'active' and c.vehicle_type = $2
           -- A phone that just locked is offline, but a notification still reaches it
           and (c.connected or exists (select 1 from velox.push_subscriptions s where s.role = 'captain' and s.account_id = c.id))
           and (c.vehicle_capacity >= 2 or not $6)
           and c.located_at > now() - interval '3 minutes'
           and not exists (select 1 from velox.rides b where b.captain_id = c.id and b.status in ('accepted', 'ongoing'))
           and 12742 * asin(sqrt(least(1,
                power(sin(radians(c.lat - $3) / 2), 2)
                + cos(radians($3)) * cos(radians(c.lat)) * power(sin(radians(c.lng - $4) / 2), 2)))) <= $5
         on conflict do nothing returning captain_id`,
        [ ride.id, ride.vehicle_type, ride.pickup_lat, ride.pickup_lng, radiusKm(waited), ride.shared ]
    );
    if (!added.length) return;

    const offer = rides.present(await rides.findRide(ride.id), 'captain');
    added.forEach(({ captain_id: id }) => sendTo('captain', id, 'new-ride', offer));
}

async function giveUp(ride) {
    const cancelled = await rides.cancelRide(ride.id, 'system').catch(() => null);
    if (!cancelled) return; // accepted or cancelled in the meantime
    sendTo('user', ride.user_id, 'no-captains', { rideId: ride.id });
    await withdrawOffers(ride.id);
}

async function tick() {
    if (running) return;
    running = true;
    try {
        const pending = await db.rows(
            `select id, user_id, shared, vehicle_type, pickup_lat, pickup_lng,
                extract(epoch from now() - searching_since)::int as waited
             from velox.rides where status = 'pending' order by searching_since, id`
        );
        for (const ride of pending) {
            if (ride.shared && await pool.join(ride.id)) await withdrawOffers(ride.id);
            else if (ride.waited > SEARCH_SECONDS) await giveUp(ride);
            else if (ride.shared && await pool.hasEarlierPartner(ride.id)) continue;
            else {
                await offerRide(ride, ride.waited);
                if (demoMode() && ride.waited >= DEMO_AFTER_SECONDS) {
                    if (await demo.takeRide(ride.id)) await withdrawOffers(ride.id);
                }
            }
        }
        // Nothing waiting: stop, so an idle server does not keep querying the database.
        if (!pending.length) stop();
    } catch (err) {
        console.error('Dispatch failed:', err.message);
    } finally {
        running = false;
    }
}

function start() {
    if (!timer) timer = setInterval(tick, TICK_MS);
    return tick();
}

function stop() {
    clearInterval(timer);
    timer = null;
}

// ---------------------------------------------------------------- planned rides
const LEAD_MINUTES = Number(process.env.PLAN_LEAD_MINUTES) || 5; // start searching this long before the pickup time
const TOO_LATE_MINUTES = 15;
const MAX_TIMER_MS = 10 * 60 * 1000;
let planTimer = null;

// Starts the search for one planned ride. False if the rider is still on another trip.
async function activate(ride) {
    if (ride.late) {
        await rides.cancelRide(ride.id, 'system').catch(() => null);
        sendTo('user', ride.user_id, 'scheduled-changed', {});
        return true;
    }
    try {
        const row = await db.one(
            'update velox.rides set status = \'pending\', searching_since = now() where id = $1 and status = \'scheduled\' returning id',
            [ ride.id ]
        );
        if (row) {
            sendTo('user', ride.user_id, 'ride-activated', rides.present(await rides.findRide(ride.id), 'user'));
            start();
        }
        return true;
    } catch (err) {
        if (err.code === UNIQUE_VIOLATION) return false;
        throw err;
    }
}

// Activates everything that is due, then sleeps until the next planned ride.
async function checkPlanned() {
    clearTimeout(planTimer);
    let delay = 60 * 1000;
    try {
        const due = await db.rows(
            `select id, user_id, scheduled_for < now() - make_interval(mins => ${TOO_LATE_MINUTES}) as late
             from velox.rides where status = 'scheduled' and scheduled_for <= now() + make_interval(mins => ${LEAD_MINUTES})`
        );
        let allStarted = true;
        for (const ride of due) allStarted = await activate(ride) && allStarted;

        if (allStarted) {
            const next = await db.one('select min(scheduled_for) as at from velox.rides where status = \'scheduled\'');
            if (!next.at) return;
            delay = Math.max(1000, next.at.getTime() - LEAD_MINUTES * 60 * 1000 - Date.now());
        }
    } catch (err) {
        console.error('Checking planned rides failed:', err.message);
    }
    clearTimeout(planTimer);
    planTimer = setTimeout(checkPlanned, Math.min(delay, MAX_TIMER_MS));
}

function stopAll() {
    stop();
    clearTimeout(planTimer);
}

module.exports = { start, stop: stopAll, checkPlanned, withdrawOffers };
