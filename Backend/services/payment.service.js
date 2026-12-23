const crypto = require('crypto');
const db = require('../db');
const { HttpError } = require('../utils/http');

const RAZORPAY_ORDERS = 'https://api.razorpay.com/v1/orders';

const isConfigured = () => Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);

function requireConfigured() {
    if (!isConfigured()) throw new HttpError(503, 'Card payments are not set up. Pay by UPI or cash.');
}

// Razorpay signs "<order_id>|<payment_id>" with the key secret (HMAC-SHA256).
function isValidSignature(orderId, paymentId, signature, secret) {
    if (!orderId || !paymentId || !signature || !secret) return false;

    const expected = Buffer.from(
        crypto.createHmac('sha256', secret).update(`${orderId}|${paymentId}`).digest('hex')
    );
    const received = Buffer.from(signature);
    return expected.length === received.length && crypto.timingSafeEqual(expected, received);
}

async function createOrder(rideId, userId) {
    requireConfigured();
    const ride = await db.one(
        `select id, fare from velox.rides
         where id = $1 and user_id = $2 and status = 'ongoing' and payment_status = 'unpaid'`, [ rideId, userId ]
    );
    if (!ride) throw new HttpError(400, 'This ride cannot be paid online right now.');

    const { RAZORPAY_KEY_ID: keyId, RAZORPAY_KEY_SECRET: secret } = process.env;
    let order;
    try {
        const response = await fetch(RAZORPAY_ORDERS, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Basic ${Buffer.from(`${keyId}:${secret}`).toString('base64')}`,
            },
            body: JSON.stringify({ amount: ride.fare * 100, currency: 'INR', receipt: ride.id }), // paise
            signal: AbortSignal.timeout(10000),
        });
        order = await response.json();
        if (!response.ok) throw new Error(order.error?.description || `status ${response.status}`);
    } catch (err) {
        console.error('Razorpay order failed:', err.message);
        throw new HttpError(502, 'Could not open the payment. Pay by UPI or cash instead.');
    }

    await db.rows('update velox.rides set order_id = $2 where id = $1', [ rideId, order.id ]);
    return { orderId: order.id, amount: order.amount, currency: order.currency, keyId };
}

async function verifyPayment({ rideId, userId, orderId, paymentId, signature }) {
    requireConfigured();
    if (!isValidSignature(orderId, paymentId, signature, process.env.RAZORPAY_KEY_SECRET)) {
        throw new HttpError(400, 'The payment could not be verified.');
    }
    const ride = await db.one(
        `update velox.rides set payment_status = 'paid', payment_method = 'online', payment_id = $4
         where id = $1 and user_id = $2 and order_id = $3 returning id, captain_id`,
        [ rideId, userId, orderId, paymentId ]
    );
    if (!ride) throw new HttpError(400, 'This payment belongs to another ride.');
    return ride;
}

module.exports = { isConfigured, isValidSignature, createOrder, verifyPayment };
