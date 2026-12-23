import { useEffect, useRef } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { t } from '../utils/i18n'
import { CARDS } from '../utils/pictures'
import { useTheme } from '../utils/theme'

// Shown until we know where you are: the area of your last visit, or Dehradun
const startArea = () => {
  try {
    const area = JSON.parse(localStorage.getItem('area'))
    if (area?.length === 2 && area.every(Number.isFinite)) return area
  } catch { /* not readable: use the default */ }
  return [30.3165, 78.0322]
}
const TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'
const CREDIT = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'

// Only fixed strings go into these templates, never user input.
const pin = (html, size, anchor = [size / 2, size / 2], className = '') =>
  L.divIcon({ html, className: `map-pin ${className}`, iconSize: [size, size], iconAnchor: anchor })

const ICONS = {
  me: () => pin('<svg width="22" height="22"><circle cx="11" cy="11" r="8" fill="#4c8dff" stroke="#fff" stroke-width="3"/></svg>', 22),
  pickup: () => pin('<svg width="26" height="26"><circle cx="13" cy="13" r="8" fill="#07111f" stroke="#fff" stroke-width="5"/></svg>', 26),
  destination: () => pin('<svg width="34" height="42" viewBox="0 0 34 42"><path d="M17 41C8 29 3 23 3 16a14 14 0 0128 0c0 7-5 13-14 25z" fill="rgb(var(--accent))" stroke="rgb(var(--page))" stroke-width="2"/><circle cx="17" cy="16" r="5" fill="rgb(var(--page))"/></svg>', 42, [21, 41]),
  // The real vehicle, in a small round window
  captain: type => pin(`<span class="captain-window"><img src="${CARDS[type] || CARDS.car}" alt=""></span>`, 64, undefined, 'captain-pin'),
}

// On wide screens a 420px panel floats over the left side (see MapShell), so
// everything is framed in the part of the map that stays visible.
const frame = (map, points, maxZoom) => {
  const left = map.getSize().x >= 768 ? 490 : 48
  map.fitBounds(points, { paddingTopLeft: [left, 48], paddingBottomRight: [48, 48], maxZoom, animate: false })
}

const TITLES = { me: t('You'), pickup: t('Pickup'), destination: t('Destination'), captain: t('Captain') }

const MapView = ({ me, pickup, destination, captain, vehicleType, route, demand, onPick }) => {
  const box = useRef(null)
  const map = useRef(null)
  const markers = useRef({})
  const line = useRef(null)
  const pick = useRef(onPick)
  const touched = useRef(false) // somebody is looking around the map

  useEffect(() => {
    pick.current = onPick
  })

  useEffect(() => {
    const area = startArea()
    const instance = L.map(box.current, { zoomControl: false, preferCanvas: true }).setView(area, 13)
    L.control.zoom({ position: 'topright' }).addTo(instance)
    L.tileLayer(TILES, { maxZoom: 19, attribution: CREDIT }).addTo(instance)
    instance.on('click', ({ latlng }) => pick.current?.({ lat: latlng.lat, lng: latlng.wrap().lng }))
    frame(instance, [area], 13)
    map.current = instance
    const touch = () => { touched.current = true }
    const element = box.current
    element.addEventListener('pointerdown', touch)
    element.addEventListener('wheel', touch, { passive: true })

    // The map area changes size when the panel grows
    const observer = new ResizeObserver(() => instance.invalidateSize())
    observer.observe(box.current)
    return () => {
      observer.disconnect()
      element.removeEventListener('pointerdown', touch)
      element.removeEventListener('wheel', touch)
      instance.remove()
      markers.current = {}
      line.current = null
    }
  }, [])

  // Add, move or remove each marker
  useEffect(() => {
    const wanted = { me, pickup, destination, captain }
    for (const [name, position] of Object.entries(wanted)) {
      const existing = markers.current[name]
      if (!position) {
        existing?.remove()
        delete markers.current[name]
      } else if (existing) {
        existing.setLatLng(position)
      } else {
        markers.current[name] = L.marker(position, {
          icon: ICONS[name](vehicleType), title: TITLES[name], alt: TITLES[name], keyboard: false,
          interactive: false, zIndexOffset: name === 'captain' ? 1000 : 0,
        }).addTo(map.current)
      }
    }
  }, [me, pickup, destination, captain, vehicleType])

  const theme = useTheme()
  useEffect(() => {
    const color = theme === 'day' ? '#a6244e' : '#ffb09a' // --accent; the canvas cannot read CSS variables
    line.current?.remove()
    line.current = route?.length > 1
      ? L.layerGroup([
        L.polyline(route, { color, weight: 16, opacity: 0.18 }),
        L.polyline(route, { color: theme === 'day' ? '#fff' : '#12162f', weight: 9 }),
        L.polyline(route, { color, weight: 5 }),
      ]).addTo(map.current)
      : null
  }, [route, theme])

  // Busy areas glow: three rings each, brighter where more rides were booked
  useEffect(() => {
    if (!demand?.length) return
    const most = Math.max(...demand.map(area => area.rides))
    const glow = L.layerGroup(demand.flatMap(area => [620, 420, 220].map(radius => L.circle(area, {
      radius, stroke: false, interactive: false, fillColor: '#ff5f7e', fillOpacity: 0.08 + 0.22 * Math.sqrt(area.rides / most),
    })))).addTo(map.current)
    return () => glow.remove()
  }, [demand])

  // Move the view only when the trip changes, not on every GPS update,
  // so it never fights with someone who is looking around the map.
  const showAll = () => {
    touched.current = false
    const points = [pickup, destination, captain].filter(Boolean).map(p => [p.lat, p.lng]).concat(route || [])
    if (!points.length && me) points.push([me.lat, me.lng])
    if (points.length) frame(map.current, points, points.length === 1 ? 15 : 16)
  }
  const viewKey = JSON.stringify([pickup?.lat, pickup?.lng, destination?.lat, destination?.lng, route?.length, Boolean(captain), !pickup && Boolean(me)])
  useEffect(() => {
    showAll()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewKey])

  // A captain who drives out of the picture comes back into it
  useEffect(() => {
    if (captain && !touched.current && !map.current.getBounds().pad(-0.05).contains(captain)) showAll()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [captain])

  // The inner className must never change: Leaflet adds its own classes there,
  // and React would remove them when it writes a new value.
  return (
    <div className={`relative h-full w-full ${onPick ? 'map-pickable' : ''}`}>
      <div ref={box} className='h-full w-full' role='application' aria-label={t('Map')} />
      {(me || pickup || destination || captain) && (
        <button type='button' onClick={showAll} title={t(pickup ? 'Show the whole trip' : 'Show my location')} aria-label={t(pickup ? 'Show the whole trip' : 'Show my location')}
          className='absolute right-2.5 top-[84px] z-10 grid h-11 w-11 place-items-center rounded-xl border border-line bg-panel text-xl text-fg shadow-lg hover:bg-mist'>
          <i className={pickup ? 'ri-route-line' : 'ri-focus-3-line'} aria-hidden='true' />
        </button>
      )}
    </div>
  )
}

export default MapView
