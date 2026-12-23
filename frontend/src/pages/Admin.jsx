import { useCallback, useEffect, useState } from 'react'
import AuthLayout from '../components/AuthLayout'
import DailyRides from '../components/DailyRides'
import Field from '../components/Field'
import Notice from '../components/Notice'
import Logo from '../components/Logo'
import Plate from '../components/Plate'
import ThemeButton from '../components/ThemeButton'
import { api, clearToken, getToken, setToken } from '../utils/api'
import { VEHICLES, formatDate, rupees, splitAddress } from '../utils/format'

const AdminLogin = ({ onLogin }) => {
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const submit = async e => {
    e.preventDefault()
    setError('')
    try {
      const { token } = await api(null, 'POST', '/admin-api/login', { password })
      setToken('admin', token)
      onLogin()
    } catch (err) {
      setError(err.message)
    }
  }
  return (
    <AuthLayout title='The control room'>
      <form onSubmit={submit} className='space-y-4'>
        <Field label='Admin password' type='password' required autoComplete='current-password' value={password} onChange={e => setPassword(e.target.value)} />
        <Notice>{error}</Notice>
        <button className='btn btn-primary'>Open dashboard</button>
      </form>
    </AuthLayout>
  )
}

// Loads one endpoint; reload() fetches it again.
const useAdminData = (path, onExpired) => {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const reload = useCallback(() => api('admin', 'GET', path)
    .then(result => { setData(result); setError('') })
    .catch(err => (err.status === 401 ? onExpired() : setError(err.message))), [path, onExpired])
  useEffect(() => { reload() }, [reload])
  return { data, error, setError, reload }
}

const Table = ({ head, children, empty }) => (
  <div className='overflow-x-auto'>
    <table className='w-full min-w-[720px] text-left'>
      <thead><tr className='text-sm text-muted'>{head.map(name => <th key={name} className='pb-2 pr-4 font-normal'>{name}</th>)}</tr></thead>
      <tbody className='[&_td]:border-t [&_td]:border-line [&_td]:py-3 [&_td]:pr-4 [&_td]:align-top'>{children}</tbody>
    </table>
    {empty && <p className='border-t border-line py-4 text-muted'>{empty}</p>}
  </div>
)

const Overview = ({ onExpired }) => {
  const { data, error } = useAdminData('/admin-api/overview', onExpired)
  if (!data) return error ? <Notice>{error}</Notice> : <p className='text-muted'>Loading</p>
  const { totals } = data
  const finished = totals.completed + totals.cancelled
  const facts = [
    ['Riders', totals.riders], ['Captains', totals.captains], ['Captains online', totals.onlineNow], ['Rides in progress', totals.activeRides],
    ['Finished rides', totals.completed], ['Cancelled', finished ? `${Math.round(totals.cancelled / finished * 100)}%` : '0%'],
    ['Fares', rupees(totals.fareTotal)], ['Discounts given', rupees(totals.discountTotal)],
  ]
  return (
    <div className='grid gap-12 lg:grid-cols-[1fr_1.4fr]'>
      <dl className='grid grid-cols-2 content-start gap-x-6 gap-y-6'>
        {facts.map(([name, value]) => (
          <div key={name}><dt className='text-muted'>{name}</dt><dd className='text-3xl font-extrabold'>{value}</dd></div>
        ))}
      </dl>
      <DailyRides days={data.days} />
    </div>
  )
}

const STATUS = { scheduled: 'Planned', pending: 'Searching', accepted: 'Captain coming', ongoing: 'On the way', completed: 'Finished', cancelled: 'Cancelled' }

const Rides = ({ onExpired }) => {
  const { data, error } = useAdminData('/admin-api/rides', onExpired)
  return (
    <>
      <Notice>{error}</Notice>
      <Table head={['Booked', 'Trip', 'Rider', 'Captain', 'Fare', 'Status']} empty={data?.length === 0 && 'No rides yet.'}>
        {data?.map(ride => (
          <tr key={ride.id}>
            <td className='whitespace-nowrap'>{formatDate(ride.createdAt)}</td>
            <td>{splitAddress(ride.pickup)[0]} to {splitAddress(ride.destination)[0]}<br /><span className='text-sm text-muted'>{VEHICLES[ride.vehicleType].label}</span></td>
            <td>{ride.rider}</td>
            <td>{ride.isDemo ? 'Demo captain' : ride.captain || 'None'}</td>
            <td>{rupees(ride.fare)}{ride.discount > 0 && <><br /><span className='text-sm text-muted'>{rupees(ride.discount)} off</span></>}</td>
            <td>{STATUS[ride.status]}{ride.rating && <><br /><span className='text-sm text-muted'>{ride.rating} of 5{ride.feedback && `: ${ride.feedback}`}</span></>}</td>
          </tr>
        ))}
      </Table>
    </>
  )
}

const Captains = ({ onExpired }) => {
  const { data, error, setError, reload } = useAdminData('/admin-api/captains', onExpired)
  const setBlocked = (id, blocked) => api('admin', 'PATCH', `/admin-api/captains/${id}`, { blocked }).then(reload).catch(err => setError(err.message))
  return (
    <>
      <Notice>{error}</Notice>
      <Table head={['Captain', 'Vehicle', 'Rides', 'Earned', 'Rating', '']} empty={data?.length === 0 && 'No captains yet.'}>
        {data?.map(captain => (
          <tr key={captain.id}>
            <td><b>{captain.firstname} {captain.lastname}</b>{captain.online && ' (online)'}<br /><span className='text-sm text-muted'>{captain.email}</span></td>
            <td><Plate size='sm'>{captain.plate}</Plate></td>
            <td>{captain.rides}</td>
            <td>{rupees(captain.earned)}</td>
            <td>{captain.rating ?? 'None'}</td>
            <td className='text-right'>
              <button type='button' className={`font-bold underline underline-offset-4 ${captain.blocked ? 'text-accent' : 'text-danger'}`} onClick={() => setBlocked(captain.id, !captain.blocked)}>
                {captain.blocked ? 'Unblock' : 'Block'}
              </button>
            </td>
          </tr>
        ))}
      </Table>
    </>
  )
}

const EMPTY_PROMO = { code: '', kind: 'percent', value: '', maxDiscount: '', minFare: '', usageLimit: '' }

const Promos = ({ onExpired }) => {
  const { data, error, setError, reload } = useAdminData('/admin-api/promos', onExpired)
  const [form, setForm] = useState(EMPTY_PROMO)
  const bind = name => ({ value: form[name], onChange: e => setForm({ ...form, [name]: e.target.value }) })
  const isPercent = form.kind === 'percent'

  const create = e => {
    e.preventDefault()
    api('admin', 'POST', '/admin-api/promos', form)
      .then(() => { setForm(EMPTY_PROMO); reload() }).catch(err => setError(err.message))
  }
  const setActive = (code, active) => api('admin', 'PATCH', `/admin-api/promos/${code}`, { active }).then(reload).catch(err => setError(err.message))

  return (
    <div className='space-y-10'>
      <Notice>{error}</Notice>
      <form onSubmit={create} className='grid gap-4 sm:grid-cols-2 lg:grid-cols-3'>
        <Field label='Code' required minLength={3} maxLength={20} placeholder='DIWALI25' {...bind('code')} />
        <Field label='Type' {...bind('kind')}><option value='percent'>Percentage off</option><option value='flat'>Rupees off</option></Field>
        <Field label={isPercent ? 'Percent' : 'Rupees'} type='number' required min={1} max={isPercent ? 100 : 10000} {...bind('value')} />
        {isPercent && <Field label='Highest discount in ₹ (optional)' type='number' min={1} {...bind('maxDiscount')} />}
        <Field label='Lowest fare in ₹ (optional)' type='number' min={1} {...bind('minFare')} />
        <Field label='Total uses (optional)' type='number' min={1} {...bind('usageLimit')} />
        <div className='flex items-end'><button className='btn btn-primary'>Create code</button></div>
      </form>
      <Table head={['Code', 'Discount', 'Used', 'Given', '']} empty={data?.length === 0 && 'No codes yet.'}>
        {data?.map(promo => (
          <tr key={promo.code} className={promo.active ? '' : 'text-muted'}>
            <td><b>{promo.code}</b>{!promo.active && ' (off)'}</td>
            <td>
              {promo.kind === 'percent' ? `${promo.value}%` : rupees(promo.value)}
              {promo.max_discount && `, up to ${rupees(promo.max_discount)}`}{promo.min_fare > 0 && `, from ${rupees(promo.min_fare)}`}
            </td>
            <td>{promo.used}{promo.usage_limit && ` of ${promo.usage_limit}`}</td>
            <td>{rupees(promo.given)}</td>
            <td className='text-right'>
              <button type='button' className='font-bold text-accent underline underline-offset-4' onClick={() => setActive(promo.code, !promo.active)}>{promo.active ? 'Turn off' : 'Turn on'}</button>
            </td>
          </tr>
        ))}
      </Table>
    </div>
  )
}

const TABS = { Overview, Rides, Captains, 'Promo codes': Promos }

const Admin = () => {
  const [signedIn, setSignedIn] = useState(() => Boolean(getToken('admin')))
  const [tab, setTab] = useState('Overview')
  const signOut = useCallback(() => {
    clearToken('admin')
    setSignedIn(false)
  }, [])

  if (!signedIn) return <AdminLogin onLogin={() => setSignedIn(true)} />
  const Tab = TABS[tab]
  return (
    <div className='min-h-dvh [background:var(--wash)]'>
      <header className='flex items-center justify-between border-b border-line px-5 py-3 md:px-10'>
        <Logo className='text-[1.4rem]' />
        <div className='flex items-center gap-3'>
          <ThemeButton />
          <button type='button' className='font-bold underline underline-offset-4' onClick={signOut}>Log out</button>
        </div>
      </header>
      <main className='mx-auto max-w-6xl px-5 py-8 md:px-10'>
        <h1 className='text-6xl leading-none'>Dashboard</h1>
        <nav className='mb-8 mt-5 flex gap-6 overflow-x-auto overflow-y-hidden [scrollbar-width:none] border-b border-line' aria-label='Dashboard'>
          {Object.keys(TABS).map(name => (
            <button key={name} type='button' aria-current={tab === name ? 'page' : undefined} onClick={() => setTab(name)}
              className='whitespace-nowrap border-b-4 border-transparent pb-2 text-lg font-bold text-muted aria-[current=page]:border-accent aria-[current=page]:text-fg'>
              {name}
            </button>
          ))}
        </nav>
        <Tab onExpired={signOut} />
      </main>
    </div>
  )
}

export default Admin
