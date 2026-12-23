import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import CityMap from '../components/CityMap'
import FareMeter from '../components/FareMeter'
import Landscape from '../components/Landscape'
import Lit from '../components/Lit'
import HillScene from '../components/HillScene'
import Plate from '../components/Plate'
import Slogans from '../components/Slogans'
import SloganBand from '../components/SloganBand'
import Showroom, { VehicleTabs } from '../components/Showroom'
import SiteHeader from '../components/SiteHeader'
import { getToken } from '../utils/api'
import { rupees } from '../utils/format'
import { RATES, fareFor, minutesFor } from '../utils/rates'
import { t } from '../utils/i18n'

// Real drives, measured with OSRM. The lines are in data/dehradun.json.
const ROUTES = [
  { id: 'isbt', from: t('Clock Tower'), to: t('ISBT'), km: 8.8, minutes: 9 },
  { id: 'fri', from: t('Railway Station'), to: t('Forest Research Institute'), km: 7, minutes: 12.5 },
  { id: 'rajpur', from: t('Clock Tower'), to: t('Rajpur'), km: 8.9, minutes: 10.7 },
]

const Hero = ({ signedIn }) => {
  const [route, setRoute] = useState(ROUTES[0])
  // The headline warms up under the pointer, like letters in a headlamp
  const shine = e => {
    const heading = e.currentTarget.querySelector('h1')
    const box = heading.getBoundingClientRect()
    heading.style.setProperty('--mx', `${e.clientX - box.left}px`)
    heading.style.setProperty('--my', `${e.clientY - box.top}px`)
  }
  return (
    <div onPointerMove={shine} className='relative flex min-h-[1160px] flex-col overflow-hidden bg-page md:min-h-[max(100dvh,740px)]'>
      <Landscape className='hero-landscape' />
      <CityMap route={route.id} from={route.from} to={route.to} className='absolute inset-0' />
      <div className='pointer-events-none absolute inset-0 hero-shade' />

      <SiteHeader />

      <div className='relative flex flex-1 flex-col px-5 pb-8 pt-3 md:px-12 md:pb-12'>
        <Slogans />
        <p className='mt-6 max-w-md text-xl leading-snug md:mt-auto md:pt-10'>
          {t('Autos, bikes and cars for the whole valley. The price is settled before the wheels turn.')}
        </p>
        <div className='mt-7 flex max-w-md flex-wrap gap-3'>
          <Link to={signedIn ? '/home' : '/signup'} className='btn btn-primary w-auto flex-1 px-8'>{t('Book a ride')}</Link>
          {!signedIn && <Link to='/login' className='btn btn-quiet w-auto flex-1 sm:hidden'>{t('Log in')}</Link>}
        </div>

        <fieldset className='pt-8'>
          <legend className='sr-only'>{t('See the fare for a sample trip')}</legend>
          <div className='card overflow-hidden p-1.5 backdrop-blur-md md:max-w-md'>
            {ROUTES.map(option => (
              <label key={option.id} className='relative flex cursor-pointer items-center gap-3 rounded-[18px] px-4 py-2.5 transition-colors hover:bg-mist/60 has-[:checked]:bg-tint has-[:checked]:text-accent has-[:focus-visible]:outline has-[:focus-visible]:outline-[3px] has-[:focus-visible]:-outline-offset-4'>
                <input type='radio' name='sample' className='sr-only' checked={route.id === option.id} onChange={() => setRoute(option)} />
                <span className='flex-1 leading-tight'>
                  <span className='block font-bold'>{t('{from} to {to}', option)}</span>
                  <span className='text-sm text-muted'>{t('{km} km by car', option)}</span>
                </span>
                <span className='font-display text-[1.75rem] leading-none'>{rupees(fareFor('car', option.km, option.minutes))}</span>
              </label>
            ))}
          </div>
        </fieldset>
      </div>
    </div>
  )
}

const Fares = () => {
  const [km, setKm] = useState(6)
  const [type, setType] = useState('auto')
  const minutes = minutesFor(km)

  return (
    <section className='[background:var(--wash)]'>
      <div className='mx-auto max-w-[1320px] px-4 pb-20 pt-24 md:px-10 md:pb-28 md:pt-36'>
        <div className='grid items-end gap-x-16 gap-y-4 px-1 md:grid-cols-[1.3fr_1fr]'>
          <Lit className='text-6xl leading-[0.95] md:text-[6.5rem]'>{t('The meter plays fair.')}</Lit>
          <p className='max-w-md text-lg text-muted md:pb-3'>{t('A start fee, your distance, your time. That is the whole bill, at midnight, in the rain, even on Diwali.')}</p>
        </div>

        <div className='relative mt-10 md:mt-14'>
          {/* It turns a little as you slide, and all the way round when you drag it */}
          <Showroom type={type} face={(km - 6) / 2} className='h-[340px] rounded-[32px] md:h-[640px] md:rounded-[44px] md:pr-[400px]' />
          <div className='card relative z-10 -mt-5 space-y-5 p-4 md:absolute md:bottom-8 md:right-8 md:mt-0 md:w-[380px] md:p-6'>
            <VehicleTabs type={type} onChange={setType} />
            <FareMeter fare={fareFor(type, km, minutes)} km={km} minutes={minutes} />
            <div>
              <label htmlFor='km' className='block font-bold'>{t('Slide to your distance')}</label>
              <input id='km' type='range' min={1} max={30} value={km} aria-valuetext={`${km} ${t('km')}`} onChange={e => setKm(Number(e.target.value))}
                className='range mt-2' style={{ '--fill': `${(km - 1) / 29 * 100}%` }} />
              <p className='mt-1 text-sm text-muted'>{t('₹{base} to start, ₹{perKm} per km, ₹{perMin} per minute', RATES[type])}</p>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

const STEPS = [
  [t('Match the plate'), t('Your captain’s number plate is on your screen before they arrive.')],
  [t('Read out the code'), t('The trip cannot start until your captain types a code only you can see.')],
  [t('Share the trip'), t('Your family opens a link and watches you get home. No app, no login.')],
]

const Safety = () => {
  const stage = useRef(null)
  // The cards lean towards the pointer
  const lean = e => {
    const box = stage.current.getBoundingClientRect()
    stage.current.style.setProperty('--ry', `${((e.clientX - box.left) / box.width - 0.5) * 16}deg`)
    stage.current.style.setProperty('--rx', `${(0.5 - (e.clientY - box.top) / box.height) * 12}deg`)
  }
  const rest = () => ['--rx', '--ry'].forEach(name => stage.current.style.setProperty(name, '0deg'))

  return (
    <section data-theme='night' className='dusk overflow-hidden text-fg'>
      <div className='mx-auto grid max-w-6xl items-center gap-14 px-5 py-20 md:grid-cols-[1fr_1.1fr] md:gap-10 md:px-12 md:py-28'>
        <div>
          <Lit className='text-6xl leading-[0.95] md:text-[6rem]'>{t('Now Maa can relax.')}</Lit>
          <ol className='mt-9 space-y-6'>
            {STEPS.map(([title, text], i) => (
              <li key={title} className='flex gap-4'>
                <span className='grid h-10 w-10 shrink-0 place-items-center rounded-full border border-accent/60 font-display text-xl leading-none text-accent' aria-hidden='true'>{i + 1}</span>
                <div><h3 className='text-xl font-extrabold'>{title}</h3><p className='max-w-sm text-lg leading-snug text-muted'>{text}</p></div>
              </li>
            ))}
          </ol>
        </div>

        <div ref={stage} onPointerMove={lean} onPointerLeave={rest} aria-hidden='true' className='stage relative mx-auto h-[400px] w-full max-w-[480px] md:h-[460px]'>
          <div className='stage-inner h-full'>
            <div className='stage-card left-0 top-2 -rotate-6 [--z:0px]'>
              <Plate size='xl' className='shadow-[0_24px_50px_rgb(5_5_30/0.5)]'>UK07 TA 4521</Plate>
            </div>
            <div className='stage-card left-[14%] top-[27%] rotate-2 rounded-3xl border border-white/10 bg-page p-6 shadow-[0_34px_60px_rgb(5_5_30/0.6)] [--z:60px] md:p-7'>
              <p className='font-display text-6xl leading-none tracking-[0.05em] text-accent md:text-7xl'>596938</p>
              <p className='mt-2 text-muted'>{t('Read this code to your captain')}</p>
            </div>
            <div className='stage-card bottom-0 right-0 w-[250px] -rotate-3 overflow-hidden rounded-3xl bg-white text-ink shadow-[0_34px_60px_rgb(5_5_30/0.55)] [--z:120px]'>
              <svg viewBox='0 0 250 105' className='block w-full bg-[#e4eaf3]'>
                <path d='M-5 80C50 70 60 20 120 30S190 90 255 40M30-5L70 110M170-5L150 110M-5 30L255 85' fill='none' stroke='#fff' strokeWidth='7' />
                <path d='M20 74C58 62 66 22 120 30S180 78 214 66' fill='none' stroke='#0f7a4d' strokeWidth='5' strokeLinecap='round' />
                <circle cx='20' cy='74' r='6' fill='#fff' stroke='#07111f' strokeWidth='4' />
                <circle cx='150' cy='46' r='11' fill='#e2466f' stroke='#fff' strokeWidth='3' />
              </svg>
              <div className='px-5 pb-3 pt-4'><p className='text-xl font-extrabold'>{t('Asha is on the way')}</p><p className='pb-1'>{t('Updating live')}</p></div>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

const Start = () => {
  const signedIn = Boolean(getToken('user'))
  const captainPath = getToken('captain') ? '/captain-home' : '/captain-signup'
  return (
    <>
      <Hero signedIn={signedIn} />
      <SloganBand />
      <Fares />
      <Safety />

      <footer className='relative flex min-h-[640px] flex-col [background:var(--sky-top)]'>
        <div className='relative z-10 mx-auto w-full max-w-6xl px-5 pt-20 md:px-12 md:pt-28'>
          <Lit className='max-w-5xl text-6xl leading-[0.95] md:text-[6.5rem]'>{t('Your wheels. Your whole fare.')}</Lit>
          <p className='mt-5 max-w-md text-lg font-medium'>{t('Go online when you like. Riders pay you straight, in cash or by UPI, with no commission.')}</p>
          <div className='mt-7 flex flex-wrap gap-3'>
            <Link to={captainPath} className='btn btn-primary w-auto px-7'>{t('Start driving')}</Link>
            <Link to='/drive' className='btn btn-quiet w-auto px-7'>{t('See how it works')}</Link>
          </div>
        </div>
        <HillScene className='-mt-24 min-h-[380px] flex-1 md:-mt-64 md:min-h-[580px]' type='car' autoClass='w-[min(92vw,680px)] !mr-[4%] md:!mr-[5%]' />
        <p className='bg-[var(--tar-foot)] px-5 pb-6 text-sm text-[var(--tar-text)] md:px-12'>
          {t('VeloxRide is a student project, not a commercial taxi service. Street data ©')} <a className='underline' href='https://www.openstreetmap.org/copyright'>{t('OpenStreetMap contributors')}</a>.
        </p>
      </footer>
    </>
  )
}

export default Start
