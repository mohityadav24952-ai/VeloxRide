const db = require('../db');
const { sendTo } = require('../socket');
const rides = require('./ride.service');

// Shared rides: two riders going the same way, one captain, half the fare each.
// A rider can join until the first trip starts, so nobody is taken on a detour mid-trip.
const MAX_PICKUP_KM = 1;
const MAX_DROP_KM = 2;

const km = (lat1, lng1, lat2, lng2) => `12742 * asin(sqrt(least(1, power(sin(radians(${lat1} - ${lat2}) / 2), 2)
    + cos(radians(${lat2})) * cos(radians(${lat1})) * power(sin(radians(${lng1} - ${lng2}) / 2), 2))))`;

// "a" is the ride to join, "b" the one that wants to
const SAME_WAY = `a.id <> b.id and a.shared and b.shared and a.vehicle_type = b.vehicle_type and a.user_id <> b.user_id
    and ${km('a.pickup_lat', 'a.pickup_lng', 'b.pickup_lat', 'b.pickup_lng')} <= ${MAX_PICKUP_KM}
    and ${km('a.destination_lat', 'a.destination_lng', 'b.destination_lat', 'b.destination_lng')} <= ${MAX_DROP_KM}`;

// Puts a waiting shared ride into a captain's trip that goes the same way.
async function join(rideId) {
    const match = await db.one(
        `select a.id, a.captain_id from velox.rides b
         join velox.rides a on ${SAME_WAY}
         join velox.captains c on c.id = a.captain_id and not c.is_demo and c.vehicle_capacity >= 2
         where b.id = $1 and b.status = 'pending' and a.status = 'accepted' and a.pool_id is null
           and a.payment_status = 'unpaid' and a.order_id is null
         order by a.created_at limit 1`, [ rideId ]
    );
    if (!match) return false;

    const joined = await db.transaction(async one => {
        await one('select 1 from velox.captains where id = $1 for update', [ match.captain_id ]);
        const first = await one(
            `select seat from velox.rides where id = $1 and status = 'accepted' and captain_id = $2 and pool_id is null and order_id is null
               and (select count(*) from velox.rides where captain_id = $2 and status in ('accepted', 'ongoing')) = 1
             for update`, [ match.id, match.captain_id ]
        );
        if (!first) return false;
        const second = await one(
            `update velox.rides set status = 'accepted', captain_id = $2, seat = $3, pool_id = $4
             where id = $1 and status = 'pending' returning id`, [ rideId, match.captain_id, 1 - first.seat, match.id ]
        );
        if (!second) return false;
        await one('update velox.rides set pool_id = id where id = $1', [ match.id ]);
        await one(
            `update velox.rides set solo_fare = fare, solo_discount = discount,
                fare = round(fare / 2.0), discount = round(discount / 2.0)
             where pool_id = $1 and status = 'accepted'`, [ match.id ]
        );
        return true;
    });
    if (!joined) return false;

    const [ first, second ] = [ await rides.findRide(match.id), await rides.findRide(rideId) ];
    sendTo('user', first.user_id, 'ride-updated', rides.present(first, 'user'));
    sendTo('user', second.user_id, 'ride-confirmed', rides.present(second, 'user'));
    sendTo('captain', match.captain_id, 'ride-joined', rides.present(second, 'captain'));
    return true;
}

// True while an earlier shared ride going the same way still looks for a captain.
// The later one waits for it, or two captains would come for one shared trip.
const hasEarlierPartner = async rideId => Boolean(await db.one(
    `select 1 from velox.rides b join velox.rides a on ${SAME_WAY}
     where b.id = $1 and a.status = 'pending' and (a.searching_since, a.id) < (b.searching_since, b.id) limit 1`, [ rideId ]
));

// Tells the rider who stays that the other one left (and the fare went back).
async function notifyPartner(rideId) {
    if (!rideId) return;
    const ride = await rides.findRide(rideId);
    sendTo('user', ride.user_id, 'ride-updated', rides.present(ride, 'user'));
    sendTo('captain', ride.captain_id, 'ride-updated', rides.present(ride, 'captain'));
}

module.exports = { join, hasEarlierPartner, notifyPartner };
