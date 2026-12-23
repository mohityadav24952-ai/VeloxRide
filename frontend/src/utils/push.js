import { api } from './api'
import { lang, t } from './i18n'

export const isSupported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window

// One browser can hold a rider and a captain; each decides on their own
const flag = role => `push-${role}`
const current = async () => (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription()

export const isOn = async role => isSupported && localStorage.getItem(flag(role)) === 'on'
  && Notification.permission === 'granted' && Boolean(await current())

const register = async (role, subscription) => {
  const { endpoint, keys } = subscription.toJSON()
  await api(role, 'POST', '/push/subscribe', { endpoint, keys, lang })
  localStorage.setItem(flag(role), 'on')
}

export async function turnOn(role) {
  if (await Notification.requestPermission() !== 'granted') {
    throw new Error(t('Notifications are blocked. Allow them for this site in your browser.'))
  }
  const [{ key }, worker] = await Promise.all([api(null, 'GET', '/push/key'), navigator.serviceWorker.ready])
  let subscription
  try {
    subscription = await worker.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key })
  } catch {
    // Left over from another key, for example after the database was replaced
    await (await current())?.unsubscribe()
    subscription = await worker.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key })
      .catch(() => { throw new Error(t('This browser could not turn on notifications.')) })
  }
  await register(role, subscription)
}

export async function turnOff(role) {
  const subscription = isSupported && await current()
  if (subscription && localStorage.getItem(flag(role)) === 'on') {
    await api(role, 'POST', '/push/unsubscribe', { endpoint: subscription.endpoint })
  }
  localStorage.removeItem(flag(role))
}

// Keeps the saved language and account right after a login or a language change
export const refresh = async role => {
  if (await isOn(role)) await register(role, await current())
}
