import { api } from './api'

// Place names come from Photon, a free OpenStreetMap search. The browser asks it
// directly: it can refuse cloud servers, whose address is shared by many apps.
// If that fails, our own server tries.
const PHOTON = 'https://photon.komoot.io'
const COUNTRY = 'IN'
const PATIENCE_MS = 6000

async function photon(path, params, signal) {
  const limit = new AbortController()
  const stop = () => limit.abort()
  const timer = setTimeout(stop, PATIENCE_MS)
  signal?.addEventListener('abort', stop)
  try {
    const response = await fetch(`${PHOTON}${path}?${new URLSearchParams({ ...params, lang: 'en' })}`, { signal: limit.signal })
    if (!response.ok) throw new Error(`Photon: ${response.status}`)
    return (await response.json()).features
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', stop)
  }
}

// The same shape as toPlace in Backend/services/maps.service.js
const toPlace = ({ properties: p, geometry }) => ({
  address: [...new Set([p.name, [p.housenumber, p.street].filter(Boolean).join(' '), p.locality, p.district, p.city, p.state].filter(Boolean))].join(', '),
  lat: geometry.coordinates[1],
  lng: geometry.coordinates[0],
})

// `near` is { lat, lng } already rounded, or null
export async function searchPlaces(q, near, signal) {
  try {
    const features = await photon('/api/', { q, limit: 12, ...(near && { lat: near.lat, lon: near.lng }) }, signal)
    const places = features.filter(f => f.properties.countrycode === COUNTRY).map(toPlace).filter(place => place.address)
    return [...new Map(places.map(place => [place.address, place])).values()].slice(0, 6)
  } catch {
    signal?.throwIfAborted()
    return api('user', 'GET', `/maps/search?${new URLSearchParams({ q, ...near })}`, undefined, { signal })
  }
}

// The point stays exactly where the person put it; only its name is looked up
export async function nameOf({ lat, lng }) {
  try {
    const [feature] = await photon('/reverse', { lat: lat.toFixed(4), lon: lng.toFixed(4) })
    const { address } = toPlace(feature)
    if (address) return { address, lat, lng }
  } catch { /* the server tries next */ }
  return api('user', 'GET', `/maps/reverse?lat=${lat}&lng=${lng}`)
}
