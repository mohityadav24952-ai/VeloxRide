import { useState } from 'react'
import { rupees } from '../utils/format'

const dayFormat = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' })
const dayName = day => dayFormat.format(new Date(day))

// Round axis maximum: 1, 2 or 5 times a power of ten, and even so that the middle line is whole
const niceMax = value => {
  const power = 10 ** Math.floor(Math.log10(Math.max(value, 2)))
  return [2, 4, 6, 10, 20].map(step => step * power).find(max => max >= value)
}

// Finished rides per day for two weeks: one series, so no legend
const DailyRides = ({ days }) => {
  const [active, setActive] = useState(null)
  const max = niceMax(Math.max(...days.map(day => day.rides)))
  const shown = active === null ? null : days[active]

  return (
    <figure>
      <figcaption className='mb-1 text-xl font-extrabold'>Finished rides per day</figcaption>
      <p className='mb-4 min-h-6 text-muted' aria-live='polite'>
        {shown ? `${dayName(shown.day)}: ${shown.rides} ${shown.rides === 1 ? 'ride' : 'rides'}, ${rupees(shown.fares)} in fares` : 'Last 14 days. Point at a bar for details.'}
      </p>
      <div className='flex gap-3'>
        <div className='flex h-44 flex-col justify-between text-right text-sm leading-none text-muted' aria-hidden='true'>
          <span>{max}</span><span>{max / 2}</span><span>0</span>
        </div>
        <div className='relative flex-1'>
          <div className='absolute inset-x-0 top-1.5 h-[164px] border-b border-t border-b-muted border-t-line' aria-hidden='true'>
            <div className='mt-[81px] border-t border-line' />
          </div>
          <ul className='relative flex h-[170px] pt-1.5' onMouseLeave={() => setActive(null)}>
            {days.map((day, index) => (
              <li key={day.day} className='flex-1'>
                <button type='button' aria-label={`${dayName(day.day)}: ${day.rides} rides`} onMouseEnter={() => setActive(index)} onFocus={() => setActive(index)} onBlur={() => setActive(null)}
                  onClick={() => setActive(index)} className='flex h-full w-full items-end justify-center px-px'>
                  <span className={`block w-full max-w-6 rounded-t ${active === null || active === index ? 'bg-accent' : 'bg-accent/40'}`} style={{ height: `${day.rides / max * 100}%` }} />
                </button>
              </li>
            ))}
          </ul>
          <div className='mt-1.5 flex justify-between text-sm text-muted' aria-hidden='true'>
            <span>{dayName(days[0].day)}</span><span>{dayName(days.at(-1).day)}</span>
          </div>
        </div>
      </div>
      <details className='mt-3'>
        <summary className='cursor-pointer font-bold text-accent'>Show as table</summary>
        <table className='mt-2 w-full max-w-sm text-left tabular-nums'>
          <thead><tr className='text-sm text-muted'><th>Day</th><th className='text-right'>Rides</th><th className='text-right'>Fares</th></tr></thead>
          <tbody>
            {days.map(day => (
              <tr key={day.day} className='border-t border-line'><td className='py-1'>{dayName(day.day)}</td><td className='text-right'>{day.rides}</td><td className='text-right'>{rupees(day.fares)}</td></tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  )
}

export default DailyRides
