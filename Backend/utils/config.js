const crypto = require('crypto');

const isProduction = process.env.NODE_ENV === 'production' || Boolean(process.env.RENDER);

// Stop with a clear message instead of failing later on the first request.
function checkConfig() {
    if (isProduction) {
        const missing = [ 'DATABASE_URL', 'JWT_SECRET' ].filter(name => !process.env[ name ]);
        if (missing.length) {
            throw new Error(`Missing environment variables: ${missing.join(', ')}`);
        }
    } else if (!process.env.JWT_SECRET) {
        process.env.JWT_SECRET = crypto.randomBytes(32).toString('hex');
        console.log('JWT_SECRET is not set: using a temporary one, so a restart logs everyone out.');
    }
}

// CLIENT_URL can hold several origins, comma-separated. Empty means same origin only.
const clientOrigins = () => (process.env.CLIENT_URL || '')
    .split(',')
    .map(origin => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);

// Address of the website, for links in emails. Never taken from the request: a
// forged Host header would send reset links to someone else's site.
const siteUrl = () => (process.env.SITE_URL || clientOrigins()[ 0 ] || process.env.RENDER_EXTERNAL_URL || `http://localhost:${process.env.PORT || 3000}`).replace(/\/+$/, '');

const demoMode = () => process.env.DEMO_MODE === 'true';

module.exports = { isProduction, checkConfig, clientOrigins, siteUrl, demoMode };
