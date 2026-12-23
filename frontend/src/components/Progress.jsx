import { useEffect, useState } from 'react'
import { t } from '../utils/i18n'

const STAGES = [['pending', 'ri-search-line', t('Finding')], ['accepted', 'ri-map-pin-user-fill', t('Pickup')], ['ongoing', 'ri-steering-2-fill', t('On the way')], ['completed', 'ri-flag-fill', t('Arrived')]]

// Where the trip stands, the same line on every screen of a ride
export const TripProgress = ({ status }) => {
  const now = STAGES.findIndex(([name]) => name === status)
  return (
    <ol className='relative grid grid-cols-4 text-center text-xs font-bold' aria-label={t('Trip progress')}>
      <li aria-hidden='true' className='absolute left-[12.5%] right-[12.5%] top-[15px] h-0.5 rounded bg-line'>
        <span className='block h-full origin-left rounded bg-accent transition-transform duration-700' style={{ transform: `scaleX(${now / 3})` }} />
      </li>
      {STAGES.map(([name, icon, label], i) => (
        <li key={name} aria-current={i === now ? 'step' : undefined} className={`relative transition-colors duration-500 ${i > now ? 'text-muted' : i === now ? 'text-accent' : ''}`}>
          <span className={`mx-auto mb-1 grid h-8 w-8 place-items-center rounded-full border-2 text-base transition-colors duration-500
            ${i < now ? 'border-accent bg-tint text-accent' : i === now ? 'border-accent bg-accent text-page shadow-[0_0_0_5px_rgb(var(--accent)/0.2)]' : 'border-line bg-panel'}`}>
            <i className={i < now ? 'ri-check-line' : icon} aria-hidden='true' />
          </span>
          {label}
        </li>
      ))}
    </ol>
  )
}

// Same numbers as SEARCH_SECONDS and radiusKm in Backend/services/dispatch.service.js
const SEARCH_SECONDS = 90
const radiusKm = waited => (waited < 15 ? 2 : waited < 40 ? 4 : 7)
const clock = seconds => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`

export const SearchProgress = ({ ride }) => {
  const [waited, setWaited] = useState(ride.waited || 0)
  useEffect(() => {
    const start = Date.now() - (ride.waited || 0) * 1000
    const timer = setInterval(() => setWaited(Math.min(SEARCH_SECONDS, Math.floor((Date.now() - start) / 1000))), 500)
    return () => clearInterval(timer)
  }, [ride.id, ride.waited])
  return (
    <div>
      <p className='flex items-baseline justify-between gap-3'>
        <b role='status'>{t('Asking captains within {km} km', { km: radiusKm(waited) })}</b>
        <span className='tabular-nums text-muted' role='timer'>{clock(waited)} / {clock(SEARCH_SECONDS)}</span>
      </p>
      <div className='mt-2 h-1.5 overflow-hidden rounded-full bg-mist' aria-hidden='true'>
        <div className='h-full origin-left rounded-full bg-accent transition-transform duration-500 ease-linear' style={{ transform: `scaleX(${waited / SEARCH_SECONDS})` }} />
      </div>
    </div>
  )
}
