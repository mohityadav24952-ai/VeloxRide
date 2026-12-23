require('dotenv').config({ quiet: true });
const http = require('http');
const { checkConfig } = require('./utils/config');
const db = require('./db');
const app = require('./app');
const socket = require('./socket');
const dispatch = require('./services/dispatch.service');
const demo = require('./services/demo.service');

const port = process.env.PORT || 3000;

async function start() {
    checkConfig();
    await db.connect();
    // Nobody is connected to a server that has just started
    await db.rows('update velox.captains set connected = false where connected');
    await demo.cleanUp();

    const server = http.createServer(app);
    socket.initializeSocket(server);
    server.listen(port, () => {
        console.log(`VeloxRide is running on http://localhost:${port}`);
        dispatch.start(); // picks up rides that were waiting before a restart
        dispatch.checkPlanned();
    });

    const shutdown = async () => {
        dispatch.stop();
        await socket.close();
        await db.close();
        process.exit(0);
    };
    process.on('SIGTERM', shutdown);
    process.on('SIGINT', shutdown);
}

start().catch(err => {
    console.error('Could not start:', err.message);
    process.exit(1);
});
