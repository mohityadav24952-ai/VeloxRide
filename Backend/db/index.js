const fs = require('fs');
const path = require('path');

// One small interface over two databases that speak the same SQL:
//  - DATABASE_URL set   -> Postgres (Supabase)
//  - DATABASE_URL empty -> PGlite, an embedded Postgres for local development and tests
let client;

async function openPostgres(url) {
    const { Pool } = require('pg');
    const isLocal = /@(localhost|127\.0\.0\.1)[:/]/.test(url);
    // `sslmode` in the URL would override the ssl option below
    const connectionString = url.replace(/([?&])sslmode=[^&]*&?/, '$1').replace(/[?&]$/, '');

    // Supabase signs its certificates with its own CA. Put that certificate in
    // DB_CA_CERT to verify it; without it the connection is encrypted but unverified.
    const ca = process.env.DB_CA_CERT;
    const pool = new Pool({
        connectionString,
        ssl: isLocal ? false : ca ? { ca } : { rejectUnauthorized: false },
        max: 5,
        connectionTimeoutMillis: 15000,
    });
    // Without a listener a dropped idle connection would crash the process
    pool.on('error', err => console.error('Database connection lost:', err.message));

    return {
        query: (text, params) => pool.query(text, params),
        exec: text => pool.query(text),
        transaction: async run => {
            const connection = await pool.connect();
            try {
                await connection.query('begin');
                const result = await run(connection);
                await connection.query('commit');
                return result;
            } catch (err) {
                await connection.query('rollback').catch(() => {});
                throw err;
            } finally {
                connection.release();
            }
        },
        close: () => pool.end(),
    };
}

async function openPglite() {
    const { PGlite } = await import('@electric-sql/pglite');
    const dir = process.env.PGLITE_DIR || path.join(__dirname, '..', '.data');
    const lite = await PGlite.create(dir === 'memory' ? undefined : dir);
    return {
        query: (text, params) => lite.query(text, params),
        exec: text => lite.exec(text),
        transaction: run => lite.transaction(run),
        close: () => lite.close(),
    };
}

async function connect() {
    const url = process.env.DATABASE_URL;
    client = url ? await openPostgres(url) : await openPglite();
    await client.exec(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'));
    console.log(url ? 'Connected to Postgres' : 'Using the built-in local database');
}

const rows = async (text, params = []) => (await client.query(text, params)).rows;
const one = async (text, params = []) => (await rows(text, params))[ 0 ] || null;

// Runs `run(one)` in a transaction; an error rolls everything back.
const transaction = run => client.transaction(connection =>
    run(async (text, params = []) => (await connection.query(text, params)).rows[ 0 ] || null));
const close = () => client?.close();

module.exports = { connect, close, rows, one, transaction };
