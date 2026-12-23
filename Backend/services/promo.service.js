const db = require('../db');
const { HttpError } = require('../utils/http');

// In rupees; 0 when the fare is too low for the code
function discountFor(promo, fare) {
    if (fare < promo.min_fare) return 0;
    const amount = promo.kind === 'percent'
        ? Math.min(Math.round(fare * promo.value / 100), promo.max_discount ?? Infinity)
        : promo.value;
    return Math.min(amount, fare - 1); // a rider always pays at least ₹1
}

// Returns the promo if this rider can use it now. Each rider can use a code once;
// cancelled rides do not count. `one` is a query function, so this also runs in a transaction.
async function findUsable(one, code, userId, { lock = false } = {}) {
    const promo = await one(`select * from velox.promos where code = $1 ${lock ? 'for update' : ''}`, [ code ]);
    if (!promo || !promo.active) throw new HttpError(400, 'This promo code does not exist.');
    if (promo.expires_at && promo.expires_at < new Date()) throw new HttpError(400, 'This promo code has expired.');

    const used = await one(
        `select count(*)::int as total, (count(*) filter (where user_id = $2))::int as mine
         from velox.rides where promo_code = $1 and status <> 'cancelled'`, [ code, userId ]
    );
    if (used.mine) throw new HttpError(400, 'You have already used this promo code.');
    if (promo.usage_limit !== null && used.total >= promo.usage_limit) {
        throw new HttpError(400, 'This promo code has been used up.');
    }
    return promo;
}

const list = () => db.rows(
    `select p.*, count(r.id)::int as used, coalesce(sum(r.discount), 0)::int as given
     from velox.promos p left join velox.rides r on r.promo_code = p.code and r.status <> 'cancelled'
     group by p.code order by p.created_at desc`
);

async function create({ code, kind, value, maxDiscount, minFare, usageLimit, expiresAt }) {
    const promo = await db.one(
        `insert into velox.promos (code, kind, value, max_discount, min_fare, usage_limit, expires_at)
         values ($1, $2, $3, $4, $5, $6, $7) on conflict do nothing returning code`,
        [ code, kind, value, kind === 'percent' ? maxDiscount || null : null, minFare || 0, usageLimit || null, expiresAt || null ]
    );
    if (!promo) throw new HttpError(409, 'This code already exists.');
}

async function setActive(code, active) {
    const promo = await db.one('update velox.promos set active = $2 where code = $1 returning code', [ code, active ]);
    if (!promo) throw new HttpError(404, 'Code not found.');
}

module.exports = { discountFor, findUsable, list, create, setActive };
