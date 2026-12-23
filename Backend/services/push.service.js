const webpush = require('web-push');
const db = require('../db');
const { siteUrl } = require('../utils/config');

// Notifications that arrive while the app is closed. Browsers deliver them for
// free; the key pair they need is created once and kept in the database.
const TEXTS = {
    en: {
        'new-ride': r => [ `New ride: ₹${r.fare + r.discount}`, `From ${place(r.pickup)} to ${place(r.destination)}` ],
        'ride-joined': r => [ 'A second rider joined', `Pick up ${r.user.firstname} at ${place(r.pickup)}` ],
        'ride-confirmed': r => [ `${r.captain.firstname} is coming`, `Look for ${r.captain.vehicle.color} ${r.captain.vehicle.plate}` ],
        'ride-cancelled': () => [ 'Ride cancelled', 'Open VeloxRide to continue.' ],
        'no-captains': () => [ 'No captain found', 'Try again in a few minutes.' ],
        message: m => [ 'New message', m.body ],
    },
    hi: {
        'new-ride': r => [ `नई राइड: ₹${r.fare + r.discount}`, `${place(r.pickup)} से ${place(r.destination)} तक` ],
        'ride-joined': r => [ 'दूसरी सवारी जुड़ गई', `${r.user.firstname} को ${place(r.pickup)} से लें` ],
        'ride-confirmed': r => [ `${r.captain.firstname} आ रहे हैं`, `गाड़ी: ${r.captain.vehicle.color} ${r.captain.vehicle.plate}` ],
        'ride-cancelled': () => [ 'राइड रद्द हो गई', 'आगे के लिए VeloxRide खोलें।' ],
        'no-captains': () => [ 'कोई कैप्टन नहीं मिला', 'कुछ मिनट बाद फिर कोशिश करें।' ],
        message: m => [ 'नया संदेश', m.body ],
    },
};
const place = ({ address }) => address.split(',')[ 0 ];

// The server sends requests to these addresses, so accept only the real push
// services: anything else could point it at a private machine.
const PUSH_HOSTS = [ 'fcm.googleapis.com', '.push.services.mozilla.com', '.notify.windows.com', '.push.apple.com' ];
function isPushEndpoint(value) {
    try {
        const { protocol, hostname, port, username } = new URL(value);
        return protocol === 'https:' && !port && !username
            && PUSH_HOSTS.some(host => (host[ 0 ] === '.' ? hostname.endsWith(host) : hostname === host));
    } catch {
        return false;
    }
}

let keysRequest;
const getKeys = () => {
    keysRequest ??= loadKeys().catch(err => {
        keysRequest = undefined;
        throw err;
    });
    return keysRequest;
};
async function loadKeys() {
    const fresh = webpush.generateVAPIDKeys();
    await db.rows('insert into velox.settings (name, value) values (\'push-keys\', $1::jsonb) on conflict do nothing', [ JSON.stringify(fresh) ]);
    return (await db.one('select value from velox.settings where name = \'push-keys\'')).value;
}

const subscribe = (role, accountId, { endpoint, keys, lang }) => db.rows(
    `insert into velox.push_subscriptions (endpoint, role, account_id, p256dh, auth, lang) values ($1, $2, $3, $4, $5, $6)
     on conflict (endpoint, role) do update set account_id = $3, p256dh = $4, auth = $5, lang = $6`,
    [ endpoint, role, accountId, keys.p256dh, keys.auth, lang ]
);

const unsubscribe = (role, accountId, endpoint) => db.rows(
    'delete from velox.push_subscriptions where endpoint = $1 and role = $2 and account_id = $3', [ endpoint, role, accountId ]
);

// What to show for an event, or null when it is not worth a notification.
function compose(role, event, data, lang) {
    const text = (TEXTS[ lang ] || TEXTS.en)[ event ];
    if (!text || (event === 'message' && data.sender === role)) return null;
    const [ title, body ] = text(data);
    return { title, body, tag: event, url: role === 'captain' ? '/captain-home' : '/home' };
}

async function send(role, accountId, event, data) {
    if (!compose(role, event, data, 'en')) return;
    const devices = await db.rows('select * from velox.push_subscriptions where role = $1 and account_id = $2', [ role, accountId ]);
    if (!devices.length) return;

    const { publicKey, privateKey } = await getKeys();
    const site = siteUrl();
    const vapidDetails = { subject: site.startsWith('https:') ? site : 'mailto:veloxride@example.com', publicKey, privateKey };
    await Promise.all(devices.map(device => webpush.sendNotification(
        { endpoint: device.endpoint, keys: { p256dh: device.p256dh, auth: device.auth } },
        JSON.stringify(compose(role, event, data, device.lang)),
        { vapidDetails, TTL: 120, urgency: 'high', timeout: 10000 }
    ).catch(err => {
        // The browser dropped this subscription
        if ([ 404, 410 ].includes(err.statusCode)) return db.rows('delete from velox.push_subscriptions where endpoint = $1', [ device.endpoint ]);
        console.error('Notification failed:', err.statusCode || err.message);
    })));
}

module.exports = { isPushEndpoint, getKeys, subscribe, unsubscribe, compose, send };
