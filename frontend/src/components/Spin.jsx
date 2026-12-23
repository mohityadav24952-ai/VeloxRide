import { useEffect, useRef, useState } from 'react'
import auto from '../assets/auto-spin.webp'
import car from '../assets/car-spin.webp'
import moto from '../assets/moto-spin.webp'
import { VEHICLES } from '../utils/format'
import { t } from '../utils/i18n'

const SHEETS = { auto, car, moto }
const COLUMNS = 6
const FRAMES = 36 // one picture every 10 degrees, from tools/vehicles
const PX_PER_FRAME = 13

const wrap = n => ((n % FRAMES) + FRAMES) % FRAMES

// A vehicle you can turn with a finger, the mouse or the arrow keys. `face` is where
// it stands by itself (0 to 35); it glides there when `face` changes.
const Spin = ({ type = 'auto', face = 0, className = '', still = false }) => {
  const canvas = useRef(null)
  const state = useRef({ at: 9, speed: 0, goal: face, held: false })
  const wake = useRef(() => {})
  const [frame, setFrame] = useState(0)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    state.current.goal = face
    wake.current()
  }, [face])

  useEffect(() => {
    const now = state.current
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
    let sheet, request, shown = -1, gone = false
    setReady(false)

    const draw = () => {
      const index = Math.round(wrap(now.at)) % FRAMES
      if (index === shown) return
      shown = index
      const [w, h] = [sheet.width / COLUMNS, sheet.height / (FRAMES / COLUMNS)]
      const ctx = canvas.current.getContext('2d')
      ctx.clearRect(0, 0, w, h)
      ctx.drawImage(sheet, (index % COLUMNS) * w, Math.floor(index / COLUMNS) * h, w, h, 0, 0, w, h)
      setFrame(index)
    }
    const step = () => {
      request = undefined
      if (!now.held) {
        if (now.goal !== null) { // glide to where it should stand, the short way round
          const way = wrap(now.goal - now.at + FRAMES / 2) - FRAMES / 2
          now.at += calm ? way : way * 0.085
          if (Math.abs(way) < 0.05) { now.at = now.goal; now.goal = null }
        } else { // roll on after a swipe
          now.at += now.speed
          now.speed *= 0.94
        }
      }
      draw()
      if (now.held || now.goal !== null || Math.abs(now.speed) > 0.02) wake.current()
    }
    wake.current = () => {
      if (sheet && !request) request = requestAnimationFrame(step)
    }

    // The pictures load when the vehicle is about to come into view
    const seen = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return
      seen.disconnect()
      const image = new Image()
      image.src = SHEETS[type]
      image.decode().then(() => {
        if (gone) return
        canvas.current.width = image.width / COLUMNS
        canvas.current.height = image.height / (FRAMES / COLUMNS)
        sheet = image
        setReady(true)
        wake.current()
      }).catch(() => {}) // the page works without the picture
    }, { rootMargin: '500px' })
    seen.observe(canvas.current)
    return () => {
      gone = true
      seen.disconnect()
      cancelAnimationFrame(request)
      wake.current = () => {}
    }
  }, [type])

  const hold = e => {
    e.currentTarget.setPointerCapture(e.pointerId)
    Object.assign(state.current, { held: true, goal: null, speed: 0, x: e.clientX })
  }
  const move = e => {
    const now = state.current
    if (!now.held) return
    now.speed = (now.x - e.clientX) / PX_PER_FRAME
    now.at += now.speed
    now.x = e.clientX
    wake.current()
  }
  const release = () => {
    state.current.held = false
    wake.current()
  }
  const onKeyDown = e => {
    const way = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key]
    if (!way) return
    e.preventDefault()
    Object.assign(state.current, { goal: wrap(Math.round(state.current.goal ?? state.current.at) + way * 2), speed: 0 })
    wake.current()
  }

  const picture = <canvas ref={canvas} width={640} height={400} className={`block h-auto w-full transition-opacity duration-500 ${ready ? 'opacity-100' : 'opacity-0'}`} />
  if (still) return <div className={className} aria-hidden='true'>{picture}</div>
  return (
    <div className={`cursor-grab touch-pan-y select-none rounded-3xl active:cursor-grabbing ${className}`} role='slider' tabIndex={0}
      aria-label={t('Turn the {vehicle}', { vehicle: VEHICLES[type].label })} aria-valuemin={0} aria-valuemax={350} aria-valuenow={frame * 10} aria-valuetext={`${frame * 10}°`}
      onPointerDown={hold} onPointerMove={move} onPointerUp={release} onPointerCancel={release} onKeyDown={onKeyDown}>
      {picture}
    </div>
  )
}

export default Spin
