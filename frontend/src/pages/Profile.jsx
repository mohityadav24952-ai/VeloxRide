import { useState, useSyncExternalStore } from 'react'
import { Link } from 'react-router-dom'
import AccountFields from '../components/AccountFields'
import Field from '../components/Field'
import LanguageButton from '../components/LanguageButton'
import NotifyButton from '../components/NotifyButton'
import Notice from '../components/Notice'
import { PageShell } from '../components/Shell'
import { useSession } from '../components/session'
import { fromAccount, toRequest } from '../utils/accountForm'
import { canInstall, install, onInstallChange } from '../utils/install'
import { api, setToken } from '../utils/api'
import { t } from '../utils/i18n'

// Runs a save and keeps its message: { type, text }
const useSave = () => {
  const [state, setState] = useState({ busy: false, message: null })
  const save = async (run, done) => {
    setState({ busy: true, message: null })
    try {
      await run()
      setState({ busy: false, message: { type: 'info', text: done } })
    } catch (err) {
      setState({ busy: false, message: { type: 'error', text: err.message } })
    }
  }
  return { ...state, save }
}

const Profile = () => {
  const { role, account, setAccount, logout } = useSession()
  const base = role === 'captain' ? '/captains' : '/users'
  const [form, setForm] = useState(() => fromAccount(account))
  const [passwords, setPasswords] = useState({ currentPassword: '', newPassword: '' })
  const details = useSave()
  const installable = useSyncExternalStore(onInstallChange, canInstall)
  const password = useSave()

  const saveDetails = e => {
    e.preventDefault()
    details.save(async () => setAccount(await api(role, 'PUT', `${base}/profile`, toRequest(role, form))), t('Changes saved.'))
  }
  const savePassword = e => {
    e.preventDefault()
    password.save(async () => {
      // Every other session ends; the new token keeps this one signed in
      const { token } = await api(role, 'PUT', `${base}/password`, passwords)
      setToken(role, token)
      setPasswords({ currentPassword: '', newPassword: '' })
    }, t('Password changed. Other devices are logged out.'))
  }

  return (
    <PageShell title={t('Profile')}>
      <form onSubmit={saveDetails} className='card space-y-4 p-5 md:p-7'>
        <p className='text-muted'>{t('Signed in as {email}', { email: account.email })}</p>
        <AccountFields role={role} form={form} setForm={setForm} />
        <Notice type={details.message?.type}>{details.message?.text}</Notice>
        <button className='btn btn-primary' disabled={details.busy}>{t('Save changes')}</button>
      </form>

      <section className='card mt-6 space-y-4 p-5 md:p-7'>
        <h2 className='text-3xl'>{t('App')}</h2>
        <p className='flex items-center justify-between rounded-xl border border-line px-4 pb-2.5 pt-3'>
          <span>{t('Language')}: <b>{t('English')}</b></span><LanguageButton className='text-accent underline underline-offset-4' />
        </p>
        {installable && (
          <button type='button' className='btn btn-quiet' onClick={install}><i className='ri-download-2-line' aria-hidden='true' />{t('Install VeloxRide on this device')}</button>
        )}
        <NotifyButton role={role} />
      </section>

      {!account.hasPassword && (
        <section className='card mt-6 space-y-2 p-5 md:p-7'>
          <h2 className='text-3xl'>{t('Password')}</h2>
          <p className='text-muted'>{t('You log in with Google, so this account has no password.')} <Link className='link' to={`/forgot-password?role=${role}`}>{t('Set one by email')}</Link></p>
        </section>
      )}
      {account.hasPassword && <form onSubmit={savePassword} className='card mt-6 space-y-4 p-5 md:p-7'>
        <h2 className='text-3xl'>{t('Change password')}</h2>
        <Field label={t('Current password')} type='password' required autoComplete='current-password' value={passwords.currentPassword}
          onChange={e => setPasswords({ ...passwords, currentPassword: e.target.value })} />
        <Field label={t('New password')} type='password' required minLength={6} maxLength={72} autoComplete='new-password' value={passwords.newPassword}
          onChange={e => setPasswords({ ...passwords, newPassword: e.target.value })} />
        <Notice type={password.message?.type}>{password.message?.text}</Notice>
        <button className='btn btn-quiet' disabled={password.busy}>{t('Change password')}</button>
      </form>}

      <button type='button' onClick={logout} className='btn btn-danger mt-8'>{t('Log out')}</button>
    </PageShell>
  )
}

export default Profile
