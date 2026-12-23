import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api, clearToken, getToken } from '../utils/api'
import { t } from '../utils/i18n'
import { refresh, turnOff } from '../utils/push'
import { SessionContext } from './session'
import Loading from './Loading'
import { WakingScreen } from './ServerStatus'
import { useServer } from '../utils/server'

const RETRY_MS = 3000

// Loads the account behind the saved token, or sends the visitor to log in.
const RequireRole = ({ role, children }) => {
  const navigate = useNavigate()
  const [account, setAccount] = useState(null)
  const server = useServer()
  const loginPath = role === 'captain' ? '/captain-login' : '/login'

  useEffect(() => {
    if (!getToken(role)) {
      navigate(loginPath, { replace: true })
      return
    }

    let retry
    let active = true
    const load = () => api(role, 'GET', role === 'captain' ? '/captains/profile' : '/users/profile')
      .then(data => {
        if (!active) return
        setAccount(data)
        refresh(role).catch(() => {})
      })
      .catch(err => {
        if (!active) return
        if (err.status === 401) {
          clearToken(role)
          navigate(loginPath, { replace: true })
        } else {
          // Free servers sleep when idle. That is not a reason to log anyone out.
          retry = setTimeout(load, RETRY_MS)
        }
      })
    load()

    return () => {
      active = false
      clearTimeout(retry)
    }
  }, [role, loginPath, navigate])

  const session = useMemo(() => ({
    role,
    account,
    setAccount,
    logout: async () => {
      await turnOff(role).catch(() => {})
      await api(role, 'POST', role === 'captain' ? '/captains/logout' : '/users/logout').catch(() => {})
      clearToken(role)
      navigate(loginPath, { replace: true })
    },
  }), [role, account, loginPath, navigate])

  if (!account) {
    if (server.status === 'waking') return <WakingScreen since={server.since} />
    return <Loading text={server.status === 'offline' ? t('You are offline. Check your internet connection.') : undefined} />
  }
  return <SessionContext.Provider value={session}>{children}</SessionContext.Provider>
}

export default RequireRole
