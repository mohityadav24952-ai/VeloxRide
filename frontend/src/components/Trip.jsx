import { t } from '../utils/i18n'
import { splitAddress, formatDistance, formatDuration, rupees } from '../utils/format'

const Stop = ({ kind, address }) => {
  const [title, rest] = splitAddress(address)
  return (
    <li className='relative flex gap-3'>
      <span aria-hidden='true' className={`relative z-10 mt-1.5 h-3.5 w-3.5 shrink-0 ${kind === 'Pickup' ? 'rounded-full border-4 border-accent bg-panel' : 'rounded-sm bg-fg'}`} />
      <div className='min-w-0'>
        <span className='sr-only'>{t(kind)}: </span>
        <p className='font-bold leading-tight'>{title}</p>
        {rest && <p className='text-sm text-muted'>{rest}</p>}
      </div>
    </li>
  )
}

// Pickup and destination joined by a line
export const Stops = ({ pickup, destination }) => (
  <ul className='relative space-y-3 before:absolute before:bottom-6 before:left-1.5 before:top-3 before:w-0.5 before:bg-line'>
    <Stop kind='Pickup' address={pickup.address} />
    <Stop kind='Destination' address={destination.address} />
  </ul>
)

export const TripFacts = ({ ride }) => (
  <dl className='grid grid-cols-3 rounded-2xl border border-line bg-mist/40 py-2.5 [&>div+div]:border-l [&>div]:border-line [&>div]:px-3.5'>
    {[[t('Fare'), rupees(ride.fare)], [t('Distance'), formatDistance(ride.distance)], [t('Time'), formatDuration(ride.duration)]].map(([name, value]) => (
      <div key={name}>
        <dt className='text-sm text-muted'>{name}</dt>
        <dd className='whitespace-nowrap text-xl font-extrabold'>{value}</dd>
      </div>
    ))}
  </dl>
)

// The captain collects the lower fare but earns the full one
export const DiscountNote = ({ ride }) => ride.discount > 0 && (
  <p className='text-sm text-muted'>
    {t('The rider used a promo code. VeloxRide covers {covered}, so you earn {earned}.', { covered: rupees(ride.discount), earned: rupees(ride.fare + ride.discount) })}
  </p>
)

export const Rating = ({ rating }) => (
  <span className='inline-flex items-center gap-1 text-sm text-muted'>
    <i className='ri-star-fill text-accent' aria-hidden='true' />
    {rating.count ? t(rating.count === 1 ? '{average} from 1 ride' : '{average} from {count} rides', { average: rating.average.toFixed(1), count: rating.count }) : t('New captain')}
  </span>
)
