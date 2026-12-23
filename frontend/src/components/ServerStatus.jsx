import { useEffect, useRef, useState } from 'react'
import RoadScene from './RoadScene'
import { useServer } from '../utils/server'
import { t } from '../utils/i18n'

const LINES = [
  t('Our server naps when the roads are quiet. Waking it up.'),
  t('Warming up the engine. The first ride of the day is always slow.'),
  t('Checking the tyres. This can take up to a minute.'),
  t('Your captain is finishing his chai. Almost there.'),
  t('Clearing cows off the road. Thank you for waiting.'),
]
const LINE_MS = 6000
const LONG_MS = 100000

// One line after another, for as long as it takes
const WaitingLine = ({ since }) => {
  const [waited, setWaited] = useState(() => Date.now() - since)
  useEffect(() => {
    const timer = setInterval(() => setWaited(Date.now() - since), 1000)
    return () => clearInterval(timer)
  }, [since])
  const line = waited > LONG_MS ? t('This is taking longer than usual. Leave the page open or try again later.') : LINES[Math.floor(waited / LINE_MS) % LINES.length]
  return (
    <>
      <p key={line} className='guide-screen min-h-[3em] text-balance font-bold leading-normal'>{line}</p>
      <p className='mt-1 text-sm tabular-nums text-muted' aria-hidden='true'>{t('{seconds} seconds', { seconds: Math.floor(waited / 1000) })}</p>
    </>
  )
}

// The whole page, when there is nothing to show without the server
export const WakingScreen = ({ since }) => (
  <div className='grid min-h-dvh place-items-center p-5 [background:var(--wash)]'>
    <div className='card w-full max-w-sm p-4 pb-5 text-center' role='status'>
      <RoadScene type='car' />
      <h1 className='mb-2 mt-5 text-4xl leading-none'>{t('Starting the engine')}</h1>
      <WaitingLine since={since} />
    </div>
  </div>
)

// A small card in the corner, on pages that work without the server. Says goodbye when it is up.
export const WakingCard = () => {
  const { status, since } = useServer()
  const [ready, setReady] = useState(false)
  const [closed, setClosed] = useState(false)
  const before = useRef(status)
  useEffect(() => {
    const woke = before.current === 'waking' && status === 'online'
    before.current = status
    if (!woke) return
    setReady(true)
    const timer = setTimeout(() => setReady(false), 3500)
    return () => clearTimeout(timer)
  }, [status])

  if (closed || (status !== 'waking' && status !== 'offline' && !ready)) return null
  return (
    <div role='status' className='card guide-screen fixed inset-x-3 bottom-3 z-50 flex items-start gap-3 !bg-panel p-4 sm:left-auto sm:right-5 sm:bottom-5 sm:w-[360px]' style={{ background: 'rgb(var(--panel))' }}>
      <span className='grid h-10 w-10 shrink-0 place-items-center rounded-full bg-tint text-xl text-accent' aria-hidden='true'>
        <i className={ready ? 'ri-check-line' : status === 'offline' ? 'ri-wifi-off-line' : 'ri-steering-2-fill animate-spin [animation-duration:2.5s]'} />
      </span>
      <div className='flex-1'>
        {ready ? <p className='pt-2 font-bold'>{t('Engine is running. You can book now.')}</p>
          : status === 'offline' ? <p className='pt-2 font-bold'>{t('You are offline. Check your internet connection.')}</p>
            : <WaitingLine since={since} />}
      </div>
      <button type='button' aria-label={t('Close')} onClick={() => setClosed(true)} className='-mr-1 -mt-1 px-1.5 text-xl text-muted hover:text-fg'><i className='ri-close-line' aria-hidden='true' /></button>
    </div>
  )
}

const LOOKS = {
  checking: ['ri-signal-wifi-1-line', 'bg-muted', t('Checking the connection')],
  online: ['ri-wifi-line', 'bg-[var(--ok)]', t('Connected. The app is running.')],
  waking: ['ri-loader-4-line animate-spin', 'bg-[#f5a524]', t('The server is starting. This can take a minute.')],
  offline: ['ri-wifi-off-line', 'bg-danger', t('You are offline. Check your internet connection.')],
}

// For the top bar: is the app running right now? Tap it to read what the sign means.
const ServerStatus = ({ className = '' }) => {
  const { status } = useServer()
  const [open, setOpen] = useState(false)
  const [icon, dot, text] = LOOKS[status]
  return (
    <span className={`relative inline-flex ${className}`} onBlur={() => setOpen(false)}>
      <button type='button' title={text} aria-label={text} onClick={() => setOpen(old => !old)}
        className='relative grid h-10 w-8 place-items-center rounded-full text-xl text-muted transition-colors hover:text-fg'>
        <i className={icon} aria-hidden='true' />
        <span className={`absolute bottom-1.5 right-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-[rgb(var(--panel))] ${dot}`} aria-hidden='true' />
      </button>
      {open && <span role='status' className='fixed inset-x-4 top-16 z-50 whitespace-normal sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-1 sm:w-52 rounded-xl border border-line bg-panel px-3.5 pb-2 pt-2.5 text-left text-sm font-bold text-fg shadow-xl'>{text}</span>}
    </span>
  )
}

export default ServerStatus
