const express = require('express');
const { body } = require('express-validator');
const push = require('../services/push.service');
const { authAny } = require('../middlewares/auth.middleware');
const { handle, validate } = require('../utils/http');

const router = express.Router();
const endpoint = body('endpoint').isString().isLength({ max: 1000 }).custom(push.isPushEndpoint)
    .withMessage('This browser\'s notification service is not supported.');
const key = name => body(`keys.${name}`).isString().matches(/^[\w-]{16,200}={0,2}$/).withMessage('The notification key is not valid.');

router.get('/key', handle(async (req, res) => {
    res.json({ key: (await push.getKeys()).publicKey });
}));

router.post('/subscribe', authAny, validate(endpoint, key('p256dh'), key('auth'), body('lang').isIn([ 'en', 'hi' ])), handle(async (req, res) => {
    await push.subscribe(req.claims.role, req.account.id, req.body);
    res.status(201).json({ message: 'Notifications are on' });
}));

router.post('/unsubscribe', authAny, validate(endpoint), handle(async (req, res) => {
    await push.unsubscribe(req.claims.role, req.account.id, req.body.endpoint);
    res.json({ message: 'Notifications are off' });
}));

module.exports = router;
