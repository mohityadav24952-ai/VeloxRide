import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import AuthLayout from '../components/AuthLayout'
import GoogleLogin from '../components/GoogleLogin'
import Field from '../components/Field'
import Notice from '../components/Notice'
import { api, setToken } from '../utils/api'
import { t } from '../utils/i18n'

const COPY = {
  user: { title: t('Kahan chalein?'), api: '/users/login', home: '/home', signup: '/signup', other: '/captain-login', otherText: t('Log in as a captain') },
  captain: { title: t('Gaadi nikalo, captain.'), api: '/captains/login', home: '/captain-home', signup: '/captain-signup', other: '/login', otherText: t('Log in as a rider') },
}

const Login = ({ role }) => {
  const copy = COPY[role]
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async e => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const { token } = await api(null, 'POST', copy.api, { email, password })
      setToken(role, token)
      navigate(copy.home)
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  return (
    <AuthLayout title={copy.title} footer={<>
      <p>{t('New here?')} <Link to={copy.signup} className='link'>{t('Create an account')}</Link></p>
      <p><Link to={copy.other} className='link'>{copy.otherText}</Link></p>
    </>}>
      {role === 'user' && <GoogleLogin />}
      <form onSubmit={submit} className='space-y-4'>
        <Field label={t('Email')} type='email' required autoComplete='email' value={email} onChange={e => setEmail(e.target.value)} />
        <Field label={t('Password')} type='password' required autoComplete='current-password' value={password} onChange={e => setPassword(e.target.value)} />
        <p><Link to={`/forgot-password?role=${role}`} className='link'>{t('Forgot your password?')}</Link></p>
        <Notice>{error}</Notice>
        <button className='btn btn-primary' disabled={busy}>{busy ? t('Logging in') : t('Log in')}</button>
      </form>
    </AuthLayout>
  )
}

export default Login
