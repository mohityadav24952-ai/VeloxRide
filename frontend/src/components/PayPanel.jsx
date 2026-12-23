import { useEffect, useState } from 'react'
import { getConfig } from '../utils/api'
import { payWithRazorpay, upiLink } from '../utils/payment'
import { rupees } from '../utils/format'
import Notice from './Notice'
import { useSession } from './session'
import { t } from '../utils/i18n'

const PayPanel = ({ ride, onPaid }) => {
  const { account } = useSession()
  const [qr, setQr] = useState('')
  const [cardsEnabled, setCardsEnabled] = useState(false)
  const [paying, setPaying] = useState(false)
  const [error, setError] = useState('')
  const link = ride.captain.upiId && upiLink(ride)

  useEffect(() => {
    if (!link) return
    let active = true
    import('qrcode')
      .then(QRCode => QRCode.toDataURL(link, { margin: 1, width: 320, color: { dark: '#062e1e' } }))
      .then(url => active && setQr(url))
      .catch(() => {}) // the "Open UPI app" link still works
    return () => { active = false }
  }, [link])

  useEffect(() => {
    getConfig().then(config => setCardsEnabled(config.razorpay)).catch(() => {})
  }, [])

  const payOnline = async () => {
    setPaying(true)
    setError('')
    try {
      if (await payWithRazorpay(ride, account)) onPaid()
    } catch (err) {
      setError(err.message)
    } finally {
      setPaying(false)
    }
  }

  if (ride.paymentStatus === 'paid') return <Notice type='info'>{t('Paid online. Nothing left to pay.')}</Notice>

  return (
    <section className='space-y-3 border-t border-line pt-4'>
      <h3 className='text-xl font-extrabold'>{t('Pay {amount}', { amount: rupees(ride.fare) })}</h3>
      {link && (
        <div className='flex items-center gap-4'>
          {qr && <img src={qr} alt={t('UPI QR code for {amount}', { amount: rupees(ride.fare) })} className='h-32 w-32 rounded-xl' />}
          <div>
            <p>{t('Scan with any UPI app. The money goes straight to your captain.')}</p>
            <a href={link} className='link mt-2 inline-block md:hidden'>{t('Open UPI app')}</a>
          </div>
        </div>
      )}
      {cardsEnabled && (
        <button type='button' className='btn btn-quiet' onClick={payOnline} disabled={paying}>
          {paying ? t('Opening payment') : t('Pay by card or netbanking')}
        </button>
      )}
      <Notice>{error}</Notice>
      <p className='text-muted'>{link || cardsEnabled ? t('You can also pay cash at the end.') : t('Pay your captain in cash at the end of the trip.')}</p>
    </section>
  )
}

export default PayPanel
