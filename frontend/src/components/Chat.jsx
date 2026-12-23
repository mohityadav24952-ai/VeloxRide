import { useEffect, useRef, useState } from 'react'
import Notice from './Notice'
import { t } from '../utils/i18n'

const Chat = ({ chat, other, replies }) => {
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const list = useRef(null)
  const { messages, open } = chat

  useEffect(() => {
    if (open && list.current) list.current.scrollTop = list.current.scrollHeight
  }, [messages.length, open])

  const send = async body => {
    if (!body.trim() || busy) return
    setBusy(true)
    setError('')
    try {
      await chat.send(body)
      setText('')
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className='rounded-2xl border border-line bg-mist/30'>
      <button type='button' aria-expanded={open} onClick={() => chat.setOpen(!open)} className='flex w-full items-center gap-2.5 px-4 pb-2.5 pt-3 text-left font-bold'>
        <i className='ri-chat-3-line text-xl leading-6' aria-hidden='true' />
        <span className='flex-1'>{t('Message {name}', { name: other })}</span>
        {chat.unread > 0 && (
          <span className='rounded-full bg-btn text-btn-ink px-2.5 pt-0.5 text-sm'>{t('{count} new', { count: chat.unread })}</span>
        )}
        <i className={`${open ? 'ri-arrow-up-s-line' : 'ri-arrow-down-s-line'} text-xl leading-6`} aria-hidden='true' />
      </button>

      {open && (
        <div className='space-y-3 border-t border-line p-3'>
          <ol ref={list} className='max-h-52 space-y-2 overflow-y-auto' aria-live='polite' aria-label={t('Messages')}>
            {!messages.length && <li className='text-muted'>{t('No messages yet. {name} sees them right away.', { name: other })}</li>}
            {messages.map(message => {
              const mine = message.sender === chat.role
              return (
                <li key={message.id} className={`flex ${mine ? 'justify-end' : ''}`}>
                  <p className={`max-w-[85%] break-words rounded-2xl px-3.5 pb-1.5 pt-2 ${mine ? 'rounded-br-md bg-btn text-btn-ink' : 'rounded-bl-md bg-mist'}`}>
                    <span className='sr-only'>{mine ? t('You') : other}: </span>{message.body}
                  </p>
                </li>
              )
            })}
          </ol>
          <div className='flex flex-wrap gap-2'>
            {replies.map(reply => (
              <button key={reply} type='button' disabled={busy} onClick={() => send(reply)} className='rounded-full border border-line px-3 pb-1 pt-1.5 text-sm font-bold hover:bg-mist'>
                {reply}
              </button>
            ))}
          </div>
          <form className='flex gap-2' onSubmit={e => { e.preventDefault(); send(text) }}>
            <input aria-label={t('Message to {name}', { name: other })} className='field' maxLength={300} autoComplete='off' value={text} onChange={e => setText(e.target.value)} />
            <button aria-label={t('Send')} className='btn btn-primary w-auto' disabled={!text.trim() || busy}><i className='ri-send-plane-2-fill' aria-hidden='true' /></button>
          </form>
          <Notice>{error}</Notice>
        </div>
      )}
    </section>
  )
}

export default Chat
