import { useSyncExternalStore } from 'react'
import { BASE_URL } from './api'

// Is the server up? Free servers sleep when nobody visits and need up to a minute to start.
// 'checking' for the first moments, then 'online', 'waking' or 'offline' (this device has no internet).
const RETRY_MS = 3000
const CHECK_MS = 45000
const SLOW_MS = 2000 // a server that is awake answers faster than this
const GIVE_UP_MS = 70000

let state = { status: 'checking', since: Date.now() }
const listeners = new Set()
let timer, running = false

const set = status => {
  if (status === state.status) return
  state = { status, since: Date.now() }
  listeners.forEach(listener => listener())
}

async function check() {
  if (running) return
  clearTimeout(timer)
  if (!navigator.onLine) return set('offline')
  running = true
  const slow = setTimeout(() => set('waking'), SLOW_MS)
  let up = false
  try {
    const response = await fetch(`${BASE_URL}/health`, { cache: 'no-store', signal: AbortSignal.timeout(GIVE_UP_MS) })
    // While it starts, the host may answer with a page of its own
    up = response.ok && (await response.json()).status === 'ok'
  } catch { /* not up yet */ }
  clearTimeout(slow)
  running = false
  if (navigator.onLine) set(up ? 'online' : 'waking')
  else set('offline')
  if (listeners.size) timer = setTimeout(next, up ? CHECK_MS : RETRY_MS)
}
// A tab in the background asks nothing, so it does not keep the server awake
const next = () => { if (!document.hidden) check() }

const subscribe = listener => {
  if (!listeners.size) {
    addEventListener('online', check)
    addEventListener('offline', check)
    document.addEventListener('visibilitychange', next)
    check()
  }
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
    if (listeners.size) return
    clearTimeout(timer)
    removeEventListener('online', check)
    removeEventListener('offline', check)
    document.removeEventListener('visibilitychange', next)
  }
}

export const useServer = () => useSyncExternalStore(subscribe, () => state)
