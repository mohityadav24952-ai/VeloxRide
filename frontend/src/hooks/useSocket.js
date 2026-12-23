import { useEffect, useRef, useState } from 'react'
import { io } from 'socket.io-client'
import { BASE_URL, getToken } from '../utils/api'

// Opens one authenticated connection while the page is mounted.
// `handlers` maps event names to functions. "connect" also fires after every
// reconnect, so pages use it to catch up on anything they missed.
export default function useSocket(role, handlers) {
  const latest = useRef(handlers)
  const socketRef = useRef(null)
  const [connected, setConnected] = useState(false)

  useEffect(() => {
    latest.current = handlers
  })

  useEffect(() => {
    // A function, so a reconnect always sends the current token
    const socket = io(BASE_URL || undefined, { auth: send => send({ token: getToken(role), role }) })
    socketRef.current = socket
    socket.on('connect', () => {
      setConnected(true)
      latest.current.connect?.()
    })
    socket.on('disconnect', () => setConnected(false))
    socket.onAny((name, data) => latest.current[name]?.(data))
    return () => socket.disconnect()
  }, [role])

  return { socketRef, connected }
}
