import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import AuthLayout from '../components/AuthLayout'
import Field from '../components/Field'
import Notice from '../components/Notice'
import { api, clearToken } from '../utils/api'
import { t } from '../utils/i18n'

const ResetPassword = () => {
  // The link carries "#role=...&token=..."
  const { hash } = useLocation()
  const params = new URLSearchParams(hash.slice(1))
  const role = params.get('role') === 'captain' ? 'captain' : 'user'
  const token = params.get('token') || ''
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)
  const [busy, setBusy] = useState(false)
  const loginPath = role === 'captain' ? '/captain-login' : '/login'

  const submit = async e => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await api(null, 'POST', `/${role === 'captain' ? 'captains' : 'users'}/reset-password`, { token, password })
      clearToken(role)
      setDone(true)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthLayout title={t('Choose a new password')} footer={!done && <Link to={`/forgot-password?role=${role}`} className='link'>{t('Send a new link')}</Link>}>
      {done ? (
        <>
          <Notice type='info'>{t('Password changed. Log in with the new one.')}</Notice>
          <Link to={loginPath} className='btn btn-primary'>{t('Log in')}</Link>
        </>
      ) : (
        <form onSubmit={submit} className='space-y-4'>
          <Field label={t('New password')} type='password' required minLength={6} maxLength={72} autoComplete='new-password' hint={t('At least 6 characters')}
            value={password} onChange={e => setPassword(e.target.value)} />
          <Notice>{error}</Notice>
          <button className='btn btn-primary' disabled={busy}>{t('Change password')}</button>
        </form>
      )}
    </AuthLayout>
  )
}

export default ResetPassword
