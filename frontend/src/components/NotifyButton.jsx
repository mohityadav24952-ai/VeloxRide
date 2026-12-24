import { useEffect, useState } from 'react'
import { t } from '../utils/i18n'
import { isOn, isSupported, turnOff, turnOn } from '../utils/push'
import Notice from './Notice'

// `offer`: only ask, and disappear once notifications are on
const NotifyButton = ({ role, offer = false }) => {
  const [on, setOn] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    isOn(role).then(setOn)
  }, [role])

  if (!isSupported) return offer ? null : <p className='text-muted'>{t('This browser has no notifications. On an iPhone, add VeloxRide to the Home Screen first.')}</p>
  if (on === null || (offer && on)) return null

  const toggle = async () => {
    setBusy(true)
    setError('')
    try {
      await (on ? turnOff(role) : turnOn(role))
      setOn(!on)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className='space-y-2'>
      <button type='button' className='btn btn-quiet' disabled={busy} onClick={toggle}>
        <i className={on ? 'ri-notification-off-line' : 'ri-notification-3-line'} aria-hidden='true' />
        {on ? t('Turn off notifications') : busy ? t('Turning on. This can take up to a minute.') : t('Notify me when the app is closed')}
      </button>
      <Notice>{error}</Notice>
    </div>
  )
}

export default NotifyButton
