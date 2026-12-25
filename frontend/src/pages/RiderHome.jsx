import { useCallback, useEffect, useRef, useState } from 'react'
import Chat from '../components/Chat'
import MapView from '../components/MapView'
import NotifyButton from '../components/NotifyButton'
import Notice from '../components/Notice'
import PayPanel from '../components/PayPanel'
import PlaceInput from '../components/PlaceInput'
import Plate from '../components/Plate'
import PlannedRides from '../components/PlannedRides'
import { SearchProgress, TripProgress } from '../components/Progress'
import RoadScene from '../components/RoadScene'
import { VehicleTile } from '../components/VehicleArt'
import ShareTrip from '../components/ShareTrip'
import { ActionBar, MapShell } from '../components/Shell'
import { Rating, Stops, TripFacts } from '../components/Trip'
import useChat from '../hooks/useChat'
import usePosition from '../hooks/usePosition'
import useSocket from '../hooks/useSocket'
import { api } from '../utils/api'
import { VEHICLES, distanceBetween, formatDistance, formatDuration, fullName, rupees, splitAddress } from '../utils/format'
import { t } from '../utils/i18n'

// ------------------------------------------------------------ before booking
const MINUTE = 60 * 1000
// The value format of <input type="datetime-local">, in local time
const toLocalInput = date => new Date(date - new Date().getTimezoneOffset() * MINUTE).toISOString().slice(0, 16)

const When = ({ value, onChange }) => (
  <div className='space-y-2'>
    <div className='grid grid-cols-2 rounded-xl bg-mist/60 p-1' role='group' aria-label={t('Pickup time')}>
      {[[t('Now'), ''], [t('Later'), toLocalInput(Date.now() + 60 * MINUTE)]].map(([label, next]) => (
        <button key={label} type='button' aria-pressed={Boolean(value) === Boolean(next)} onClick={() => onChange(next)}
          className='choice'>
          {label}
        </button>
      ))}
    </div>
    {value && (
      <input type='datetime-local' aria-label={t('Pickup date and time')} className='field' value={value} required
        min={toLocalInput(Date.now() + 11 * MINUTE)} max={toLocalInput(Date.now() + 7 * 24 * 60 * MINUTE)}
        onChange={e => onChange(e.target.value)} />
    )}
  </div>
)

const PromoCode = ({ quote, promoCode, onApply }) => {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')

  if (promoCode && !quote.promoError) {
    return (
      <p className='flex items-center justify-between rounded-xl bg-tint px-3.5 pb-2 pt-2.5'>
        <span><b>{promoCode}</b> {t('is applied')}</span>
        <button type='button' className='font-bold underline underline-offset-4' onClick={() => { setText(''); onApply('') }}>{t('Remove')}</button>
      </p>
    )
  }
  if (!open) return <button type='button' className='link' onClick={() => setOpen(true)}>{t('Use a promo code')}</button>
  return (
    <form onSubmit={e => { e.preventDefault(); onApply(text.trim().toUpperCase()) }}>
      <div className='flex gap-2'>
        <input aria-label={t('Promo code')} className='field uppercase' autoFocus maxLength={20} value={text} onChange={e => setText(e.target.value)} />
        <button className='btn btn-quiet w-auto' disabled={!text.trim()}>{t('Apply')}</button>
      </div>
      {quote.promoError && <p role='alert' className='mt-1 text-danger'>{t(quote.promoError)}</p>}
    </form>
  )
}

// Places from your last rides, to fill the field you are in with one tap
const RecentPlaces = ({ trip, onPick }) => {
  const [places, setPlaces] = useState([])
  useEffect(() => {
    api('user', 'GET', '/rides/history').then(rides => {
      const seen = new Map()
      for (const ride of rides) for (const place of [ride.destination, ride.pickup]) if (!seen.has(place.address)) seen.set(place.address, place)
      setPlaces([...seen.values()])
    }).catch(() => {})
  }, [])
  const open = places.filter(({ address }) => address !== trip.pickup?.address && address !== trip.destination?.address).slice(0, 3)
  if (!open.length) return null
  return (
    <section>
      <h2 className='!font-sans font-bold'>{t('Recent places')}</h2>
      <ul className='mt-1 divide-y divide-line'>
        {open.map(place => {
          const [title, rest] = splitAddress(place.address)
          return (
            <li key={place.address}>
              <button type='button' onClick={() => onPick(place)} className='-mx-2 flex w-[calc(100%+1rem)] items-center gap-3 rounded-xl px-2 py-2.5 text-left hover:bg-mist'>
                <span className='grid h-9 w-9 shrink-0 place-items-center rounded-full bg-tint text-lg text-accent'><i className='ri-history-line' aria-hidden='true' /></span>
                <span className='min-w-0'><b className='block leading-tight'>{title}</b><span className='block truncate text-sm text-muted'>{rest}</span></span>
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

const BookingForm = ({ trip, field, setTrip, setField, position, quote, error, promoCode, setPromoCode, onBook, booking }) => {
  const [vehicleType, setVehicleType] = useState('auto')
  const [when, setWhen] = useState('')
  const [share, setShare] = useState(false)
  const shared = share && vehicleType !== 'moto'
  const discount = quote?.discount[vehicleType] || 0
  const price = quote && rupees(quote.fare[vehicleType] - discount)
  const [locating, setLocating] = useState(false)
  // On phones the prices start below the fold: bring them up once they are known
  const prices = useRef(null)
  const priced = Boolean(quote)
  useEffect(() => {
    if (!priced || !matchMedia('(max-width: 767px)').matches) return
    prices.current.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  }, [priced])

  const useMyLocation = async () => {
    setLocating(true)
    try {
      const place = await api('user', 'GET', `/maps/reverse?lat=${position.lat}&lng=${position.lng}`)
      setTrip(old => ({ ...old, pickup: place }))
    } catch {
      setTrip(old => ({ ...old, pickup: { ...position, address: t('My current location') } }))
    } finally {
      setLocating(false)
    }
  }

  return (
    <div className='space-y-4'>
      <h1 className='text-[2.6rem] leading-none'>{t('Where to?')}</h1>
      <PlaceInput label={t('Pickup')} value={trip.pickup} near={position} onFocus={() => setField('pickup')}
        onChange={pickup => setTrip(old => ({ ...old, pickup }))}
        onLocate={position && useMyLocation} locating={locating} />
      {trip.pickup && trip.destination && (
        <button type='button' className='!mb-[-1.4rem] ml-auto flex items-center gap-1 text-sm font-bold text-accent underline underline-offset-4'
          onClick={() => setTrip({ pickup: trip.destination, destination: trip.pickup })}>
          <i className='ri-arrow-up-down-line' aria-hidden='true' />{t('Swap')}
        </button>
      )}
      <PlaceInput label={t('Destination')} value={trip.destination} near={trip.pickup || position} onFocus={() => setField('destination')}
        onChange={destination => setTrip(old => ({ ...old, destination }))} />
      {!quote && !error && (
        <p className='text-muted'>
          {trip.pickup && trip.destination ? t('Working out your fare') : t('Search for a place, or tap it on the map.')}
        </p>
      )}
      <Notice>{error}</Notice>
      {(!trip.pickup || !trip.destination) && (
        <RecentPlaces trip={trip} onPick={place => {
          setTrip(old => ({ ...old, [field]: place }))
          setField(field === 'pickup' ? 'destination' : 'pickup')
        }} />
      )}

      {quote && (
        <>
          <p ref={prices} className='scroll-mt-1 text-muted'>
            {t('{distance}, about {time}', { distance: formatDistance(quote.distance), time: formatDuration(quote.duration) })}
            {quote.estimated && ` (${t('estimated')})`}
          </p>
          <fieldset>
            <legend className='sr-only'>{t('Choose a vehicle')}</legend>
            <div className='grid grid-cols-3 gap-2'>
              {Object.entries(VEHICLES).map(([type, vehicle]) => (
                <label key={type} className='vehicle-option'>
                  <input type='radio' name='vehicle' className='sr-only' checked={vehicleType === type} onChange={() => setVehicleType(type)} />
                  <VehicleTile type={type} className='aspect-[5/4] w-full' />
                  <span className='flex-1 px-1.5 pt-2.5'>
                    <span className='block font-bold leading-tight'>{vehicle.label}</span>
                    <span className='text-sm text-muted'>{vehicle.seats === 1 ? t('1 seat') : t('{count} seats', { count: vehicle.seats })}</span>
                  </span>
                  <span className='px-1.5 pt-1 text-2xl font-extrabold leading-tight'>
                    {rupees(quote.fare[type] - (quote.discount[type] || 0))}
                    {quote.discount[type] > 0 && (
                      <s className='ml-1.5 text-sm font-normal text-muted'><span className='sr-only'>{t('before the discount')} </span>{rupees(quote.fare[type])}</s>
                    )}
                  </span>
                  {type !== 'moto' && <span className='px-1.5 text-sm text-accent'>{t('{price} shared', { price: rupees(Math.round((quote.fare[type] - (quote.discount[type] || 0)) / 2)) })}</span>}
                </label>
              ))}
            </div>
          </fieldset>
          {vehicleType !== 'moto' && (
            <label className='flex cursor-pointer items-start gap-3 rounded-2xl border border-line px-3.5 py-3 hover:bg-mist has-[:checked]:border-accent has-[:checked]:bg-tint has-[:focus-visible]:outline has-[:focus-visible]:outline-[3px]'>
              <input type='checkbox' className='mt-1 h-5 w-5 shrink-0 accent-[rgb(var(--accent))]' checked={share} onChange={e => setShare(e.target.checked)} />
              <span>
                <span className='block font-bold'>{t('Share and pay {price}', { price: rupees(Math.round((quote.fare[vehicleType] - discount) / 2)) })}</span>
                <span className='text-sm text-muted'>{t('If another rider going your way joins before the start, you each pay half. If nobody joins, you pay {price}.', { price })}</span>
              </span>
            </label>
          )}
          <PromoCode quote={quote} promoCode={promoCode} onApply={setPromoCode} />
          <When value={when} onChange={setWhen} />
          <ActionBar><button type='button' className='btn btn-primary' disabled={booking}
            onClick={() => onBook({ vehicleType, shared, scheduledFor: when && new Date(when).toISOString() })}>
            {booking ? t('Booking') : t(when ? 'Plan {vehicle} for {price}' : 'Book {vehicle} for {price}', { vehicle: VEHICLES[vehicleType].label, price })}
          </button></ActionBar>
        </>
      )}
    </div>
  )
}

// ------------------------------------------------------------ during a ride
const CaptainCard = ({ captain }) => (
  <div className='flex flex-wrap items-center gap-x-3 gap-y-3'>
    <VehicleTile type={captain.vehicle.type} className='h-20 w-28' />
    <div className='min-w-[120px] flex-1'>
      <p className='text-xl font-extrabold leading-tight'>{fullName(captain)}</p>
      <p className='capitalize text-muted'>{captain.vehicle.color.toLowerCase()} {VEHICLES[captain.vehicle.type].kind.toLowerCase()}</p>
      {!captain.isDemo && <Rating rating={captain.rating} />}
    </div>
    <Plate>{captain.vehicle.plate}</Plate>
  </div>
)

const DemoNote = () => (
  <Notice type='info'>{t('No real captain was free nearby, so a simulated demo captain is showing how a trip works.')}</Notice>
)

const Searching = ({ ride, onCancel }) => (
  <div className='space-y-4'>
    <h1 className='text-[2.6rem] leading-none'>{t('Finding your captain')}</h1>
    <RoadScene type={ride.vehicleType} />
    <SearchProgress ride={ride} />
    <Stops pickup={ride.pickup} destination={ride.destination} />
    <TripFacts ride={ride} />
    <NotifyButton role='user' offer />
    <ActionBar><button type='button' className='btn btn-danger' onClick={onCancel}>{t('Cancel ride')}</button></ActionBar>
  </div>
)

const RIDER_REPLIES = [t('I am at the pickup'), t('Please wait 2 minutes'), t('Where are you?')]

const CoRider = ({ ride }) => ride.shared && !ride.captain.isDemo && (
  <p className='flex items-start gap-2.5 rounded-xl border border-line px-3.5 pb-2 pt-2.5'>
    <i className='ri-group-line text-lg leading-6 text-accent' aria-hidden='true' />
    {ride.coRider
      ? t('You share this ride with {name}. Your fare is {price}.', { name: ride.coRider.firstname, price: rupees(ride.fare) })
      : ride.status === 'accepted' ? t('Nobody has joined yet. If someone does before the start, your fare drops to half.') : t('Shared ride')}
  </p>
)

const Waiting = ({ ride, chat, onCancel }) => {
  const away = ride.captain.position && distanceBetween(ride.captain.position, ride.pickup)
  return (
    <div className='space-y-4'>
      <h1 className='text-[2.6rem] leading-none'>{away !== null && away < 120 ? t('Your captain is here') : t('Your captain is coming')}</h1>
      {away !== null && away >= 120 && <p className='-mt-2 text-muted'>{t('{distance} from your pickup', { distance: formatDistance(away) })}</p>}
      {ride.captain.isDemo && <DemoNote />}
      <CaptainCard captain={ride.captain} />
      <CoRider ride={ride} />
      <div data-theme='night' className='dusk rounded-3xl px-5 pb-4 pt-5 text-fg'>
        <p className='font-display text-6xl leading-none tracking-[0.06em]'>{ride.otp}</p>
        <p className='mt-2.5'>{t('Check the number plate, then read this code to your captain to start.')}</p>
      </div>
      <Chat chat={chat} other={ride.captain.firstname} replies={RIDER_REPLIES} />
      <ShareTrip ride={ride} />
      <Stops pickup={ride.pickup} destination={ride.destination} />
      <TripFacts ride={ride} />
      <button type='button' className='btn btn-danger' onClick={onCancel}>{t('Cancel ride')}</button>
    </div>
  )
}

const Riding = ({ ride, chat, onPaid }) => (
  <div className='space-y-4'>
    <h1 className='text-[2.6rem] leading-none'>{t('On the way')}</h1>
    {ride.captain.isDemo && <DemoNote />}
    <CaptainCard captain={ride.captain} />
    <CoRider ride={ride} />
    <Stops pickup={ride.pickup} destination={ride.destination} />
    <Chat chat={chat} other={ride.captain.firstname} replies={RIDER_REPLIES} />
    <ShareTrip ride={ride} />
    {ride.captain.isDemo
      ? <p className='border-t border-line pt-4 text-muted'>{t('This is a demo trip, so there is nothing to pay.')}</p>
      : <PayPanel ride={ride} onPaid={onPaid} />}
    <a href='tel:112' className='btn btn-danger'><i className='ri-phone-fill' aria-hidden='true' />{t('Call emergency services (112)')}</a>
  </div>
)

const RATING_WORDS = ['', t('Bad'), t('Poor'), t('Okay'), t('Good'), t('Great')]

const RateRide = ({ ride, onDone }) => {
  const [rating, setRating] = useState(0)
  const [feedback, setFeedback] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async e => {
    e.preventDefault()
    setBusy(true)
    try {
      await api('user', 'POST', `/rides/${ride.id}/rate`, { rating, feedback })
      onDone()
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className='space-y-4'>
      <h1 className='text-[2.6rem] leading-none'>{t('You have arrived')}</h1>
      <TripFacts ride={ride} />
      <fieldset>
        <legend className='mb-1 font-bold'>{t('How was your ride with {name}?', { name: ride.captain.firstname })}</legend>
        <div className='flex items-center gap-1'>
          {[1, 2, 3, 4, 5].map(star => (
            <label key={star} className='cursor-pointer rounded has-[:focus-visible]:outline has-[:focus-visible]:outline-[3px]'>
              <input type='radio' name='rating' className='sr-only' checked={rating === star} onChange={() => setRating(star)} />
              <span className='sr-only'>{t('{star} of 5', { star })}</span>
              <i aria-hidden='true' className={`text-4xl leading-none ${star <= rating ? 'ri-star-fill text-accent' : 'ri-star-line text-muted'}`} />
            </label>
          ))}
          <span className='ml-2 font-bold'>{RATING_WORDS[rating]}</span>
        </div>
      </fieldset>
      <div>
        <label htmlFor='feedback' className='mb-1 block font-bold'>{t('Comment (optional)')}</label>
        <textarea id='feedback' rows={2} maxLength={500} className='field' value={feedback} onChange={e => setFeedback(e.target.value)} />
      </div>
      <Notice>{error}</Notice>
      <button className='btn btn-primary' disabled={!rating || busy}>{t('Send rating')}</button>
      <button type='button' className='btn btn-quiet' onClick={onDone}>{t('Skip')}</button>
    </form>
  )
}

// ------------------------------------------------------------ page
const RiderHome = () => {
  const { position } = usePosition()
  const [trip, setTrip] = useState({ pickup: null, destination: null })
  const [field, setField] = useState('pickup')
  const [quote, setQuote] = useState(null)
  const [error, setError] = useState('')
  const [ride, setRide] = useState(null)
  const [notice, setNotice] = useState(null) // { type, text }
  const [booking, setBooking] = useState(false)
  const [promoCode, setPromoCode] = useState('')
  const [planned, setPlanned] = useState([])
  const chat = useChat('user', ride)

  const loadPlanned = useCallback(() => {
    api('user', 'GET', '/rides/scheduled').then(setPlanned).catch(() => {})
  }, [])

  const closeRide = useCallback((text = '') => {
    setRide(null)
    setNotice(text ? { type: 'info', text } : null)
  }, [])

  // Ask the server for the truth: on load, after a reconnect and after a failed action.
  const sync = async () => {
    loadPlanned()
    try {
      const active = await api('user', 'GET', '/rides/active')
      if (active) {
        setRide(active)
      } else if (ride && ride.status !== 'completed') {
        // It ended while we were offline
        const last = await api('user', 'GET', `/rides/${ride.id}`)
        if (last.status === 'completed') setRide(last)
        else closeRide(last.cancelledBy === 'user' ? '' : t('Your last ride was cancelled. You can book again.'))
      }
    } catch { /* the next reconnect tries again */ }
  }

  const ifCurrent = run => data => {
    if (data.rideId === ride?.id) run(data)
  }
  const { connected } = useSocket('user', {
    connect: sync,
    message: chat.receive,
    'ride-activated': activated => {
      setRide(activated)
      loadPlanned()
    },
    'scheduled-changed': () => {
      loadPlanned()
      setNotice({ type: 'info', text: t('A planned ride could not start on time and was cancelled.') })
    },
    'ride-confirmed': setRide,
    // Someone joined or left a shared ride
    'ride-updated': next => {
      setRide(next)
      setNotice({
        type: 'info', text: next.coRider
          ? t('{name} joined your ride. You now pay {price}.', { name: next.coRider.firstname, price: rupees(next.fare) })
          : t('The other rider left. Your fare is {price}.', { price: rupees(next.fare) }),
      })
    },
    'ride-started': setRide,
    'ride-ended': setRide,
    'ride-cancelled': ifCurrent(() => closeRide(t('Your captain cancelled. Book again to find another one.'))),
    'no-captains': ifCurrent(() => closeRide(t('No captain was free nearby. Try again, or choose another vehicle.'))),
    'captain-location': ifCurrent(({ position: at }) => setRide(old => ({ ...old, captain: { ...old.captain, position: at } }))),
  })

  // Price the trip as soon as both ends are known
  const { pickup, destination } = trip
  useEffect(() => setQuote(null), [pickup, destination])
  useEffect(() => {
    setError('')
    if (!pickup || !destination) return
    const abort = new AbortController()
    api('user', 'POST', '/rides/fare', { pickup, destination, promoCode }, { signal: abort.signal })
      .then(setQuote)
      .catch(err => err.name !== 'AbortError' && setError(err.message))
    return () => abort.abort()
  }, [pickup, destination, promoCode])

  const pickOnMap = async point => {
    const target = field
    setNotice(null)
    try {
      const place = await api('user', 'GET', `/maps/reverse?lat=${point.lat}&lng=${point.lng}`)
      setTrip(old => ({ ...old, [target]: place }))
      if (target === 'pickup') setField('destination')
    } catch (err) {
      setError(err.message)
    }
  }

  const clearTrip = () => {
    setTrip({ pickup: null, destination: null })
    setField('pickup')
    setPromoCode('')
  }

  const book = async ({ vehicleType, scheduledFor, shared }) => {
    setBooking(true)
    setNotice(null)
    setError('')
    try {
      const booked = await api('user', 'POST', '/rides', { pickup, destination, vehicleType, promoCode, scheduledFor, shared })
      if (booked.status === 'scheduled') {
        loadPlanned()
        clearTrip()
        setNotice({ type: 'info', text: t('Ride planned. We start looking for a captain 5 minutes before your pickup time.') })
      } else {
        setRide(booked)
      }
    } catch (err) {
      setError(err.message)
      sync()
    } finally {
      setBooking(false)
    }
  }

  const cancel = async () => {
    try {
      await api('user', 'POST', `/rides/${ride.id}/cancel`)
      closeRide(t('Ride cancelled.'))
    } catch (err) {
      setNotice({ type: 'error', text: err.message })
      sync()
    }
  }

  const finish = () => {
    closeRide()
    clearTrip()
  }

  const shown = ride || trip
  return (
    <MapShell stage={ride?.status} map={(
      <MapView
        me={ride?.status === 'ongoing' ? null : position}
        pickup={shown.pickup} destination={shown.destination}
        route={ride ? ride.route : quote?.route}
        captain={ride?.status === 'completed' ? null : ride?.captain?.position} vehicleType={ride?.vehicleType}
        onPick={ride ? undefined : pickOnMap} />
    )}>
      <div className='space-y-4'>
        {ride && !connected && <Notice type='info'>{t('Connection lost. Trying to reconnect.')}</Notice>}
        <Notice type={notice?.type} onClose={() => setNotice(null)}>{notice?.text}</Notice>
        {!ride && (
          <>
            <BookingForm trip={trip} field={field} setTrip={setTrip} setField={setField} position={position} quote={quote} error={error}
              promoCode={promoCode} setPromoCode={setPromoCode} onBook={book} booking={booking} />
            {!quote && <PlannedRides rides={planned} onChange={loadPlanned} />}
          </>
        )}
        {ride && <TripProgress status={ride.status} />}
        {ride?.status === 'pending' && <Searching ride={ride} onCancel={cancel} />}
        {ride?.status === 'accepted' && <Waiting ride={ride} chat={chat} onCancel={cancel} />}
        {ride?.status === 'ongoing' && (
          <Riding ride={ride} chat={chat} onPaid={() => setRide(old => ({ ...old, paymentStatus: 'paid', paymentMethod: 'online' }))} />
        )}
        {ride?.status === 'completed' && <RateRide ride={ride} onDone={finish} />}
      </div>
    </MapShell>
  )
}

export default RiderHome
