import { useEffect, useState } from 'react'
import { t } from '../utils/i18n'

const MESSAGES = {
  1: t('Location is blocked for this site. Allow it in the browser, or tap the map.'),
  2: t('Your location is not available right now. Tap the map instead.'),
  3: t('Finding your location is taking too long. Tap the map instead.'),
}

// Follows the device's GPS position: { position: { lat, lng } | null, error }
export default function usePosition() {
  const [state, setState] = useState(() => ({
    position: null,
    error: navigator.geolocation ? '' : MESSAGES[2],
  }))

  useEffect(() => {
    if (!navigator.geolocation) return
    const id = navigator.geolocation.watchPosition(
      ({ coords }) => {
        setState({ position: { lat: coords.latitude, lng: coords.longitude }, error: '' })
        // About a kilometre exact, and only on this device: the next map opens in your town
        localStorage.setItem('area', JSON.stringify([Number(coords.latitude.toFixed(2)), Number(coords.longitude.toFixed(2))]))
      },
      // Keep the last known position when a later reading fails
      ({ code }) => setState(old => ({ ...old, error: old.position ? '' : MESSAGES[code] })),
      { enableHighAccuracy: true, maximumAge: 10000, timeout: 20000 }
    )
    return () => navigator.geolocation.clearWatch(id)
  }, [])

  return state
}
