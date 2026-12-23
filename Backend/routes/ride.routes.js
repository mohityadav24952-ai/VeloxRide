const express = require('express');
const { body, param } = require('express-validator');
const rides = require('../services/ride.service');
const dispatch = require('../services/dispatch.service');
const pool = require('../services/pool.service');
const chat = require('../services/chat.service');
const { authUser, authCaptain, authAny } = require('../middlewares/auth.middleware');
const { HttpError, handle, validate } = require('../utils/http');
const { sendTo } = require('../socket');

const router = express.Router();

const placeRules = field => [
    body(`${field}.address`).isString().trim().isLength({ min: 3, max: 300 }).withMessage(`Choose a ${field}.`),
    body(`${field}.lat`).isFloat({ min: -90, max: 90 }).withMessage(`Choose a ${field} from the list.`).toFloat(),
    body(`${field}.lng`).isFloat({ min: -180, max: 180 }).withMessage(`Choose a ${field} from the list.`).toFloat(),
];
const tripRules = [ ...placeRules('pickup'), ...placeRules('destination') ];
const promoRule = body('promoCode').optional({ values: 'falsy' }).isString().trim().toUpperCase()
    .isLength({ max: 20 }).withMessage('This promo code does not exist.');
const MINUTE = 60 * 1000;
const scheduleRule = body('scheduledFor').optional({ values: 'falsy' }).isISO8601().withMessage('Choose a date and time.').toDate()
    .custom(date => date > Date.now() + 10 * MINUTE && date < Date.now() + 7 * 24 * 60 * MINUTE)
    .withMessage('Plan a ride between 10 minutes and 7 days from now.');
const rideId = param('id').isUUID().withMessage('Unknown ride.');

// ---------------------------------------------------------------- rider
router.post('/fare', authUser, validate(...tripRules, promoRule), handle(async (req, res) => {
    const { pickup, destination, promoCode } = req.body;
    res.json(await rides.getFare({ userId: req.account.id, pickup, destination, promoCode }));
}));

router.post('/', authUser,
    validate(...tripRules, body('vehicleType').isIn([ 'auto', 'car', 'moto' ]).withMessage('Choose a vehicle.'), promoRule, scheduleRule,
        body('shared').optional().isBoolean({ strict: true }).withMessage('Choose if you want to share.')),
    handle(async (req, res) => {
        const { pickup, destination, vehicleType, promoCode, scheduledFor, shared } = req.body;
        const ride = await rides.createRide({ userId: req.account.id, pickup, destination, vehicleType, promoCode, scheduledFor, shared });
        res.status(201).json(rides.present(ride, 'user'));
        if (scheduledFor) dispatch.checkPlanned();
        else dispatch.start();
    }));

router.get('/scheduled', authUser, handle(async (req, res) => {
    res.json((await rides.getScheduled(req.account.id)).map(row => rides.present(row, 'user')));
}));

router.post('/:id/share', authUser, validate(rideId), handle(async (req, res) => {
    res.json({ token: await rides.shareRide(req.params.id, req.account.id) });
}));

router.get('/active', authUser, handle(async (req, res) => {
    res.json(rides.present(await rides.getActiveRide(req.account.id), 'user'));
}));

router.get('/history', authUser, handle(async (req, res) => {
    res.json((await rides.getHistory('user', req.account.id)).map(row => rides.present(row, 'user')));
}));

router.post('/:id/cancel', authUser, validate(rideId), handle(async (req, res) => {
    const ride = await rides.cancelRide(req.params.id, 'user', req.account.id);
    sendTo('captain', ride.captain_id, 'ride-cancelled', { rideId: ride.id });
    await pool.notifyPartner(ride.stays);
    await dispatch.withdrawOffers(ride.id, ride.captain_id);
    res.json(rides.present(ride, 'user'));
}));

router.post('/:id/rate', authUser,
    validate(rideId, body('rating').isInt({ min: 1, max: 5 }).withMessage('Choose 1 to 5 stars.').toInt(),
        body('feedback').optional().isString().trim().isLength({ max: 500 }).withMessage('Keep the comment under 500 characters.')),
    handle(async (req, res) => {
        await rides.rateRide(req.params.id, req.account.id, req.body.rating, req.body.feedback);
        res.json({ message: 'Rated' });
    }));

// ---------------------------------------------------------------- captain
router.get('/captain/active', authCaptain, handle(async (req, res) => {
    res.json((await rides.getCaptainRides(req.account.id)).map(row => rides.present(row, 'captain')));
}));

router.get('/captain/demand', authCaptain, handle(async (req, res) => {
    res.json(await rides.getDemand());
}));

router.get('/captain/offers', authCaptain, handle(async (req, res) => {
    res.json((await rides.getOpenOffers(req.account.id)).map(row => rides.present(row, 'captain')));
}));

router.get('/captain/history', authCaptain, handle(async (req, res) => {
    res.json((await rides.getHistory('captain', req.account.id)).map(row => rides.present(row, 'captain')));
}));

router.post('/:id/accept', authCaptain, validate(rideId), handle(async (req, res) => {
    const ride = await rides.acceptRide(req.params.id, req.account.id);
    sendTo('user', ride.user_id, 'ride-confirmed', rides.present(ride, 'user'));
    await dispatch.withdrawOffers(ride.id, req.account.id);
    res.json(rides.present(ride, 'captain'));
}));

router.post('/:id/decline', authCaptain, validate(rideId), handle(async (req, res) => {
    await rides.declineRide(req.params.id, req.account.id);
    res.json({ message: 'Declined' });
}));

router.post('/:id/start', authCaptain,
    validate(rideId, body('otp').isString().matches(/^\d{6}$/).withMessage('Enter the 6-digit code.')),
    handle(async (req, res) => {
        const ride = await rides.startRide(req.params.id, req.account.id, req.body.otp);
        sendTo('user', ride.user_id, 'ride-started', rides.present(ride, 'user'));
        res.json(rides.present(ride, 'captain'));
    }));

router.post('/:id/end', authCaptain,
    validate(rideId, body('paymentMethod').isIn([ 'cash', 'upi' ]).withMessage('Choose how the rider paid.')),
    handle(async (req, res) => {
        const ride = await rides.endRide(req.params.id, req.account.id, req.body.paymentMethod);
        sendTo('user', ride.user_id, 'ride-ended', rides.present(ride, 'user'));
        res.json(rides.present(ride, 'captain'));
    }));

router.post('/:id/captain-cancel', authCaptain, validate(rideId), handle(async (req, res) => {
    const ride = await rides.cancelRide(req.params.id, 'captain', req.account.id);
    sendTo('user', ride.user_id, 'ride-cancelled', { rideId: ride.id });
    await pool.notifyPartner(ride.stays);
    res.json(rides.present(ride, 'captain'));
}));

// ---------------------------------------------------------------- both sides
router.get('/:id/messages', authAny, validate(rideId), handle(async (req, res) => {
    res.json(await chat.list(req.claims.role, req.params.id, req.account.id));
}));

router.post('/:id/messages', authAny,
    validate(rideId, body('body').isString().trim().isLength({ min: 1, max: 300 }).withMessage('Write a message of up to 300 characters.')),
    handle(async (req, res) => {
        res.status(201).json(await chat.send(req.claims.role, req.params.id, req.account.id, req.body.body));
    }));

// ---------------------------------------------------------------- by id (kept last: ":id" matches anything)
router.get('/:id', authUser, validate(rideId), handle(async (req, res) => {
    const ride = await rides.getRideFor('user', req.params.id, req.account.id);
    if (!ride) throw new HttpError(404, 'Ride not found.');
    res.json(rides.present(ride, 'user'));
}));

module.exports = router;
