import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import MapView from '../components/MapView'
import Notice from '../components/Notice'
import Logo from '../components/Logo'
import Plate from '../components/Plate'
import { MapShell } from '../components/Shell'
import ThemeButton from '../components/ThemeButton'
import { Stops } from '../components/Trip'
import { api } from '../utils/api'
import { VEHICLES } from '../utils/format'
import { t } from '../utils/i18n'

const REFRESH_MS = 5000
const TITLES = {
  accepted: '{name} is waiting for the ride',
  ongoing: '{name} is on the way',
  completed: '{name} has arrived',
  cancelled: 'This trip was cancelled',
}

const Header = () => (
  <header className='flex items-center justify-between border-b border-line bg-panel px-4 py-2.5'><Link to='/' aria-label='VeloxRide'><Logo className='text-[1.35rem]' /></Link><ThemeButton /></header>
)

// The page behind a shared trip link. No account needed.
const Track = () => {
  const { token } = useParams()
  const [trip, setTrip] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let timer
    let active = true
    const load = async () => {
      let again = true
      try {
        const data = await api(null, 'GET', `/track/${encodeURIComponent(token)}`)
        if (!active) return
        // The route is the same object as before, so the map does not redraw it each time
        setTrip(old => (old?.route?.length === data.route?.length ? { ...data, route: old?.route, pickup: old?.pickup, destination: old?.destination } : data))
        setError('')
        again = ['accepted', 'ongoing'].includes(data.status)
      } catch (err) {
        if (!active) return
        setError(err.message)
        again = err.status !== 404
      }
      if (again) timer = setTimeout(load, REFRESH_MS)
    }
    load()
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [token])

  return (
    <MapShell header={<Header />} map={(
      <MapView pickup={trip?.pickup} destination={trip?.destination} route={trip?.route} captain={trip?.captain.position} vehicleType={trip?.vehicleType} />
    )}>
      <div className='space-y-4'>
        <Notice>{error}</Notice>
        {!trip && !error && <p className='text-muted'>{t('Loading the trip')}</p>}
        {trip && (
          <>
            <h1 className='text-[2.6rem] leading-none'>{t(TITLES[trip.status], { name: trip.rider })}</h1>
            <div className='flex flex-wrap items-center justify-between gap-3'>
              <div>
                <p className='text-xl font-extrabold'>{trip.captain.firstname}</p>
                <p className='text-muted'>{trip.captain.vehicle.color} {VEHICLES[trip.vehicleType].kind.toLowerCase()}</p>
              </div>
              <Plate>{trip.captain.vehicle.plate}</Plate>
            </div>
            {trip.pickup && <Stops pickup={trip.pickup} destination={trip.destination} />}
          </>
        )}
      </div>
    </MapShell>
  )
}

export default Track
