const fs = require('fs');
const path = require('path');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const { rateLimit } = require('express-rate-limit');
const accountRouter = require('./routes/account.routes');
const mapsRoutes = require('./routes/maps.routes');
const rideRoutes = require('./routes/ride.routes');
const paymentRoutes = require('./routes/payment.routes');
const pushRoutes = require('./routes/push.routes');
const google = require('./services/google.service');
const adminRoutes = require('./routes/admin.routes');
const payments = require('./services/payment.service');
const rides = require('./services/ride.service');
const { HttpError, handle, errorHandler } = require('./utils/http');
const { clientOrigins, demoMode } = require('./utils/config');

const app = express();

// Render puts one proxy in front of the app. Without this every visitor shares
// the proxy's IP and the rate limiter blocks everyone together.
const trustProxy = process.env.TRUST_PROXY || (process.env.RENDER ? '1' : '');
if (trustProxy) app.set('trust proxy', Number(trustProxy) || trustProxy);

app.use(helmet({
    contentSecurityPolicy: {
        directives: {
            defaultSrc: [ "'self'" ],
            scriptSrc: [ "'self'", 'https://checkout.razorpay.com', 'https://accounts.google.com/gsi/client' ],
            styleSrc: [ "'self'", "'unsafe-inline'", 'https://accounts.google.com/gsi/style' ], // Leaflet and React set inline styles
            imgSrc: [ "'self'", 'data:', 'https://tile.openstreetmap.org', 'https://*.razorpay.com' ],
            connectSrc: [ "'self'", 'ws:', 'wss:', 'https://photon.komoot.io', 'https://*.razorpay.com', 'https://accounts.google.com/gsi/' ],
            frameSrc: [ 'https://*.razorpay.com', 'https://accounts.google.com/gsi/' ],
            upgradeInsecureRequests: process.env.RENDER ? [] : null,
        },
    },
    // OpenStreetMap refuses tile requests that carry no Referer
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
}));
app.use(cors({ origin: clientOrigins() }));
app.use(express.json({ limit: '50kb' }));

const limiter = limit => rateLimit({
    windowMs: 15 * 60 * 1000,
    limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { message: 'Too many attempts. Wait a few minutes and try again.' },
});

// Tight on passwords; looser on anything that calls the shared map servers.
app.use([ '/users/login', '/users/google', '/users/register', '/captains/login', '/captains/register',
    '/users/password', '/captains/password', '/users/forgot-password', '/captains/forgot-password',
    '/users/reset-password', '/captains/reset-password', '/admin-api/login' ], limiter(Number(process.env.AUTH_LIMIT) || 30));
app.use([ '/maps', '/rides/fare' ], limiter(300));

app.get('/health', (req, res) => {
    res.json({ status: 'ok' });
});
app.get('/config', (req, res) => {
    res.json({ demoMode: demoMode(), razorpay: payments.isConfigured(), googleClientId: google.clientId() });
});
app.use('/users', accountRouter('user'));
app.use('/captains', accountRouter('captain'));
app.use('/maps', mapsRoutes);
app.use('/rides', rideRoutes);
app.use('/payments', paymentRoutes);
app.use('/push', pushRoutes);
app.use('/admin-api', adminRoutes);

// Public: a rider's trip link, for family and friends
app.get('/track/:token', limiter(600), handle(async (req, res) => {
    res.set('Cache-Control', 'no-store').json(await rides.getShared(req.params.token));
}));

// After `npm run build` this server also serves the website, so one free service is enough.
const dist = path.join(__dirname, '..', 'frontend', 'dist');
if (fs.existsSync(dist)) {
    // Files in /assets have a hash in their name, so they never change
    app.use('/assets', express.static(path.join(dist, 'assets'), { immutable: true, maxAge: '1y', fallthrough: false }));
    app.use(express.static(dist));
    // Page addresses such as /home belong to the React app
    app.get('*', (req, res, next) => {
        if (!req.headers.accept?.includes('text/html')) return next();
        res.sendFile(path.join(dist, 'index.html'));
    });
}

app.use((req, res, next) => next(new HttpError(404, 'Not found')));
app.use(errorHandler);

module.exports = app;
