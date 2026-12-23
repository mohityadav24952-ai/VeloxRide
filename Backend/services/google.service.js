const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { HttpError } = require('../utils/http');

// "Continue with Google": the browser gets a signed ID token from Google, and
// this checks the signature with Google's public keys. No client secret needed.
const ISSUERS = [ 'https://accounts.google.com', 'accounts.google.com' ];
const HOUR = 60 * 60 * 1000;

const clientId = () => process.env.GOOGLE_CLIENT_ID || '';
let cache = { keys: [], at: 0 };

async function publicKey(kid) {
    const find = () => cache.keys.find(key => key.kid === kid);
    // Google changes its keys every few days. An unknown one means ours are old,
    // but made-up ids must not make us ask Google on every request.
    const age = Date.now() - cache.at;
    if (age > HOUR || (!find() && age > HOUR / 60)) {
        const response = await fetch(process.env.GOOGLE_CERTS_URL || 'https://www.googleapis.com/oauth2/v3/certs', {
            signal: AbortSignal.timeout(8000),
        });
        if (!response.ok) throw new Error(`Google keys: status ${response.status}`);
        cache = { keys: (await response.json()).keys, at: Date.now() };
    }
    const jwk = find();
    return jwk && crypto.createPublicKey({ key: jwk, format: 'jwk' });
}

// Returns { sub, email, firstname, lastname } of a verified Google account.
async function verify(token) {
    if (!clientId()) throw new HttpError(503, 'Google login is not set up on this server.');

    let key;
    try {
        key = await publicKey(jwt.decode(token, { complete: true })?.header.kid);
    } catch (err) {
        console.error('Google login failed:', err.message);
        throw new HttpError(502, 'Google login is not answering. Log in with your email instead.');
    }
    let claims;
    try {
        claims = jwt.verify(token, key, { algorithms: [ 'RS256' ], audience: clientId(), issuer: ISSUERS });
    } catch {
        throw new HttpError(401, 'Google login failed. Try again.');
    }
    if (!claims.email || claims.email_verified !== true) throw new HttpError(401, 'Verify your email with Google first.');
    return {
        sub: claims.sub,
        email: claims.email.toLowerCase(),
        firstname: (claims.given_name || claims.name || 'Rider').slice(0, 50),
        lastname: (claims.family_name || '').slice(0, 50),
    };
}

module.exports = { clientId, verify };
