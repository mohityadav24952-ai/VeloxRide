import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { PageShell } from '../components/Shell'
import { useSession } from '../components/session'
import Notice from '../components/Notice'
import { Stops } from '../components/Trip'
import { VehicleTile } from '../components/VehicleArt'
import { api } from '../utils/api'
import { VEHICLES, formatDate, fullName, rupees } from '../utils/format'
import { lang, t } from '../utils/i18n'

const PAID_BY = { cash: '{amount} paid in cash', upi: '{amount} paid by UPI', online: '{amount} paid online' }

const outcome = (ride, role) => {
  if (ride.status === 'completed') return t(PAID_BY[ride.paymentMethod], { amount: rupees(ride.fare) })
  if (ride.cancelledBy === 'system') return t(ride.captain ? 'Closed by the system' : 'No captain was free')
  return t(ride.cancelledBy === role ? 'You cancelled' : role === 'captain' ? 'Cancelled by the rider' : 'Cancelled by the captain')
}

const monthFormat = new Intl.DateTimeFormat(lang === 'hi' ? 'hi-IN' : 'en-IN', { month: 'long', year: 'numeric' })
const byMonth = rides => {
  const months = new Map()
  for (const ride of rides || []) {
    const name = monthFormat.format(new Date(ride.createdAt))
    months.set(name, [...(months.get(name) || []), ride])
  }
  return [...months]
}

const History = () => {
  const { role } = useSession()
  const [rides, setRides] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    api(role, 'GET', role === 'captain' ? '/rides/captain/history' : '/rides/history')
      .then(setRides).catch(err => setError(err.message))
  }, [role])

  // Loaded on demand: most visits need no receipt
  const saveReceipt = async ride => {
    setError('')
    try {
      await (await import('../utils/receipt')).downloadReceipt(ride)
    } catch {
      setError(t('Could not create the receipt. Check your connection and try again.'))
    }
  }

  return (
    <PageShell title={t('Your rides')}>
      <Notice>{error}</Notice>
      {!rides && !error && <p className='text-muted'>{t('Loading your rides')}</p>}
      {rides?.length === 0 && (
        <p className='text-lg'>
          {t(role === 'captain' ? 'Finished rides appear here.' : 'You have not taken a ride yet.')}{' '}
          <Link className='link' to={role === 'captain' ? '/captain-home' : '/home'}>{t(role === 'captain' ? 'Go online' : 'Book your first one')}</Link>
        </p>
      )}
      {byMonth(rides).map(([month, list]) => <section key={month} className='mb-10'>
      <h2 className='mb-3 text-2xl text-muted'>{month}</h2>
      <ul className='space-y-4'>
        {list.map(ride => {
          const other = role === 'captain' ? ride.user : ride.captain
          return (
            <li key={ride.id} className='card p-4 md:p-5'>
              <div className='mb-4 flex items-center gap-4'>
                <VehicleTile type={ride.vehicleType} className={`h-20 w-28 ${ride.status === 'cancelled' ? 'opacity-50 grayscale' : ''}`} />
                <div className='min-w-0 flex-1'>
                  <p className={`text-lg font-extrabold leading-tight ${ride.status === 'cancelled' ? 'text-muted' : ''}`}>{outcome(ride, role)}</p>
                  <time className='text-sm text-muted' dateTime={ride.createdAt}>{formatDate(ride.createdAt)}</time>
                </div>
              </div>
              <Stops pickup={ride.pickup} destination={ride.destination} />
              <p className='mt-3 text-sm text-muted'>
                {VEHICLES[ride.vehicleType].label}{other && `, ${fullName(other)}`}{ride.shared && `, ${t('Shared').toLowerCase()}`}
                {ride.rating && `, ${t('rated {rating} of 5', { rating: ride.rating })}`}
              </p>
              {ride.status === 'completed' && (
                <button type='button' className='btn btn-quiet mt-4 !py-2.5 text-base' onClick={() => saveReceipt(ride)}><i className='ri-file-download-line' aria-hidden='true' /> {t('Download receipt (PDF)')}</button>
              )}
            </li>
          )
        })}
      </ul>
      </section>)}
    </PageShell>
  )
}

export default History
