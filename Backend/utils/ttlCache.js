// Small in-memory cache. Keeps repeat lookups away from the free public map servers.
module.exports = function ttlCache({ max = 500, ttlMs = 60 * 60 * 1000 } = {}) {
    const entries = new Map();

    return {
        get(key) {
            const entry = entries.get(key);
            if (!entry) return undefined;
            if (entry.expires < Date.now()) {
                entries.delete(key);
                return undefined;
            }
            return entry.value;
        },
        set(key, value) {
            if (entries.size >= max) entries.delete(entries.keys().next().value); // drop the oldest
            entries.set(key, { value, expires: Date.now() + ttlMs });
        },
        clear: () => entries.clear(),
    };
};
