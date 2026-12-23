const express = require('express');
const { body, param } = require('express-validator');
const admin = require('../services/admin.service');
const promos = require('../services/promo.service');
const { authAdmin } = require('../middlewares/auth.middleware');
const { handle, validate } = require('../utils/http');

const router = express.Router();

router.post('/login', validate(body('password').isString().notEmpty().withMessage('Enter the password.')), handle(async (req, res) => {
    res.json({ token: admin.login(req.body.password) });
}));

router.use(authAdmin);

router.get('/overview', handle(async (req, res) => {
    res.json(await admin.overview());
}));
router.get('/rides', handle(async (req, res) => {
    res.json(await admin.rides());
}));
router.get('/captains', handle(async (req, res) => {
    res.json(await admin.captains());
}));
router.patch('/captains/:id', validate(param('id').isUUID(), body('blocked').isBoolean({ strict: true })), handle(async (req, res) => {
    await admin.setBlocked(req.params.id, req.body.blocked);
    res.json({ message: 'Saved' });
}));

const optionalInt = (field, message) => body(field).optional({ values: 'falsy' }).isInt({ min: 1, max: 1000000 }).withMessage(message).toInt();
router.get('/promos', handle(async (req, res) => {
    res.json(await promos.list());
}));
router.post('/promos', validate(
    body('code').isString().trim().toUpperCase().matches(/^[A-Z0-9]{3,20}$/).withMessage('Use 3 to 20 letters and digits for the code.'),
    body('kind').isIn([ 'percent', 'flat' ]),
    body('value').isInt({ min: 1, max: 10000 }).withMessage('Enter the discount.').toInt()
        .custom((value, { req }) => req.body.kind !== 'percent' || value <= 100).withMessage('A percentage cannot be above 100.'),
    optionalInt('maxDiscount', 'Enter the highest discount in rupees.'),
    optionalInt('minFare', 'Enter the lowest fare in rupees.'),
    optionalInt('usageLimit', 'Enter how often the code can be used.'),
    body('expiresAt').optional({ values: 'falsy' }).isISO8601().withMessage('Choose an end date.').toDate()
), handle(async (req, res) => {
    await promos.create(req.body);
    res.status(201).json({ message: 'Created' });
}));
router.patch('/promos/:code', validate(body('active').isBoolean({ strict: true })), handle(async (req, res) => {
    await promos.setActive(req.params.code, req.body.active);
    res.json({ message: 'Saved' });
}));

module.exports = router;
