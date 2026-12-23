import { useEffect, useRef, useState } from 'react'
import { Digits } from './FareMeter'
import Spin from './Spin'
import { VEHICLES, rupees } from '../utils/format'
import { fareFor } from '../utils/rates'
import { t } from '../utils/i18n'

const Line = ({ name, value }) => (
  <div className='rounded-xl border border-line bg-mist/40 px-3 pb-1.5 pt-2'>
    <p className='text-xs text-muted'>{name}</p><p className='font-bold leading-tight'>{value}</p>
  </div>
)
const Tap = ({ children, quiet }) => (
  <p className={`relative rounded-xl px-3 pb-2.5 pt-3 text-center font-bold ${quiet ? 'border border-line' : 'guide-tap bg-btn text-btn-ink'}`}>{children}</p>
)
const Trip = () => (
  <ul className='relative space-y-2 before:absolute before:bottom-4 before:left-[5px] before:top-3 before:w-0.5 before:bg-line'>
    <li className='relative flex items-center gap-2.5 font-bold'><span className='h-3 w-3 rounded-full border-[3px] border-accent bg-panel' />{t('Clock Tower')}</li>
    <li className='relative flex items-center gap-2.5 font-bold'><span className='h-3 w-3 rounded-sm bg-fg' />{t('ISBT')}</li>
  </ul>
)
const Title = ({ children }) => <p className='font-display text-[1.75rem] leading-none'>{children}</p>

// What the captain does, what the phone shows then, and how the vehicle stands beside it
const STEPS = [
  {
    title: t('Make your account'), face: 0,
    text: t('Your name, your vehicle, its number plate and colour. Add your UPI ID and riders can pay you with a QR code.'),
    screen: ({ type }) => <><Title>{t('Create account')}</Title><Line name={t('Vehicle')} value={VEHICLES[type].kind} /><Line name={t('Number plate')} value='UK07 TA 4521' /><Line name={t('UPI ID (optional)')} value='name@bank' /><Tap>{t('Create account')}</Tap></>,
  },
  {
    title: t('Go online'), face: 4,
    text: t('Allow your location, then press one button. Requests come only while you are online. Go offline whenever you like.'),
    screen: () => <><Title>{t('You are offline')}</Title><p className='flex items-center gap-2 text-sm text-muted'><i className='ri-map-pin-user-fill text-accent' />{t('Your location is on')}</p><Tap>{t('Go online')}</Tap><p className='text-sm text-muted'>{t('The map glows where most rides were booked in the last 30 days.')}</p></>,
  },
  {
    title: t('Say yes, or no'), face: 8,
    text: t('Your phone rings. You see where to, how far and how much before you decide. A no costs you nothing.'),
    screen: ({ fare }) => <><Title>{t('{name} needs a ride', { name: 'Asha' })}</Title><Trip /><p className='flex justify-between border-t border-line pt-2 font-bold'><span>{rupees(fare)}</span><span className='text-muted'>8.8 {t('km')}</span></p><div className='grid grid-cols-[1fr_1.6fr] gap-2'><Tap quiet>{t('Decline')}</Tap><Tap>{t('Accept')}</Tap></div></>,
  },
  {
    title: t('Pick up, match the code'), face: 32,
    text: t('Directions opens the way in Google Maps. At the pickup, the rider reads you six digits. Type them in and the trip starts.'),
    screen: () => <><Title>{t('Pick up {name}', { name: 'Asha' })}</Title><Tap quiet><i className='ri-navigation-fill' /> {t('Directions')}</Tap><p className='text-sm font-bold'>{t('6-digit code from the rider')}</p><p className='rounded-xl border border-accent bg-tint px-3 pb-1.5 pt-2.5 font-display text-4xl leading-none tracking-[0.06em]'>596938</p><Tap>{t('Start ride')}</Tap></>,
  },
  {
    title: t('Drop, and take your money'), face: 27,
    text: t('Cash in your hand, or UPI straight into your bank. Press the button once the money is with you. We take nothing.'),
    screen: ({ fare }) => <><Title>{t('Collect {amount}, then finish', { amount: rupees(fare) })}</Title><Tap>{t('Got cash, finish ride')}</Tap><Tap quiet>{t('Got UPI payment, finish ride')}</Tap><p className='text-sm text-muted'>{t('For UPI, check your own bank or UPI app first. VeloxRide cannot see that payment.')}</p></>,
  },
  {
    title: t('Watch the day add up'), face: 36,
    text: t('Every finished ride lands in today’s total. Riders rate you, and your past rides stay in your history.'),
    screen: ({ fare }) => <><Title>{t('Earned today')}</Title><p className='flex items-end gap-2 rounded-xl bg-[#07060d] px-3 py-4 text-6xl leading-none'><span className='text-2xl font-bold text-[#ff7466]'>₹</span><Digits value={fare * 6} places={4} /></p><div className='grid grid-cols-2 gap-2'><Line name={t('Rides today')} value='6' /><Line name={t('Rating')} value='4.9' /></div></>,
  },
]

const Phone = ({ step, type, className = '' }) => {
  const Screen = STEPS[step].screen
  return (
    <div className={`phone ${className}`} aria-hidden='true'>
      <div className='phone-screen'><div key={step} className='guide-screen space-y-3 px-4 pb-5 pt-11'><Screen type={type} fare={fareFor(type, 8.8, 9)} /></div></div>
    </div>
  )
}

// On a computer the phone and the vehicle stay in view and change as you read on.
// On a phone every step has its own screen below it.
const CaptainGuide = ({ type }) => {
  const [now, setNow] = useState(0)
  const list = useRef(null)

  useEffect(() => {
    const seen = new IntersectionObserver(entries => {
      for (const entry of entries) if (entry.isIntersecting) setNow(Number(entry.target.dataset.step))
    }, { rootMargin: '-48% 0px -48% 0px' })
    for (const item of list.current.children) seen.observe(item)
    return () => seen.disconnect()
  }, [])

  return (
    <div className='md:grid md:grid-cols-[1fr_1.15fr] md:gap-12'>
      <ol ref={list} className='space-y-14 md:space-y-0'>
        {STEPS.map(({ title, text }, i) => (
          <li key={title} data-step={i} className={`transition-opacity duration-500 md:flex md:min-h-[68vh] md:flex-col md:justify-center ${now === i ? '' : 'md:opacity-30'}`}>
            <h3 className='flex items-baseline gap-4 font-display text-[2.6rem] font-normal leading-none md:text-6xl'><span className='text-accent'>{i + 1}</span>{title}</h3>
            <p className='mt-4 max-w-md text-lg text-muted md:text-xl'>{text}</p>
            <Phone step={i} type={type} className='mt-6 md:hidden' />
          </li>
        ))}
      </ol>
      <div className='hidden md:block'>
        <div className='sticky top-0 flex h-screen items-center justify-center'>
          <div className='dusk absolute inset-x-0 bottom-[12%] top-[12%] overflow-hidden rounded-[44px]' aria-hidden='true' />
          <Phone step={now} type={type} className='relative z-10 -mt-24 mr-[24%]' />
          <Spin key={type} still type={type} face={STEPS[now].face} className={`absolute bottom-[13%] right-[-7%] z-20 ${{ auto: 'w-[62%]', car: 'w-[78%]', moto: 'w-[56%]' }[type]}`} />
        </div>
      </div>
    </div>
  )
}

export default CaptainGuide
