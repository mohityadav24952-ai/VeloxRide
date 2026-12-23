import { useState } from 'react'
import { api } from '../utils/api'
import { t } from '../utils/i18n'
import Notice from './Notice'

const ShareTrip = ({ ride }) => {
  const [link, setLink] = useState('')
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState('')

  const share = async () => {
    setError('')
    try {
      const { token } = await api('user', 'POST', `/rides/${ride.id}/share`)
      const url = `${window.location.origin}/t/${token}`
      setLink(url)
      // Phones open their share sheet; computers copy the link
      if (navigator.share && matchMedia('(pointer: coarse)').matches) {
        await navigator.share({ title: t('Follow my VeloxRide trip'), url })
      } else {
        await navigator.clipboard.writeText(url)
        setCopied(true)
      }
    } catch (err) {
      // Closing the share sheet or a blocked clipboard is fine: the link is on screen
      if (err.status !== undefined) setError(err.message)
    }
  }

  return (
    <div className='space-y-2'>
      <button type='button' className='btn btn-quiet' onClick={share}>
        <i className='ri-share-forward-line' aria-hidden='true' />{copied ? t('Link copied') : t('Share live trip')}
      </button>
      {link && (
        <p className='break-all text-sm text-muted'>
          {t('Anyone with this link can follow the trip until it ends:')} <a className='link' href={link} target='_blank' rel='noreferrer'>{link}</a>
        </p>
      )}
      <Notice>{error}</Notice>
    </div>
  )
}

export default ShareTrip
