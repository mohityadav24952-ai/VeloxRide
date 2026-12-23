const jwt = require('jsonwebtoken');
const accounts = require('../services/account.service');
const { HttpError, handle } = require('../utils/http');

const requireRole = role => handle(async (req, res, next) => {
    const [ scheme, token ] = (req.headers.authorization || '').split(' ');
    const session = scheme === 'Bearer' && token && await accounts.authenticate(token, role);
    if (!session) throw new HttpError(401, 'Log in again to continue.');

    req.account = session.account;
    req.claims = session.claims;
    next();
});

// For routes that both sides of a ride use. The role is read from the token,
// and authenticate() then verifies that token for that role.
const authAny = (req, res, next) => {
    const role = jwt.decode((req.headers.authorization || '').split(' ')[ 1 ] || '')?.role;
    return requireRole([ 'user', 'captain' ].includes(role) ? role : 'user')(req, res, next);
};

module.exports = {
    authAny, authAdmin: requireRole('admin'), authUser: requireRole('user'), authCaptain: requireRole('captain'), requireRole };
