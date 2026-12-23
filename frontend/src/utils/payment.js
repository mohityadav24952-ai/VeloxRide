import { api } from './api'
import { t } from './i18n'

// A UPI link opens any UPI app (GPay, PhonePe, Paytm...) with the amount filled in.
// Money goes straight to the captain, so there is no gateway, key or fee.
export const upiLink = ride => `upi://pay?${new URLSearchParams({
  pa: ride.captain.upiId,
  pn: `${ride.captain.firstname} ${ride.captain.lastname}`.trim(),
  am: ride.fare.toFixed(2),
  cu: 'INR',
  tn: 'VeloxRide trip',
}).toString().replace(/\+/g, '%20')}`

const loadRazorpay = () => new Promise((resolve, reject) => {
  if (window.Razorpay) return resolve()
  const script = document.createElement('script')
  script.src = 'https://checkout.razorpay.com/v1/checkout.js'
  script.onload = resolve
  script.onerror = () => reject(new Error(t('Could not load the payment window.')))
  document.body.appendChild(script)
})

// Resolves to true when the server has verified the payment, false when it was closed.
export async function payWithRazorpay(ride, user) {
  await loadRazorpay()
  const order = await api('user', 'POST', '/payments/create-order', { rideId: ride.id })

  return new Promise((resolve, reject) => {
    new window.Razorpay({
      key: order.keyId,
      amount: order.amount,
      currency: order.currency,
      order_id: order.orderId,
      name: 'VeloxRide',
      prefill: { email: user.email },
      theme: { color: '#0b5d3b' },
      handler: response => api('user', 'POST', '/payments/verify', { rideId: ride.id, ...response })
        .then(() => resolve(true), reject),
      modal: { ondismiss: () => resolve(false) },
    }).open()
  })
}
