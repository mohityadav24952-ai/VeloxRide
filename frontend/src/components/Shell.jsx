import { useEffect, useRef, useState } from 'react'
import { Link, NavLink } from 'react-router-dom'
import Logo from './Logo'
import ServerStatus from './ServerStatus'
import ThemeButton from './ThemeButton'
import { useSession } from './session'
import { t } from '../utils/i18n'

const NavIcon = ({ to, icon, label }) => (
  <NavLink to={to} title={label} aria-label={label}
    className={({ isActive }) => `grid h-10 w-10 place-items-center rounded-full text-xl transition-colors ${isActive ? 'bg-btn text-btn-ink' : 'text-muted hover:bg-mist hover:text-fg'}`}>
    <i className={icon} aria-hidden='true' />
  </NavLink>
)

export const TopBar = () => {
  const { role } = useSession()
  const base = role === 'captain' ? '/captain' : ''
  const home = role === 'captain' ? '/captain-home' : '/home'
  return (
    <header className='flex shrink-0 items-center justify-between border-b border-line/70 bg-panel px-4 py-2.5'>
      <Link to={home} aria-label={t('VeloxRide home')}><Logo className='text-[1.35rem]' /></Link>
      <nav className='flex items-center gap-1'>
        <ServerStatus />
        <NavIcon to={home} icon='ri-map-2-line' label={t('Map')} />
        <NavIcon to={`${base}/history`} icon='ri-history-line' label={t('Your rides')} />
        <NavIcon to={`${base}/profile`} icon='ri-user-line' label={t('Profile')} />
        <ThemeButton className='hover:bg-mist' />
      </nav>
    </header>
  )
}

// Stays in view at the bottom of the panel while the rest scrolls
export const ActionBar = ({ children }) => (
  <div className='sticky bottom-0 z-20 -mx-4 !-mb-6 border-t border-line bg-panel px-4 pb-4 pt-3 md:-mx-6 md:px-6'>{children}</div>
)

// How high the sheet may grow on phones. Wide screens ignore it.
const SHEET = { low: '116px', middle: '62dvh', high: 'calc(84dvh - 57px)' }
const LEVELS = Object.keys(SHEET)

// The map fills the screen. The panel floats over it on wide screens and is a
// sheet at the bottom on phones, to pull up or down. When `stage` changes, it starts at the top.
export const MapShell = ({ map, stage, header = <TopBar />, children }) => {
  const panel = useRef(null)
  const sheet = useRef(null)
  const drag = useRef(null)
  const [level, setLevel] = useState('middle')
  const [lastStage, setLastStage] = useState(stage)
  if (stage !== lastStage) {
    setLastStage(stage)
    setLevel('middle')
  }
  useEffect(() => {
    panel.current.scrollTop = 0
  }, [stage])

  const grab = e => {
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { y: e.clientY, height: sheet.current.offsetHeight, moved: false }
  }
  const pull = e => {
    if (!drag.current) return
    const up = drag.current.y - e.clientY
    if (Math.abs(up) > 6) drag.current.moved = true
    if (drag.current.moved) sheet.current.style.transition = 'none'
    if (drag.current.moved) sheet.current.style.setProperty('--sheet', `${Math.max(90, drag.current.height + up)}px`)
  }
  const drop = e => {
    if (!drag.current) return
    const up = drag.current.y - e.clientY
    const { moved } = drag.current
    drag.current = null
    sheet.current.style.transition = ''
    // Let React's value win again, also when the level stays the same
    sheet.current.style.setProperty('--sheet', SHEET[level])
    if (moved && Math.abs(up) > 40) step(up > 0 ? 1 : -1)
    else if (!moved) toggle()
  }
  const step = by => setLevel(LEVELS[Math.max(0, Math.min(LEVELS.length - 1, LEVELS.indexOf(level) + by))])
  const toggle = () => setLevel(level === 'middle' ? 'low' : 'middle')
  return (
  <div className='relative flex h-dvh flex-col overflow-hidden'>
    <div className='md:hidden'>{header}</div>
    <div className='relative min-h-[14dvh] flex-1 md:absolute md:inset-0'>{map}</div>
    <div ref={sheet} style={{ '--sheet': SHEET[level] }} className='sheet relative z-10 -mt-5 flex max-h-[var(--sheet)] flex-col overflow-hidden rounded-t-3xl border-t border-line bg-panel shadow-[0_-16px_50px_rgb(0_0_0/var(--shade))]
      md:m-5 md:max-h-[calc(100dvh-2.5rem)] md:w-[420px] md:rounded-[28px] md:border md:border-line/70 md:shadow-[0_40px_90px_-20px_rgb(var(--cast)/0.6)]'>
      <button type='button' aria-expanded={level !== 'low'} aria-label={t('Show more or less of the panel')}
        className='grid h-7 w-full shrink-0 cursor-grab touch-none place-items-center md:hidden'
        onPointerDown={grab} onPointerMove={pull} onPointerUp={drop} onPointerCancel={drop}
        onKeyDown={e => {
          if (e.key === 'ArrowUp') step(1)
          else if (e.key === 'ArrowDown') step(-1)
          else if (e.key === 'Enter' || e.key === ' ') toggle()
          else return
          e.preventDefault()
        }}>
        <span className='h-1.5 w-11 rounded-full bg-line' />
      </button>
      <div className='hidden md:block'>{header}</div>
      <main ref={panel} className='overflow-y-auto px-4 [scrollbar-width:thin] pt-1 md:px-6 md:pt-6'><div className='pb-6'>{children}</div></main>
    </div>
  </div>
  )
}

export const PageShell = ({ title, children }) => (
  <div className='min-h-dvh [background:var(--wash)]'>
    <TopBar />
    <main className='mx-auto max-w-2xl px-4 py-8'>
      <h1 className='mb-6 text-5xl'>{title}</h1>
      {children}
    </main>
  </div>
)
