import { useState } from 'react'
import { Link } from 'react-router-dom'
import CaptainGuide from '../components/CaptainGuide'
import Lit from '../components/Lit'
import Showroom, { VehicleTabs } from '../components/Showroom'
import SiteHeader from '../components/SiteHeader'
import { getToken } from '../utils/api'
import { rupees } from '../utils/format'
import { fareFor } from '../utils/rates'
import { t } from '../utils/i18n'

const QUESTIONS = [
  [t('What does VeloxRide take from my fare?'), t('Nothing. The rider pays you directly, in cash or to your own UPI ID.')],
  [t('Do I have to accept every request?'), t('No. Decline it and other captains can still take it. You can also go offline at any time.')],
  [t('Must the page stay open?'), t('Yes, while you wait for rides. Turn on notifications and your phone also tells you about a request when the app is in the background.')],
  [t('My GPS is not working. What now?'), t('Tap the map where you are standing. That spot is used until you switch back to GPS.')],
  [t('Which papers do you check?'), t('None. VeloxRide is a student project, not a licensed taxi service, so please do not carry paying strangers with it.')],
]

const Earnings = ({ type }) => {
  const [rides, setRides] = useState(8)
  const [km, setKm] = useState(5)
  const slider = (id, label, value, max, set) => (
    <div>
      <label htmlFor={id} className='flex items-baseline justify-between gap-4 font-bold'>{label}<span className='font-display text-3xl font-normal'>{value}</span></label>
      <input id={id} type='range' min={1} max={max} value={value} onChange={e => set(Number(e.target.value))} className='range mt-1' style={{ '--fill': `${(value - 1) / (max - 1) * 100}%` }} />
    </div>
  )
  return (
    <div className='card grid items-center gap-8 p-5 md:grid-cols-2 md:gap-14 md:p-12'>
      <div className='space-y-6'>
        {slider('rides', t('Rides in a day'), rides, 25, setRides)}
        {slider('length', t('Kilometres per ride'), km, 20, setKm)}
      </div>
      <div>
        <p className='text-lg text-muted'>{t('Fares for that day')}</p>
        <p className='font-display text-[5.5rem] leading-none md:text-[8rem]' aria-live='polite'>{rupees(rides * fareFor(type, km))}</p>
        <p className='mt-3 max-w-sm text-muted'>{t('Before fuel. This is our price list times your numbers, not a promise of how many riders will call.')}</p>
      </div>
    </div>
  )
}

const Drive = () => {
  const [type, setType] = useState('auto')
  const signedIn = Boolean(getToken('captain'))
  const start = <Link to={signedIn ? '/captain-home' : '/captain-signup'} className='btn btn-primary w-auto px-8'>{signedIn ? t('Open my captain page') : t('Become a captain')}</Link>

  return (
    <div className='[background:var(--wash)]'>
      <SiteHeader />
      <section className='mx-auto max-w-[1320px] px-4 md:px-10'>
        <div className='grid items-end gap-x-16 gap-y-5 px-1 pt-6 md:grid-cols-[1.4fr_1fr] md:pt-10'>
          <Lit as='h1' className='text-[3.6rem] leading-[0.95] md:text-[6.6rem]'>{t('Apni gaadi. Apni marzi.')}</Lit>
          <div className='md:pb-4'>
            <p className='max-w-md text-xl'>{t('Drive when you want, keep the whole fare. Here is how it goes, from your first tap to money in your hand.')}</p>
            <div className='mt-5 flex flex-wrap gap-3'>
              {start}
              {!signedIn && <Link to='/captain-login' className='btn btn-quiet w-auto px-8'>{t('Log in')}</Link>}
            </div>
          </div>
        </div>
        <div className='relative mt-9 md:mt-12'>
          <Showroom type={type} className='h-[330px] rounded-[32px] md:h-[560px] md:rounded-[44px]' />
          <div className='card relative z-10 mx-auto -mt-5 w-[min(100%,440px)] p-2 md:absolute md:left-8 md:top-8 md:mt-0 md:w-[380px]'><VehicleTabs type={type} onChange={setType} /></div>
        </div>
      </section>

      <section className='mx-auto max-w-[1320px] px-5 pt-24 md:px-12 md:pt-32'>
        <Lit className='max-w-3xl text-6xl leading-[0.95] md:mb-0 md:text-[6.5rem]'>{t('Six steps. No office.')}</Lit>
        <div className='mt-12 md:mt-0'><CaptainGuide type={type} /></div>
      </section>

      <section className='mx-auto max-w-[1320px] px-4 pt-24 md:px-10 md:pt-20'>
        <Lit className='mb-8 px-1 text-6xl leading-[0.95] md:mb-12 md:text-[6.5rem]'>{t('Do the maths.')}</Lit>
        <Earnings type={type} />
      </section>

      <section className='mx-auto grid max-w-[1320px] gap-8 px-5 py-24 md:grid-cols-[1fr_1.4fr] md:px-12 md:py-32'>
        <Lit className='text-6xl leading-[0.95] md:text-7xl'>{t('Good to know')}</Lit>
        <div className='divide-y divide-line border-y border-line'>
          {QUESTIONS.map(([question, answer]) => (
            <details key={question} className='group py-4'>
              <summary className='flex cursor-pointer list-none items-center justify-between gap-4 text-xl font-bold hover:text-accent'>
                {question}<i className='ri-add-line shrink-0 text-2xl transition-transform group-open:rotate-45' aria-hidden='true' />
              </summary>
              <p className='max-w-xl pt-2 text-lg text-muted'>{answer}</p>
            </details>
          ))}
        </div>
        <div className='md:col-start-2'>{start}</div>
      </section>
    </div>
  )
}

export default Drive
