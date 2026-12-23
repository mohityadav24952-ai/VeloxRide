const crypto = require('crypto');
const db = require('../db');
const accounts = require('./account.service');
const { disconnect } = require('../socket');
const { HttpError } = require('../utils/http');

const MIN_PASSWORD = 10;

// The admin is not an account that someone could register: it is whoever knows
// ADMIN_PASSWORD, which only the owner of the server can set.
function login(password) {
    const expected = process.env.ADMIN_PASSWORD || '';
    if (expected.length < MIN_PASSWORD) {
        throw new HttpError(503, `The dashboard is off. Set ADMIN_PASSWORD (at least ${MIN_PASSWORD} characters) on the server.`);
    }
    const digest = text => crypto.createHash('sha256').update(text).digest();
    if (!crypto.timingSafeEqual(digest(password), digest(expected))) throw new HttpError(401, 'Wrong password.');
    return accounts.createToken('admin', 'admin');
}

async function overview() {
    const totals = await db.one(
        `select
            (select count(*) from velox.users)::int as riders,
            (select count(*) from velox.captains where not is_demo)::int as captains,
            (select count(*) from velox.captains where connected and status = 'active')::int as "onlineNow",
            (select count(*) from velox.rides where status in ('pending', 'accepted', 'ongoing'))::int as "activeRides",
            count(*) filter (where status = 'completed')::int as completed,
            count(*) filter (where status = 'cancelled')::int as cancelled,
            coalesce(sum(fare + discount) filter (where status = 'completed'), 0)::int as "fareTotal",
            coalesce(sum(discount) filter (where status = 'completed'), 0)::int as "discountTotal"
         from velox.rides`
    );
    // Every day appears, also the ones without rides
    const days = await db.rows(
        `select to_char(day, 'YYYY-MM-DD') as day, count(r.id)::int as rides, coalesce(sum(r.fare + r.discount), 0)::int as fares
         from generate_series((now() at time zone 'Asia/Kolkata')::date - 13, (now() at time zone 'Asia/Kolkata')::date, interval '1 day') as day
         left join velox.rides r on r.status = 'completed' and (r.completed_at at time zone 'Asia/Kolkata')::date = day::date
         group by day order by day`
    );
    return { totals, days };
}

const rides = () => db.rows(
    `select r.id, r.status, r.cancelled_by as "cancelledBy", r.pickup, r.destination, r.vehicle_type as "vehicleType",
        r.fare, r.discount, r.payment_method as "paymentMethod", r.rating, r.feedback, r.created_at as "createdAt",
        u.firstname as rider, c.firstname as captain, coalesce(c.is_demo, false) as "isDemo"
     from velox.rides r join velox.users u on u.id = r.user_id left join velox.captains c on c.id = r.captain_id
     order by r.created_at desc limit 50`
);

const captains = () => db.rows(
    `select c.id, c.firstname, c.lastname, c.email, c.vehicle_type as "vehicleType", c.vehicle_plate as plate, c.blocked,
        (c.connected and c.status = 'active') as online,
        case when c.rating_count > 0 then round(c.rating_sum::numeric / c.rating_count, 1)::float end as rating,
        (count(r.id) filter (where r.status = 'completed'))::int as rides,
        coalesce(sum(r.fare + r.discount) filter (where r.status = 'completed'), 0)::int as earned
     from velox.captains c left join velox.rides r on r.captain_id = c.id
     where not c.is_demo group by c.id order by c.created_at desc limit 200`
);

async function setBlocked(captainId, blocked) {
    const captain = await db.one(
        `update velox.captains c set blocked = $2, status = 'inactive'
         where id = $1 and not (c.is_demo or ($2 and exists
            (select 1 from velox.rides r where r.captain_id = c.id and r.status in ('accepted', 'ongoing'))))
         returning id`, [ captainId, blocked ]
    );
    if (!captain) throw new HttpError(409, 'This captain is on a ride. Try again when it is finished.');
    if (blocked) disconnect('captain', captainId);
}

module.exports = { login, overview, rides, captains, setBlocked };
