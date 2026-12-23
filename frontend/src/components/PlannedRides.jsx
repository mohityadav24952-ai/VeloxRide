import { useState } from 'react'
import { api } from '../utils/api'
import { VEHICLES, formatDate, rupees, splitAddress } from '../utils/format'
import Notice from './Notice'
import { t } from '../utils/i18n'

const PlannedRides = ({ rides, onChange }) => {
  const [error, setError] = useState('')
  if (!rides.length) return null

  const cancel = async ride => {
    setError('')
    try {
      await api('user', 'POST', `/rides/${ride.id}/cancel`)
    } catch (err) {
      setError(err.message)
    }
    onChange()
  }

  return (
    <section className='border-t border-line pt-4'>
      <h2 className='text-2xl leading-tight'>{t('Planned rides')}</h2>
      <Notice>{error}</Notice>
      <ul className='divide-y divide-line'>
        {rides.map(ride => (
          <li key={ride.id} className='flex items-center justify-between gap-3 py-3'>
            <div className='min-w-0'>
              <p className='font-bold'>{formatDate(ride.scheduledFor)}</p>
              <p className='truncate text-sm text-muted'>
                {t('{from} to {to}', { from: splitAddress(ride.pickup.address)[0], to: splitAddress(ride.destination.address)[0] })}
              </p>
              <p className='text-sm text-muted'>{VEHICLES[ride.vehicleType].label}, {rupees(ride.fare)}{ride.shared && `, ${t('Shared').toLowerCase()}`}</p>
            </div>
            <button type='button' className='shrink-0 rounded-lg px-3 pb-1.5 pt-2 font-bold text-danger hover:bg-danger-soft' onClick={() => cancel(ride)}>{t('Cancel')}</button>
          </li>
        ))}
      </ul>
    </section>
  )
}

export default PlannedRides
