const { Server } = require('socket.io');
const db = require('./db');
const accounts = require('./services/account.service');
const push = require('./services/push.service');
const { clientOrigins } = require('./utils/config');

let io;

// Each account has its own room, so every open tab or device gets the event.
const room = (role, id) => `${role}:${id}`;
// Also sends a notification to devices that asked for one. The device itself
// stays quiet while the app is open in front of the person.
function sendTo(role, id, event, data) {
    io?.to(room(role, id)).emit(event, data);
    if (id) push.send(role, id, event, data).catch(err => console.error('Notification failed:', err.message));
}

const setConnected = (id, connected) =>
    db.rows('update velox.captains set connected = $2 where id = $1', [ id, connected ]);

async function authenticate(socket, next) {
    try {
        const { token, role } = socket.handshake.auth;
        const valid = typeof token === 'string' && [ 'user', 'captain' ].includes(role);
        const session = valid && await accounts.authenticate(token, role);
        if (!session) return next(new Error('Unauthorized'));

        socket.data = { id: session.account.id, role };
        next();
    } catch (err) {
        console.error('Socket login failed:', err.message);
        next(new Error('Server error'));
    }
}

const isPosition = p => Number.isFinite(p?.lat) && Math.abs(p.lat) <= 90
    && Number.isFinite(p?.lng) && Math.abs(p.lng) <= 180;

// Saves the captain's position and shares it with everyone on the current trip.
async function updateLocation(captainId, position) {
    if (!isPosition(position)) return;
    const { lat, lng } = position;

    await db.rows('update velox.captains set lat = $2, lng = $3, located_at = now() where id = $1', [ captainId, lat, lng ]);
    const rides = await db.rows(
        'select id, user_id from velox.rides where captain_id = $1 and status in (\'accepted\', \'ongoing\')', [ captainId ]
    );
    for (const ride of rides) sendTo('user', ride.user_id, 'captain-location', { rideId: ride.id, position: { lat, lng } });
}

function initializeSocket(server) {
    io = new Server(server, { cors: { origin: clientOrigins() } });
    io.use(authenticate);

    io.on('connection', (socket) => {
        const { id, role } = socket.data;
        const logError = err => console.error('Socket event failed:', err.message);
        socket.join(room(role, id));
        if (role !== 'captain') return;

        setConnected(id, true).catch(logError);
        socket.on('update-location', position => updateLocation(id, position).catch(logError));
        socket.on('disconnect', () => {
            // Another tab may still be open
            if (!io.sockets.adapter.rooms.has(room(role, id))) setConnected(id, false).catch(logError);
        });
    });
}

// Used on logout: closes the live connections of that account.
const disconnect = (role, id) => io?.in(room(role, id)).disconnectSockets(true);

module.exports = { initializeSocket, sendTo, disconnect, close: () => io?.close() };
