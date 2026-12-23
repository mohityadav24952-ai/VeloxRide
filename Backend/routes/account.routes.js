const express = require('express');
const { body } = require('express-validator');
const accounts = require('../services/account.service');
const rides = require('../services/ride.service');
const dispatch = require('../services/dispatch.service');
const { requireRole } = require('../middlewares/auth.middleware');
const mail = require('../services/mail.service');
const google = require('../services/google.service');
const { HttpError, handle, validate } = require('../utils/http');
const { disconnect } = require('../socket');

const email = body('email').isString().trim().toLowerCase().isEmail().withMessage('Enter a valid email address.');
const nameRules = [
    body('firstname').isString().trim().isLength({ min: 2, max: 50 }).withMessage('First name needs at least 2 letters.'),
    body('lastname').optional().isString().trim().isLength({ max: 50 }).withMessage('Last name is too long.'),
];
// bcrypt only reads the first 72 bytes
const passwordRule = field => body(field).isString().isLength({ min: 6, max: 72 })
    .withMessage('The password needs 6 to 72 characters.');
const vehicleRules = [
    body('vehicle.type').isIn([ 'car', 'moto', 'auto' ]).withMessage('Choose a vehicle type.'),
    body('vehicle.color').isString().trim().isLength({ min: 3, max: 30 }).withMessage('Enter the vehicle colour.'),
    body('vehicle.plate').isString().trim().toUpperCase().isLength({ min: 4, max: 15 }).withMessage('Enter the number plate.'),
    body('vehicle.capacity').isInt({ min: 1, max: 8 }).withMessage('Seats must be between 1 and 8.').toInt(),
    body('upiId').optional({ values: 'falsy' }).isString().trim().matches(/^[\w.-]{2,100}@[A-Za-z][A-Za-z0-9]{1,60}$/)
        .withMessage('Enter a UPI ID like name@bank.'),
];

// Riders and captains share the same account routes.
function accountRouter(role) {
    const router = express.Router();
    const auth = requireRole(role);
    const isCaptain = role === 'captain';
    const profileRules = isCaptain ? [ ...nameRules, ...vehicleRules ] : nameRules;

    router.post('/register', validate(email, passwordRule('password'), ...profileRules), handle(async (req, res) => {
        const register = isCaptain ? accounts.registerCaptain : accounts.registerUser;
        res.status(201).json(await register(req.body));
    }));

    router.post('/login', validate(email, body('password').isString().notEmpty().withMessage('Enter your password.')),
        handle(async (req, res) => {
            res.json(await accounts.login(role, req.body));
        }));

    router.get('/profile', auth, (req, res) => {
        res.json(accounts.toPublic(role, req.account));
    });

    router.put('/profile', auth, validate(...profileRules), handle(async (req, res) => {
        const update = isCaptain ? accounts.updateCaptain : accounts.updateUser;
        res.json(await update(req.account.id, req.body));
    }));

    router.put('/password', auth,
        validate(body('currentPassword').isString().withMessage('Enter your current password.'), passwordRule('newPassword')),
        handle(async (req, res) => {
            res.json({ token: await accounts.changePassword(role, req.account, req.body) });
        }));

    router.post('/forgot-password', validate(email), handle(async (req, res) => {
        if (!mail.isAvailable()) throw new HttpError(503, 'Password reset by email is not set up on this server yet.');
        res.json({ message: 'If this account exists, a reset link is on its way.' });
        await accounts.requestReset(role, req.body.email)
            .catch(err => console.error('Password reset email failed:', err.message));
    }));

    router.post('/reset-password',
        validate(body('token').isString().isLength({ min: 64, max: 64 }).withMessage('This link is not complete. Open it from the email again.'),
            passwordRule('password')),
        handle(async (req, res) => {
            await accounts.resetPassword(role, req.body.token, req.body.password);
            res.json({ message: 'Password changed' });
        }));

    router.post('/logout', auth, handle(async (req, res) => {
        await accounts.logout(role, req.account, req.claims);
        disconnect(role, req.account.id);
        res.json({ message: 'Logged out' });
    }));

    // Riders only: a captain account also needs a vehicle
    if (!isCaptain) {
        router.post('/google', validate(body('credential').isString().isLength({ min: 20, max: 4000 }).withMessage('Google login failed. Try again.')),
            handle(async (req, res) => {
                res.json(await accounts.loginWithGoogle(await google.verify(req.body.credential)));
            }));
    }

    if (isCaptain) {
        router.patch('/status', auth, validate(body('status').isIn([ 'active', 'inactive' ])), handle(async (req, res) => {
            res.json(await accounts.setCaptainStatus(req.account.id, req.body.status));
            if (req.body.status === 'active') dispatch.start();
        }));

        router.get('/stats', auth, handle(async (req, res) => {
            res.json(await rides.getCaptainStats(req.account.id));
        }));
    }

    return router;
}

module.exports = accountRouter;
