import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import AuthLayout from '../components/AuthLayout'
import Field from '../components/Field'
import Notice from '../components/Notice'
import { api } from '../utils/api'
import { t } from '../utils/i18n'

const ForgotPassword = () => {
  const [params] = useSearchParams()
  const isCaptain = params.get('role') === 'captain'
  const [email, setEmail] = useState('')
  const [message, setMessage] = useState(null) // { type, text }
  const [busy, setBusy] = useState(false)

  const submit = async e => {
    e.preventDefault()
    setBusy(true)
    setMessage(null)
    try {
      const { message: text } = await api(null, 'POST', `/${isCaptain ? 'captains' : 'users'}/forgot-password`, { email })
      setMessage({ type: 'info', text: `${t(text)} ${t('Check your spam folder too.')}` })
    } catch (err) {
      setMessage({ type: 'error', text: err.message })
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthLayout title={t('Get back on the road')} footer={<Link to={isCaptain ? '/captain-login' : '/login'} className='link'>{t('Back to log in')}</Link>}>
      <form onSubmit={submit} className='space-y-4'>
        <Field label={t(isCaptain ? 'Email of your captain account' : 'Email of your rider account')} type='email' required autoComplete='email'
          hint={t('We send you a link to choose a new password.')} value={email} onChange={e => setEmail(e.target.value)} />
        <Notice type={message?.type}>{message?.text}</Notice>
        <button className='btn btn-primary' disabled={busy}>{busy ? t('Sending') : t('Send reset link')}</button>
      </form>
    </AuthLayout>
  )
}

export default ForgotPassword
