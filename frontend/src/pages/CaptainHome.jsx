import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import MapView from '../components/MapView'
import NotifyButton from '../components/NotifyButton'
import Notice from '../components/Notice'
import Plate from '../components/Plate'
import RoadScene from '../components/RoadScene'
import { MapShell } from '../components/Shell'
import Chat from '../components/Chat'
import { DiscountNote, Rating, Stops, TripFacts } from '../components/Trip'
import { useSession } from '../components/session'
import useChat from '../hooks/useChat'
import usePosition from '../hooks/usePosition'
import useSocket from '../hooks/useSocket'
import { api } from '../utils/api'
import { distanceBetween, formatDistance, fullName, rupees } from '../utils/format'
import { ringBell } from '../utils/bell'
import { t } from '../utils/i18n'

const SEND_EVERY_MS = 10000

// The tapped position survives a refresh, but only in this tab
const MANUAL_KEY = 'captain-position'
const savedPosition = () => JSON.parse(sessionStorage.getItem(MANUAL_KEY))

// Turn-by-turn directions in Google Maps. A plain link, so it needs no key.
const Directions = ({ to }) => (
  <a className='btn btn-quiet' target='_blank' rel='noreferrer'
    href={`https://www.google.com/maps/dir/?api=1&destination=${to.lat},${to.lng}`}>
    <i className='ri-navigation-fill' aria-hidden='true' />{t('Directions')}
  </a>
)

const Offer = ({ ride, position, onAccept, onDecline, busy }) => (
  <article className='space-y-4 rounded-3xl border border-accent bg-tint/60 p-4'>
    <header className='flex items-baseline justify-between gap-3'>
      <h2 className='text-2xl leading-tight'>{t('{name} needs a ride', { name: ride.user.firstname })}</h2>
      {position && <p className='shrink-0 text-muted'>{t('{distance} away', { distance: formatDistance(distanceBetween(position, ride.pickup)) })}</p>}
    </header>
    <Stops pickup={ride.pickup} destination={ride.destination} />
    <TripFacts ride={ride} />
    <DiscountNote ride={ride} />
    {ride.shared && <p className='text-sm text-muted'>{t('Shared ride: a second rider going the same way can join. You then earn half of both fares.')}</p>}
    <div className='grid grid-cols-[1fr_2fr] gap-3'>
      <button type='button' className='btn btn-quiet' onClick={onDecline}>{t('Decline')}</button>
      <button type='button' className='btn btn-primary' onClick={onAccept} disabled={busy}>{t('Accept')}</button>
    </div>
  </article>
)

const CAPTAIN_REPLIES = [t('I am on my way'), t('I have reached the pickup'), t('Stuck in traffic, 5 minutes')]

const PickUp = ({ ride, chat, onStart, onCancel, busy }) => {
  const [otp, setOtp] = useState('')
  return (
    <div className='space-y-4'>
      <h1 className='text-[2.6rem] leading-none'>{t('Pick up {name}', { name: fullName(ride.user) })}</h1>
      <Stops pickup={ride.pickup} destination={ride.destination} />
      <TripFacts ride={ride} />
      <Directions to={ride.pickup} />
      <Chat chat={chat} other={ride.user.firstname} replies={CAPTAIN_REPLIES} />
      <form className='space-y-3 border-t border-line pt-4' onSubmit={e => { e.preventDefault(); onStart(otp) }}>
        <label htmlFor='otp' className='block font-bold'>{t('6-digit code from the rider')}</label>
        <input id='otp' className='field text-3xl font-extrabold tracking-[0.12em]' inputMode='numeric' autoComplete='off' maxLength={6}
          value={otp} onChange={e => setOtp(e.target.value.replace(/\D/g, ''))} />
        <button className='btn btn-primary' disabled={otp.length !== 6 || busy}>{t('Start ride')}</button>
      </form>
      <button type='button' className='btn btn-danger' onClick={onCancel}>{t('Cancel ride')}</button>
    </div>
  )
}

const Driving = ({ ride, chat, onEnd, busy }) => (
  <div className='space-y-4'>
    <h1 className='text-[2.6rem] leading-none'>{t('Driving {name}', { name: fullName(ride.user) })}</h1>
    <Stops pickup={ride.pickup} destination={ride.destination} />
    <TripFacts ride={ride} />
    <Directions to={ride.destination} />
    <Chat chat={chat} other={ride.user.firstname} replies={CAPTAIN_REPLIES} />
    <section className='space-y-3 border-t border-line pt-4'>
      {ride.paymentStatus === 'paid' ? (
        <>
          <Notice type='info'>{t('The rider paid {amount} online. Do not collect cash.', { amount: rupees(ride.fare) })}</Notice>
          <button type='button' className='btn btn-primary' disabled={busy} onClick={() => onEnd('cash')}>{t('Finish ride')}</button>
        </>
      ) : (
        <>
          <h2 className='text-2xl leading-tight'>{t('Collect {amount}, then finish', { amount: rupees(ride.fare) })}</h2>
          <DiscountNote ride={ride} />
          <button type='button' className='btn btn-primary' disabled={busy} onClick={() => onEnd('cash')}>{t('Got cash, finish ride')}</button>
          <button type='button' className='btn btn-primary' disabled={busy} onClick={() => onEnd('upi')}>{t('Got UPI payment, finish ride')}</button>
          <p className='text-sm text-muted'>{t('For UPI, check your own bank or UPI app first. VeloxRide cannot see that payment.')}</p>
        </>
      )}
    </section>
  </div>
)

// Until the first ride is done: what to do now, with ticks for what is ready
const FirstRide = ({ located, online }) => {
  const steps = [
    [located, t('Allow your location'), t('Or tap the map where you are standing.')],
    [online, t('Press Go online'), t('Riders near you can now find you.')],
    [false, t('Wait for the bell'), t('A request shows the trip and the fare. Accept it, or let it go.')],
  ]
  const next = steps.findIndex(([done]) => !done)
  return (
    <section className='rounded-3xl border border-line bg-mist/30 p-4'>
      <h2 className='text-2xl leading-tight'>{t('Your first ride')}</h2>
      <ol className='mt-3 space-y-3'>
        {steps.map(([done, title, text], i) => (
          <li key={title} className={`flex gap-3 ${i > next ? 'opacity-60' : ''}`}>
            <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-sm font-bold ${done ? 'bg-accent text-page' : i === next ? 'border-2 border-accent text-accent' : 'border border-line text-muted'}`}>
              {done ? <i className='ri-check-line text-base' role='img' aria-label={t('Done')} /> : i + 1}
            </span>
            <span className='pt-0.5'><b className='block leading-tight'>{title}</b>{!done && <span className='text-sm text-muted'>{text}</span>}</span>
          </li>
        ))}
      </ol>
      <Link to='/drive' className='link mt-4 inline-block'>{t('See all six steps')}</Link>
    </section>
  )
}

const CaptainHome = () => {
  const { account: captain, setAccount } = useSession()
  const gps = usePosition()
  const [manual, setManualState] = useState(savedPosition) // set by tapping the map
  const setManual = position => {
    sessionStorage.setItem(MANUAL_KEY, JSON.stringify(position))
    setManualState(position)
  }
  const position = manual || gps.position
  const [rides, setRides] = useState([]) // two when the trip is shared
  const [selected, setSelected] = useState(null)
  const ride = rides.find(({ id }) => id === selected) || rides[0] || null
  const updateRide = next => setRides(old => old.map(one => (one.id === next.id ? next : one)))
  const removeRide = id => setRides(old => old.filter(one => one.id !== id))
  const [demand, setDemand] = useState([])
  const [showDemand, setShowDemand] = useState(true)
  const [offers, setOffers] = useState([])
  const [stats, setStats] = useState(null)
  const [notice, setNotice] = useState(null) // { type, text }
  const [busy, setBusy] = useState(false)
  const online = captain.status === 'active'
  const chat = useChat('captain', ride)

  const loadStats = useCallback(() => {
    api('captain', 'GET', '/captains/stats').then(setStats).catch(() => {})
  }, [])
  useEffect(loadStats, [loadStats])
  useEffect(() => {
    api('captain', 'GET', '/rides/captain/demand').then(setDemand).catch(() => {})
  }, [])

  const sync = async () => {
    try {
      const [active, open] = await Promise.all([
        api('captain', 'GET', '/rides/captain/active'),
        api('captain', 'GET', '/rides/captain/offers'),
      ])
      setRides(active)
      setOffers(open)
    } catch { /* the next reconnect tries again */ }
  }

  const removeOffer = id => setOffers(old => old.filter(offer => offer.id !== id))
  const { socketRef, connected } = useSocket('captain', {
    connect: sync,
    'new-ride': offer => {
      setOffers(old => [...old.filter(o => o.id !== offer.id), offer])
      ringBell()
    },
    message: message => {
      if (chat.receive(message)) return ringBell()
      // From the other rider of a shared trip
      const other = message.sender === 'user' && rides.find(({ id }) => id === message.rideId && id !== ride?.id)
      if (!other) return
      ringBell()
      setNotice({ type: 'info', text: `${other.user.firstname}: ${message.body}` })
    },
    'offer-withdrawn': ({ rideId }) => removeOffer(rideId),
    'ride-cancelled': ({ rideId }) => {
      const gone = rides.find(({ id }) => id === rideId)
      if (!gone) return
      removeRide(rideId)
      setNotice({ type: 'info', text: t('{name} cancelled the ride.', { name: gone.user.firstname }) })
    },
    'ride-joined': joined => {
      ringBell()
      setNotice({ type: 'info', text: t('{name} joined this trip. Pick both riders up before you start.', { name: joined.user.firstname }) })
      sync() // the first fare changed too
    },
    'ride-updated': updateRide,
    'payment-received': ({ rideId }) => setRides(old => old.map(one => (one.id === rideId ? { ...one, paymentStatus: 'paid', paymentMethod: 'online' } : one))),
  })

  // Report the position when it changes, and regularly while standing still
  const lat = position?.lat
  const lng = position?.lng
  useEffect(() => {
    if (lat === undefined || !connected) return
    const send = () => socketRef.current?.emit('update-location', { lat, lng })
    send()
    const timer = setInterval(send, SEND_EVERY_MS)
    return () => clearInterval(timer)
  }, [lat, lng, connected, socketRef])

  // Runs an action, shows its error, and re-reads the state if it failed
  const act = async run => {
    setBusy(true)
    setNotice(null)
    try {
      await run()
    } catch (err) {
      setNotice({ type: 'error', text: err.message })
      sync()
    } finally {
      setBusy(false)
    }
  }

  const setStatus = status => act(async () => setAccount(await api('captain', 'PATCH', '/captains/status', { status })))
  const accept = offer => act(async () => {
    setRides([await api('captain', 'POST', `/rides/${offer.id}/accept`)])
    setOffers([])
  })
  const decline = offer => {
    removeOffer(offer.id)
    api('captain', 'POST', `/rides/${offer.id}/decline`).catch(() => {})
  }
  const start = otp => act(async () => updateRide(await api('captain', 'POST', `/rides/${ride.id}/start`, { otp })))
  const cancel = () => act(async () => {
    await api('captain', 'POST', `/rides/${ride.id}/captain-cancel`)
    removeRide(ride.id)
    setNotice({ type: 'info', text: t('Ride cancelled.') })
  })
  const end = paymentMethod => act(async () => {
    const done = await api('captain', 'POST', `/rides/${ride.id}/end`, { paymentMethod })
    removeRide(ride.id)
    setNotice({ type: 'info', text: t('Ride finished. {amount} added to today.', { amount: rupees(done.fare + done.discount) }) })
    loadStats()
    sync()
  })

  const shown = ride || (online && offers[0]) || null
  return (
    <MapShell stage={ride && `${ride.id} ${ride.status}`} map={(
      <MapView captain={position} vehicleType={captain.vehicle.type}
        pickup={shown?.pickup} destination={shown?.destination} route={shown?.route} demand={!shown && showDemand ? demand : undefined} onPick={setManual} />
    )}>
      <div className='space-y-4'>
        {!connected && <Notice type='info'>{t('Connecting to the server. You get ride requests once this is done.')}</Notice>}
        {!position && <Notice type='info'>{gps.error || t('Finding your location. You can also tap the map to set it.')}</Notice>}
        {manual && (
          <Notice type='info'>
            {t('Using the position you tapped on the map.')}{' '}
            {gps.position && <button type='button' className='font-bold underline' onClick={() => setManual(null)}>{t('Use GPS')}</button>}
          </Notice>
        )}
        <Notice type={notice?.type} onClose={() => setNotice(null)}>{notice?.text}</Notice>

        {rides.length > 1 && (
          <div className='grid grid-cols-2 rounded-xl bg-mist/60 p-1' role='group' aria-label={t('Riders on this trip')}>
            {rides.map(one => (
              <button key={one.id} type='button' aria-pressed={one.id === ride.id} onClick={() => setSelected(one.id)}
                className='choice truncate'>
                {one.user.firstname}, {one.status === 'ongoing' ? t('on board') : t('to pick up')}
              </button>
            ))}
          </div>
        )}

        {ride?.status === 'accepted' && <PickUp key={ride.id} ride={ride} chat={chat} onStart={start} onCancel={cancel} busy={busy} />}
        {ride?.status === 'ongoing' && <Driving ride={ride} chat={chat} onEnd={end} busy={busy} />}

        {!ride && (
          <>
            <div className='flex flex-wrap items-center justify-between gap-x-4 gap-y-3'>
              <div>
                <h1 className='text-[2.6rem] leading-none'>{online ? t('You are online') : t('You are offline')}</h1>
                <Rating rating={captain.rating} />
              </div>
              <Plate>{captain.vehicle.plate}</Plate>
            </div>

            {online && offers.map(offer => (
              <Offer key={offer.id} ride={offer} position={position} busy={busy} onAccept={() => accept(offer)} onDecline={() => decline(offer)} />
            ))}
            {online && !offers.length && (
              <div className='space-y-3'>
                <RoadScene type={captain.vehicle.type} />
                <p className='text-muted'>{t('Waiting for riders nearby. Keep this page open.')}</p>
              </div>
            )}
            {!online && <RoadScene parked type={captain.vehicle.type} />}

            <button type='button' disabled={busy} className={`btn ${online ? 'btn-quiet' : 'btn-primary'}`}
              onClick={() => setStatus(online ? 'inactive' : 'active')}>
              {online ? t('Go offline') : t('Go online')}
            </button>

            {stats?.totalRides === 0 && !offers.length && <FirstRide located={Boolean(position)} online={online} />}
            <NotifyButton role='captain' offer />
            {demand.length > 0 && (
              <label className='flex cursor-pointer items-start gap-3'>
                <input type='checkbox' className='mt-0.5 h-5 w-5 shrink-0 accent-[rgb(var(--accent))]' checked={showDemand} onChange={e => setShowDemand(e.target.checked)} />
                <span><b>{t('Show busy areas')}</b><span className='block text-sm text-muted'>{t('The map glows where most rides were booked in the last 30 days.')}</span></span>
              </label>
            )}

            {stats && (
              <dl className='grid grid-cols-2 gap-2'>
                {[
                  [t('Earned today'), rupees(stats.todayEarnings)], [t('Rides today'), stats.todayRides],
                  [t('Earned in total'), rupees(stats.totalEarnings)], [t('Rides in total'), stats.totalRides],
                ].map(([name, value]) => (
                  <div key={name} className='rounded-2xl border border-line bg-mist/40 px-3.5 pb-2 pt-3'>
                    <dt className='text-sm text-muted'>{name}</dt>
                    <dd className='font-display text-3xl leading-tight'>{value}</dd>
                  </div>
                ))}
              </dl>
            )}
          </>
        )}
      </div>
    </MapShell>
  )
}

export default CaptainHome
