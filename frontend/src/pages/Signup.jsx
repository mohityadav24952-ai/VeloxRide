import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import AccountFields from '../components/AccountFields'
import AuthLayout from '../components/AuthLayout'
import GoogleLogin from '../components/GoogleLogin'
import Field from '../components/Field'
import Notice from '../components/Notice'
import { emptyAccount, toRequest } from '../utils/accountForm'
import { api, setToken } from '../utils/api'
import { t } from '../utils/i18n'

const COPY = {
  user: { title: t('Baithiye, chalte hain.'), api: '/users/register', home: '/home', login: '/login', other: '/captain-signup', otherText: t('Sign up as a captain instead') },
  captain: { title: t('Your wheels. Your whole fare.'), api: '/captains/register', home: '/captain-home', login: '/captain-login', other: '/signup', otherText: t('Sign up as a rider instead') },
}

const Signup = ({ role }) => {
  const copy = COPY[role]
  const navigate = useNavigate()
  const [form, setForm] = useState(emptyAccount)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async e => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const { token } = await api(null, 'POST', copy.api, { ...toRequest(role, form), email, password })
      setToken(role, token)
      navigate(copy.home)
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  return (
    <AuthLayout title={copy.title} footer={<>
      <p>{t('Already have an account?')} <Link to={copy.login} className='link'>{t('Log in')}</Link></p>
      <p><Link to={copy.other} className='link'>{copy.otherText}</Link></p>
      {role === 'captain' && <p><Link to='/drive' className='link'>{t('See how it works')}</Link></p>}
    </>}>
      {role === 'user' && <GoogleLogin />}
      <form onSubmit={submit} className='space-y-4'>
        <AccountFields role={role} form={form} setForm={setForm} />
        <Field label={t('Email')} type='email' required autoComplete='email' value={email} onChange={e => setEmail(e.target.value)} />
        <Field label={t('Password')} type='password' required minLength={6} maxLength={72} autoComplete='new-password'
          hint={t('At least 6 characters')} value={password} onChange={e => setPassword(e.target.value)} />
        <Notice>{error}</Notice>
        <button className='btn btn-primary' disabled={busy}>{busy ? t('Creating account') : t('Create account')}</button>
      </form>
    </AuthLayout>
  )
}

export default Signup
