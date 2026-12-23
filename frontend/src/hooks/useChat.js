import { useCallback, useEffect, useState } from 'react'
import { api } from '../utils/api'

const EMPTY = { rideId: null, messages: [], unread: 0 }

// Messages of the current ride. The page passes socket events to receive().
export default function useChat(role, ride) {
  const rideId = ['accepted', 'ongoing'].includes(ride?.status) ? ride.id : null
  const [chat, setChat] = useState(EMPTY)
  const [open, setOpenState] = useState(false)

  useEffect(() => {
    setChat(EMPTY)
    setOpenState(false)
    if (!rideId) return
    let active = true
    api(role, 'GET', `/rides/${rideId}/messages`)
      .then(messages => active && setChat({ rideId, messages, unread: 0 }))
      .catch(() => {})
    return () => { active = false }
  }, [role, rideId])

  const setOpen = useCallback(next => {
    setOpenState(next)
    if (next) setChat(old => ({ ...old, unread: 0 }))
  }, [])

  // Returns true when the message came from the other person
  const receive = message => {
    if (message.rideId !== rideId) return false
    const theirs = message.sender !== role
    setChat(old => (old.messages.some(m => m.id === message.id) ? old : {
      rideId,
      messages: [...old.messages, message],
      unread: theirs && !open ? old.unread + 1 : old.unread,
    }))
    return theirs
  }

  const send = async body => receive(await api(role, 'POST', `/rides/${rideId}/messages`, { body }))

  return { role, messages: chat.messages, unread: chat.unread, open, setOpen, receive, send }
}
