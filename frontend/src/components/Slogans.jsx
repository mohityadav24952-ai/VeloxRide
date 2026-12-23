import { useEffect, useRef, useState } from 'react'
import { t } from '../utils/i18n'

const SLOGANS = [
  [t('Fair fare.'), t('Fresh air.')],
  [t('The hills called.'), t('Hop in.')],
  [t('Skip the haggle.'), t('Catch the breeze.')],
  [t('Every gali.'), t('Every ghati.')],
  [t('Long road.'), t('Light heart.')],
]
const STAY_MS = 5500

const Lines = ({ slogan }) => <span className='lit-text'>{slogan.map(line => <span key={line} className='block'>{line}</span>)}</span>

// The headline. A headlamp sweeps over each slogan as it comes; it waits while you point at it.
const Slogans = () => {
  const [now, setNow] = useState(0)
  const [before, setBefore] = useState(null)
  const held = useRef(false)

  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const timer = setInterval(() => {
      if (held.current || document.hidden) return
      setNow(old => {
        setBefore(old)
        return (old + 1) % SLOGANS.length
      })
    }, STAY_MS)
    return () => clearInterval(timer)
  }, [])

  return (
    <h1 className='hero-title' onPointerEnter={() => { held.current = true }} onPointerLeave={() => { held.current = false }}>
      <span className='sr-only'>{t('VeloxRide: autos, bikes and cars in Dehradun')}</span>
      <span aria-hidden='true' className='grid'>
        {SLOGANS.map((slogan, i) => (
          // All of them take up room, so nothing below moves when they change
          <span key={i === now ? `on-${i}` : i} className={`lit lit-glow slogan ${i === now ? 'lit-on' : i === before ? 'slogan-off' : 'invisible'}`}><Lines slogan={slogan} /></span>
        ))}
      </span>
    </h1>
  )
}

export default Slogans
