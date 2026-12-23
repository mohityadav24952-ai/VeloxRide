import { lang, t } from './i18n'

// Keys match the backend's vehicle types.
export const VEHICLES = {
  auto: { label: t('Velox Auto'), kind: t('Auto'), seats: 3, icon: 'ri-taxi-fill' },
  moto: { label: t('Velox Moto'), kind: t('Motorcycle'), seats: 1, icon: 'ri-motorbike-fill' },
  car: { label: t('Velox Go'), kind: t('Car'), seats: 4, icon: 'ri-car-fill' },
}

export const rupees = amount => `₹${Number(amount).toLocaleString('en-IN')}`

export const formatDistance = meters =>
  meters < 1000 ? `${Math.round(meters)} ${t('m')}` : `${(meters / 1000).toFixed(1)} ${t('km')}`

export const formatDuration = seconds => {
  const minutes = Math.max(1, Math.round(seconds / 60))
  return minutes < 60 ? `${minutes} ${t('min')}` : `${Math.floor(minutes / 60)} ${t('h')} ${minutes % 60} ${t('min')}`
}

export const fullName = person => [person?.firstname, person?.lastname].filter(Boolean).join(' ')

// "Clock Tower, Rajpur Road, Dehradun" -> [ "Clock Tower", "Rajpur Road, Dehradun" ]
export const splitAddress = (address = '') => {
  const [title, ...rest] = address.split(',')
  return [title.trim(), rest.join(',').trim()]
}

// Straight-line distance in metres
export const distanceBetween = (a, b) => {
  const rad = degrees => (degrees * Math.PI) / 180
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2
    + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2
  return 2 * 6371000 * Math.asin(Math.sqrt(h))
}

const dateFormat = new Intl.DateTimeFormat(lang === 'hi' ? 'hi-IN' : 'en-IN', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
export const formatDate = value => dateFormat.format(new Date(value))
