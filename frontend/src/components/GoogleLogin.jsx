import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api, getConfig, setToken } from '../utils/api'
import { lang, t } from '../utils/i18n'
import Notice from './Notice'

let script
const loadGoogle = () => {
  script ??= new Promise((resolve, reject) => {
    const tag = document.createElement('script')
    tag.src = 'https://accounts.google.com/gsi/client'
    tag.onload = resolve
    tag.onerror = () => {
      script = undefined
      reject(new Error('blocked'))
    }
    document.head.appendChild(tag)
  })
  return script
}

// Google draws its own button. Nothing appears until the server has a client ID.
const GoogleLogin = () => {
  const navigate = useNavigate()
  const box = useRef(null)
  const [ready, setReady] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    const start = async () => {
      const { googleClientId } = await getConfig()
      if (!googleClientId) return
      await loadGoogle()
      if (!active) return
      window.google.accounts.id.initialize({
        client_id: googleClientId,
        callback: async ({ credential }) => {
          setError('')
          try {
            const { token } = await api(null, 'POST', '/users/google', { credential })
            setToken('user', token)
            navigate('/home')
          } catch (err) {
            setError(err.message)
          }
        },
      })
      window.google.accounts.id.renderButton(box.current, {
        theme: 'filled_black', size: 'large', shape: 'pill', text: 'continue_with', locale: lang, width: Math.min(400, box.current.offsetWidth),
      })
      setReady(true)
    }
    start().catch(() => {}) // email login still works
    return () => { active = false }
  }, [navigate])

  return (
    <div className={ready ? 'mb-6 space-y-4' : ''}>
      {/* Google's frame is a light page: on a dark one the browser would paint it white */}
      <div ref={box} className='[color-scheme:light]' />
      <Notice>{error}</Notice>
      {ready && (
        <p className='flex items-center gap-3 text-muted before:h-px before:flex-1 before:bg-line after:h-px after:flex-1 after:bg-line'>{t('or with your email')}</p>
      )}
    </div>
  )
}

export default GoogleLogin
