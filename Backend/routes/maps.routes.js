const express = require('express');
const { query } = require('express-validator');
const maps = require('../services/maps.service');
const { authUser } = require('../middlewares/auth.middleware');
const { handle, validate } = require('../utils/http');

const router = express.Router();
const lat = () => query('lat').isFloat({ min: -90, max: 90 }).withMessage('Invalid location.').toFloat();
const lng = () => query('lng').isFloat({ min: -180, max: 180 }).withMessage('Invalid location.').toFloat();

router.get('/search', authUser,
    validate(query('q').isString().trim().isLength({ min: 3, max: 120 }).withMessage('Type at least 3 letters.'),
        lat().optional(), lng().optional()),
    handle(async (req, res) => {
        const { q, lat: nearLat, lng: nearLng } = req.query;
        const near = nearLat !== undefined && nearLng !== undefined ? { lat: nearLat, lng: nearLng } : null;
        res.json(await maps.searchPlaces(q, near));
    }));

// Only when the person presses the button, never while typing
router.get('/search-all', authUser,
    validate(query('q').isString().trim().isLength({ min: 3, max: 120 }).withMessage('Type at least 3 letters.')),
    handle(async (req, res) => {
        res.json(await maps.searchEverywhere(req.query.q));
    }));

router.get('/reverse', authUser, validate(lat(), lng()), handle(async (req, res) => {
    res.json(await maps.reverseGeocode(req.query));
}));

module.exports = router;
