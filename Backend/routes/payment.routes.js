const express = require('express');
const { body } = require('express-validator');
const payments = require('../services/payment.service');
const { authUser } = require('../middlewares/auth.middleware');
const { handle, validate } = require('../utils/http');
const { sendTo } = require('../socket');

const router = express.Router();
const rideId = body('rideId').isUUID().withMessage('Unknown ride.');

router.post('/create-order', authUser, validate(rideId), handle(async (req, res) => {
    res.status(201).json(await payments.createOrder(req.body.rideId, req.account.id));
}));

router.post('/verify', authUser,
    validate(rideId, body([ 'razorpay_order_id', 'razorpay_payment_id', 'razorpay_signature' ]).isString().notEmpty()),
    handle(async (req, res) => {
        const ride = await payments.verifyPayment({
            rideId: req.body.rideId,
            userId: req.account.id,
            orderId: req.body.razorpay_order_id,
            paymentId: req.body.razorpay_payment_id,
            signature: req.body.razorpay_signature,
        });
        sendTo('captain', ride.captain_id, 'payment-received', { rideId: ride.id });
        res.json({ paymentStatus: 'paid', paymentMethod: 'online' });
    }));

module.exports = router;
