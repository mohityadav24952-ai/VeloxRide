const crypto = require('crypto');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const db = require('../db');
const { HttpError } = require('../utils/http');
const { siteUrl } = require('../utils/config');
const { sendMail } = require('./mail.service');

// Table names come only from this map, never from a request.
const TABLES = { user: 'velox.users', captain: 'velox.captains' };
const TOKEN_TTL_SECONDS = 24 * 60 * 60;
const UNIQUE_VIOLATION = '23505';

const publicUser = row => ({
    id: row.id,
    firstname: row.firstname,
    lastname: row.lastname,
    email: row.email,
    hasPassword: row.password !== NO_PASSWORD,
});

// Accounts made with Google have no password until one is chosen by email
const NO_PASSWORD = '!';

const publicCaptain = row => ({
    ...publicUser(row),
    status: row.status,
    upiId: row.upi_id,
    vehicle: {
        type: row.vehicle_type,
        color: row.vehicle_color,
        plate: row.vehicle_plate,
        capacity: row.vehicle_capacity,
    },
    rating: {
        average: row.rating_count ? row.rating_sum / row.rating_count : 0,
        count: row.rating_count,
    },
});

const toPublic = (role, row) => (role === 'captain' ? publicCaptain(row) : publicUser(row));

const createToken = (role, id) => jwt.sign({ sub: id, role }, process.env.JWT_SECRET, {
    expiresIn: TOKEN_TTL_SECONDS,
    jwtid: crypto.randomUUID(),
});

const session = (role, row) => ({ token: createToken(role, row.id), account: toPublic(role, row) });

// Returns { account (database row), claims } or null when the token is not valid.
async function authenticate(token, role) {
    let claims;
    try {
        claims = jwt.verify(token, process.env.JWT_SECRET);
    } catch {
        return null;
    }
    if (claims.role !== role) return null;
    if (await db.one('select 1 from velox.revoked_tokens where jti = $1', [ claims.jti ])) return null;

    if (role === 'admin') return { account: { id: 'admin' }, claims };
    const account = await db.one(`select * from ${TABLES[ role ]} where id = $1`, [ claims.sub ]);
    if (!account || account.blocked) return null;
    // A new password ends every older session
    if (claims.iat < Math.floor(account.password_changed_at.getTime() / 1000)) return null;
    return { account, claims };
}

async function insertAccount(sql, params) {
    try {
        return await db.one(sql, params);
    } catch (err) {
        if (err.code === UNIQUE_VIOLATION) {
            throw new HttpError(409, 'An account with this email already exists. Log in instead.');
        }
        throw err;
    }
}

async function registerUser({ firstname, lastname = '', email, password }) {
    const row = await insertAccount(
        'insert into velox.users (firstname, lastname, email, password) values ($1, $2, $3, $4) returning *',
        [ firstname, lastname, email, await bcrypt.hash(password, 10) ]
    );
    return session('user', row);
}

async function registerCaptain({ firstname, lastname = '', email, password, vehicle, upiId }) {
    const row = await insertAccount(
        `insert into velox.captains
            (firstname, lastname, email, password, vehicle_type, vehicle_color, vehicle_plate, vehicle_capacity, upi_id)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9) returning *`,
        [ firstname, lastname, email, await bcrypt.hash(password, 10),
            vehicle.type, vehicle.color, vehicle.plate, vehicle.capacity, upiId || null ]
    );
    return session('captain', row);
}

async function login(role, { email, password }) {
    const row = await db.one(`select * from ${TABLES[ role ]} where email = $1`, [ email ]);
    if (!row || !(await bcrypt.compare(password, row.password))) {
        throw new HttpError(401, 'Wrong email or password.');
    }
    if (row.blocked) throw new HttpError(403, 'This account is blocked. Contact VeloxRide support.');
    return session(role, row);
}

async function loginWithGoogle({ sub, email, firstname, lastname }) {
    const known = await db.one('select * from velox.users where google_sub = $1', [ sub ]);
    if (known?.blocked) throw new HttpError(403, 'This account is blocked. Contact VeloxRide support.');
    if (known) return session('user', known);

    // Emails are not verified at sign-up. Joining the two accounts would let someone who
    // registered another person's address keep a working password to it.
    const created = await db.one(
        `insert into velox.users (firstname, lastname, email, password, google_sub) values ($1, $2, $3, $4, $5)
         on conflict do nothing returning *`, [ firstname, lastname, email, NO_PASSWORD, sub ]
    );
    if (!created) throw new HttpError(409, 'This email already has an account with a password. Log in with the password.');
    return session('user', created);
}

async function logout(role, account, claims) {
    await db.rows('delete from velox.revoked_tokens where expires_at < now()');
    await db.rows(
        'insert into velox.revoked_tokens (jti, expires_at) values ($1, to_timestamp($2)) on conflict do nothing',
        [ claims.jti, claims.exp ]
    );
    if (role === 'captain') await setCaptainStatus(account.id, 'inactive');
}

async function updateUser(id, { firstname, lastname = '' }) {
    return publicUser(await db.one(
        'update velox.users set firstname = $2, lastname = $3 where id = $1 returning *',
        [ id, firstname, lastname ]
    ));
}

async function updateCaptain(id, { firstname, lastname = '', vehicle, upiId }) {
    return publicCaptain(await db.one(
        `update velox.captains set firstname = $2, lastname = $3, vehicle_type = $4, vehicle_color = $5,
            vehicle_plate = $6, vehicle_capacity = $7, upi_id = $8
         where id = $1 returning *`,
        [ id, firstname, lastname, vehicle.type, vehicle.color, vehicle.plate, vehicle.capacity, upiId || null ]
    ));
}

async function changePassword(role, account, { currentPassword, newPassword }) {
    if (!(await bcrypt.compare(currentPassword, account.password))) {
        throw new HttpError(400, 'Your current password is wrong.');
    }
    await setPassword(role, account.id, newPassword);
    return createToken(role, account.id); // the old one has just stopped working
}

const setPassword = async (role, id, password) => db.rows(
    `update ${TABLES[ role ]} set password = $2, password_changed_at = now() where id = $1`,
    [ id, await bcrypt.hash(password, 10) ]
);

const hashToken = token => crypto.createHash('sha256').update(token).digest('hex');
const RESET_MINUTES = 30;

// Emails a reset link if the account exists. The caller must answer the same way
// either way, so nobody can use this to find out who has an account.
async function requestReset(role, email) {
    const account = await db.one(`select id, firstname, email from ${TABLES[ role ]} where email = $1`, [ email ]);
    if (!account) return;

    const token = crypto.randomBytes(32).toString('hex');
    await db.rows('delete from velox.password_resets where expires_at < now() or (role = $1 and account_id = $2)', [ role, account.id ]);
    await db.rows(
        `insert into velox.password_resets (token_hash, role, account_id, expires_at)
         values ($1, $2, $3, now() + make_interval(mins => $4))`,
        [ hashToken(token), role, account.id, RESET_MINUTES ]
    );
    // After "#", so the token never reaches a server log
    const link = `${siteUrl()}/reset-password#role=${role}&token=${token}`;
    await sendMail({
        to: account.email,
        subject: 'Reset your VeloxRide password',
        text: `Hi ${account.firstname},\n\nOpen this link to choose a new password. It works once, for ${RESET_MINUTES} minutes:\n\n${link}\n\nIf you did not ask for this, ignore this email. Your password stays the same.`,
    });
}

async function resetPassword(role, token, password) {
    const reset = await db.one(
        'delete from velox.password_resets where token_hash = $1 and role = $2 and expires_at > now() returning account_id',
        [ hashToken(token), role ]
    );
    if (!reset) throw new HttpError(400, 'This link has expired or was already used. Ask for a new one.');
    await setPassword(role, reset.account_id, password);
}

async function setCaptainStatus(id, status) {
    return publicCaptain(await db.one(
        'update velox.captains set status = $2 where id = $1 returning *', [ id, status ]
    ));
}

module.exports = {
    UNIQUE_VIOLATION, toPublic, createToken, authenticate, requestReset, resetPassword, registerUser, registerCaptain, login, loginWithGoogle, logout,
    updateUser, updateCaptain, changePassword, setCaptainStatus,
};
