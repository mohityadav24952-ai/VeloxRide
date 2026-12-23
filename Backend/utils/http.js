const { validationResult } = require('express-validator');

// An error that carries the HTTP status to send back to the client.
class HttpError extends Error {
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}

// Express 4 does not catch rejected promises, so every async handler goes through this.
const handle = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// Runs the validators, then answers 400 with the first problem if there is one.
const validate = (...rules) => [ ...rules, (req, res, next) => {
    const errors = validationResult(req).array();
    if (errors.length) return next(new HttpError(400, errors[ 0 ].msg));
    next();
} ];

// Express recognises an error handler by its four arguments.
// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
    const status = err.status || 500;
    if (status >= 500) console.error(err);
    // Unexpected errors can contain internals (SQL, hostnames), so they stay in the log.
    const isOurs = err instanceof HttpError || status < 500;
    res.status(status).json({ message: isOurs ? err.message : 'Something went wrong. Please try again.' });
}

module.exports = { HttpError, handle, validate, errorHandler };
