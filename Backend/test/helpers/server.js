const http = require('http');
const path = require('path');
const { spawn } = require('child_process');
const { io } = require('socket.io-client');

const CLOCK_TOWER = { address: 'Clock Tower, Dehradun', lat: 30.3244, lng: 78.0418 };
const ISBT = { address: 'ISBT, Dehradun', lat: 30.2880, lng: 77.9980 };

// Stands in for OSRM, so tests never call the public server.
const startFakeOsrm = () => new Promise(resolve => {
    const server = http.createServer((req, res) => {
        const coordinates = req.url.split('/').at(-1).split('?')[ 0 ].split(';').map(p => p.split(',').map(Number));
        res.end(JSON.stringify({ routes: [ { distance: 6000, duration: 600, geometry: { coordinates } } ] }));
    }).listen(0, '127.0.0.1', () => resolve(server));
});

// Starts the real server.js with an in-memory database.
async function startServer(env = {}) {
    const osrm = await startFakeOsrm();
    const port = 20000 + Math.floor(Math.random() * 20000);
    const child = spawn(process.execPath, [ 'server.js' ], {
        cwd: path.join(__dirname, '..', '..'),
        env: {
            ...process.env, DATABASE_URL: process.env.TEST_DATABASE_URL || '', PGLITE_DIR: 'memory', JWT_SECRET: 'test', DEMO_MODE: 'false',
            RAZORPAY_KEY_ID: '', RAZORPAY_KEY_SECRET: '', CLIENT_URL: '', BREVO_API_KEY: '', ADMIN_PASSWORD: '', GOOGLE_CLIENT_ID: '', SITE_URL: '', AUTH_LIMIT: '1000',
            DISPATCH_TICK_MS: '200', OSRM_URL: `http://127.0.0.1:${osrm.address().port}`, PORT: String(port), ...env,
        },
    });
    let log = '';
    await new Promise((resolve, reject) => {
        const onData = chunk => {
            log += chunk;
            if (log.includes('is running')) resolve();
        };
        child.stdout.on('data', onData);
        child.stderr.on('data', onData);
        child.on('exit', () => reject(new Error(`Server stopped:\n${log}`)));
    });

    const url = `http://127.0.0.1:${port}`;
    const sockets = [];

    async function call(method, route, { token, body } = {}) {
        const response = await fetch(url + route, {
            method,
            headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
            body: body && JSON.stringify(body),
        });
        return { status: response.status, data: await response.json() };
    }

    // A connected client that remembers every event it received
    async function connect(role, token) {
        const socket = io(url, { auth: { token, role }, transports: [ 'websocket' ], reconnection: false });
        sockets.push(socket);
        const events = [];
        socket.onAny((name, data) => events.push({ name, data }));
        await new Promise((resolve, reject) => {
            socket.on('connect', resolve);
            socket.on('connect_error', reject);
        });
        // `rideId` skips events about rides that earlier tests left open
        const waitFor = async (name, { ms = 8000, rideId } = {}) => {
            const until = Date.now() + ms;
            while (Date.now() < until) {
                const index = events.findIndex(event => event.name === name && (!rideId || [ event.data.id, event.data.rideId ].includes(rideId)));
                if (index >= 0) return events.splice(index, 1)[ 0 ].data;
                await new Promise(resolve => setTimeout(resolve, 20));
            }
            throw new Error(`No "${name}" event. Received: ${events.map(e => e.name).join(', ') || 'nothing'}`);
        };
        return { socket, events, waitFor };
    }

    let count = 0;
    async function rider() {
        const { data } = await call('POST', '/users/register', {
            body: { firstname: 'Asha', lastname: '', email: `rider${++count}@example.com`, password: 'secret1' },
        });
        return { ...data, ...(await connect('user', data.token)) };
    }

    async function captain({ type = 'car', at = CLOCK_TOWER, online = true } = {}) {
        const { data } = await call('POST', '/captains/register', {
            body: {
                firstname: 'Ravi', email: `captain${++count}@example.com`, password: 'secret1', upiId: 'ravi@okbank',
                vehicle: { type, color: 'White', plate: 'uk07 ab 1234', capacity: 4 },
            },
        });
        const connection = await connect('captain', data.token);
        connection.socket.emit('update-location', { lat: at.lat + 0.002, lng: at.lng });
        if (online) await call('PATCH', '/captains/status', { token: data.token, body: { status: 'active' } });
        return { ...data, ...connection };
    }

    const book = (token, vehicleType = 'car', extra = {}) => call('POST', '/rides', {
        token, body: { pickup: CLOCK_TOWER, destination: ISBT, vehicleType, ...extra },
    });

    async function stop() {
        sockets.forEach(socket => socket.disconnect());
        child.removeAllListeners('exit');
        child.kill();
        osrm.close();
    }

    return { call, connect, rider, captain, book, stop, log: () => log };
}

module.exports = { startServer, CLOCK_TOWER, ISBT };
