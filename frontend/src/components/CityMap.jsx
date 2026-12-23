import { useEffect, useRef } from 'react'
import { getTheme, onTheme } from '../utils/theme'

// Dehradun after sunset or on a clear morning, seen from the south. Landscape.jsx
// draws the sky and the hills behind it, this is the ground up to the horizon.
// The streets are real (OpenStreetMap, see README); traffic, houses and trees are not.
// Two canvases: the city is painted once per size and theme, only the lights are redrawn.
const FRAME_MS = 1000 / 30
const DISTANCE = 2600 // camera to the centre of town, in map units of 5 m
const FAR_Z = 4100
const NEAR_Z = 1500
const TURN = -0.16
const COS = Math.cos(TURN)
const SIN = Math.sin(TURN)
const DRIVE_MS = 6500
const HOLD_MS = 2200

// Roads are painted in layers, each [colour, width, strength]
const LOOKS = {
  night: {
    ground: ['rgb(29 33 71 / 0)', '#151c40', '#0a1429', '#07111f'], haze: '255 130 80', hazeStrength: 0.2,
    small: [['#4579b4', 0.9, 0.5]], mid: [['#e58a5b', 5, 0.08], ['#e58a5b', 1.2, 0.7]], big: [['#ff9d2e', 10, 0.12], ['#ffc267', 1.9, 0.85]], glow: true,
    walls: ['#1c2c4d', '#101b33'], roofs: ['#263a61', '#22345a', '#2d3f66', '#1f3055'], windows: ['#ffd27a', '#ffb65a', '#ffe7b8'], shadow: 'rgb(2 6 16 / 0.45)',
    leaves: ['#0c2530', '#163a3c'],
    cars: [[5, 0.16], [1.7, 0.95]], coming: ['255 240 205'], going: ['255 70 50'],
    route: [['rgb(9 13 32 / 0.8)', 9], ['rgb(255 150 130 / 0.42)', 3.5]], driven: [['rgb(255 120 110 / 0.18)', 20], ['rgb(255 130 116 / 0.4)', 10], ['#ffc4b2', 4.5]],
    pin: ['#fff', '#12162f'], end: ['#ffb09a', '#12162f'],
  },
  day: {
    ground: ['rgb(190 214 188 / 0)', '#a3c59a', '#9cc383', '#b9d59c'], haze: '255 244 205', hazeStrength: 0.35,
    small: [['#8fa878', 2, 0.4], ['#f4f1e4', 1.3, 0.95]], mid: [['#6f8f62', 5, 0.35], ['#fbf8ee', 3.8, 1], ['#8e9aa6', 2.6, 1]],
    big: [['#5f8055', 8, 0.35], ['#fffdf6', 5.8, 1], ['#667381', 4.5, 1]], line: '#ffd970',
    walls: ['#fff6e6', '#b9c0cf'], roofs: ['#f7f1e6', '#e6e0d6', '#d98a5e', '#f1d59b', '#cfd9e2', '#e9b9a2'], shadow: 'rgb(28 52 48 / 0.26)',
    leaves: ['#3c7a45', '#6cab57'],
    cars: [[2.6, 1]], coming: ['255 255 255', '255 198 10', '38 110 190'], going: ['222 56 44', '255 255 255', '40 52 66'],
    route: [['rgb(255 255 255 / 0.95)', 11], ['rgb(179 38 79 / 0.5)', 4]], driven: [['rgb(190 40 90 / 0.22)', 20], ['#fff', 10], ['#b3264f', 5.5]],
    pin: ['#161b3a', '#fff'], end: ['#a6244e', '#fff'],
  },
}

const decode = line => {
  const points = [[line[0], line[1]]]
  for (let i = 2; i < line.length; i += 2) {
    const [x, y] = points.at(-1)
    points.push([x + line[i], y + line[i + 1]])
  }
  return points
}

const getCamera = (w, h) => {
  const wide = w >= 900
  const unit = (wide ? 0.44 : 0.92) * w / 2000
  const centre = (wide ? 0.715 : 0.5) * w
  const [far, near] = wide ? [0.47, 1.03] : [0.74, 1.0] // far: height of .hero-landscape in index.css
  const lens = (near - far) / (1 / NEAR_Z - 1 / FAR_Z)
  const horizon = near - lens / NEAR_Z
  return {
    farLine: far * h,
    unit,
    depth: ([x, y]) => DISTANCE - ((x - 90) * SIN + (y + 150) * COS),
    project: ([x, y]) => {
      const dx = x - 90
      const dy = y + 150
      const z = Math.max(900, DISTANCE - (dx * SIN + dy * COS))
      const k = DISTANCE / z
      return [centre + (dx * COS - dy * SIN) * unit * k, (horizon + lens / z) * h, k]
    },
  }
}

// Projected points plus the distance along the road at each one
const makePath = (points, project) => {
  let length = 0
  return points.map((point, i) => {
    if (i) length += Math.hypot(point[0] - points[i - 1][0], point[1] - points[i - 1][1])
    return [...project(point), length]
  })
}

const pointAt = (path, distance) => {
  let i = 1
  while (i < path.length - 1 && path[i][3] < distance) i++
  const [a, b] = [path[i - 1], path[i]]
  const t = Math.min(1, Math.max(0, (distance - a[3]) / (b[3] - a[3] || 1)))
  return { index: i, x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t, k: a[2] + (b[2] - a[2]) * t, angle: Math.atan2(b[1] - a[1], b[0] - a[0]) }
}

const trace = (ctx, path, end = path.length) => {
  ctx.beginPath()
  ctx.moveTo(path[0][0], path[0][1])
  for (let i = 1; i < end; i++) ctx.lineTo(path[i][0], path[i][1])
}

// Always the same "random" numbers, so the city looks the same after a resize
const seeded = seed => () => {
  seed = (seed * 16807) % 2147483647
  return seed / 2147483647
}

// Blocks along the streets and trees in between. Worked out once, on the map itself:
// a grid of 4-unit cells remembers which ground is taken.
const CELL = 4
const [LEFT, TOP, COLS, ROWS] = [-1400, -1250, 640, 640]
const plan = city => {
  const random = seeded(5)
  const taken = new Uint8Array(COLS * ROWS)
  const visit = (x, y, reach, check) => {
    const [cx, cy, n] = [Math.round((x - LEFT) / CELL), Math.round((y - TOP) / CELL), Math.ceil(reach / CELL)]
    for (let j = cy - n; j <= cy + n; j++) for (let i = cx - n; i <= cx + n; i++) if (i >= 0 && j >= 0 && i < COLS && j < ROWS && check(j * COLS + i)) return true
    return false
  }
  const take = (x, y, reach) => visit(x, y, reach, cell => { taken[cell] = 1 })
  const isTaken = (x, y, reach) => visit(x, y, reach, cell => taken[cell])
  const along = (points, step, place) => {
    for (let i = 1; i < points.length; i++) {
      const [[ax, ay], [bx, by]] = [points[i - 1], points[i]]
      const length = Math.hypot(bx - ax, by - ay)
      for (let d = step / 2; d < length; d += step) place(ax + (bx - ax) * d / length, ay + (by - ay) * d / length, (bx - ax) / length, (by - ay) / length)
    }
  }
  for (const road of city.big) along(road, 6, (x, y) => take(x, y, 13))
  for (const road of city.mid) along(road, 6, (x, y) => take(x, y, 8))

  const things = []
  const build = (gap, tall) => (x, y, ux, uy) => {
    for (const side of [-1, 1]) {
      const [long, deep] = [8 + random() * 6, 6 + random() * 4] // half sizes
      const off = (gap + deep) * side
      const [cx, cy] = [x - uy * off, y + ux * off]
      if (random() < 0.12 || isTaken(cx, cy, Math.max(long, deep) * 0.8)) continue
      take(cx, cy, Math.max(long, deep) * 0.8)
      const centre = Math.max(0, 1 - Math.hypot(cx - 80, cy + 120) / 700)
      things.push({
        at: [cx, cy], height: 9 + random() * 11 + centre * random() * tall, pick: random(),
        corners: [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [cx + ux * long * a - uy * deep * b, cy + uy * long * a + ux * deep * b]),
      })
    }
  }
  for (const road of city.mid) along(road, 26, build(11, 46))
  for (const road of city.small) along(road, 25, build(5, 26))
  // Woods: clumps of trees where nobody built
  for (let i = 0; i < 260; i++) {
    const [x, y, spread] = [LEFT + 100 + random() * 2350, TOP + 60 + random() * 2350, 20 + random() * 70]
    for (let n = 0; n < 9; n++) {
      const tree = [x + (random() + random() - 1) * spread, y + (random() + random() - 1) * spread]
      if (!isTaken(...tree, 5)) things.push({ at: tree, tree: 5 + random() * 5, pick: random() })
    }
  }
  return things
}

const paintThing = (ctx, thing, { project, unit }, look) => {
  const [x, y, k] = project(thing.at)
  const size = unit * k
  if (thing.tree) {
    const radius = thing.tree * size
    ctx.fillStyle = look.shadow
    ctx.beginPath()
    ctx.ellipse(x - radius * 0.8, y, radius * 1.3, radius * 0.5, 0, 0, 7)
    ctx.fill()
    for (const [part, shift, color] of [[1, 0, look.leaves[0]], [0.62, 0.28, look.leaves[1]]]) {
      ctx.fillStyle = color
      ctx.beginPath()
      ctx.arc(x + radius * shift, y - radius * (0.9 + shift), radius * part, 0, 7)
      ctx.fill()
    }
    return
  }
  const rise = thing.height * size
  let base = thing.corners.map(project)
  const turn = base.reduce((sum, a, i) => { const b = base[(i + 1) % 4]; return sum + a[0] * b[1] - b[0] * a[1] }, 0)
  if (turn < 0) base = base.reverse()
  const shape = (points, color) => {
    ctx.fillStyle = color
    ctx.beginPath()
    points.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)))
    ctx.fill()
  }
  // The light comes from the right, so the shadow falls to the left
  shape(base.map(([px, py]) => [px - rise * 0.75, py + rise * 0.08]), look.shadow)
  base.forEach((a, i) => {
    const b = base[(i + 1) % 4]
    if (b[0] >= a[0]) return // this wall faces away
    shape([a, b, [b[0], b[1] - rise], [a[0], a[1] - rise]], a[1] < b[1] ? look.walls[0] : look.walls[1])
    if (!look.windows || rise < 3) return
    const [across, up] = [Math.max(1, Math.round((a[0] - b[0]) / 3)), Math.max(1, Math.round(rise / 3.4))]
    for (let u = 0; u < across; u++) for (let v = 0; v < up; v++) {
      const chance = Math.abs(Math.sin((thing.pick * 997 + u * 12.9 + v * 78.2 + i * 37.7) * 43.7))
      if (chance < 0.52) continue
      const [side, level] = [(u + 0.5) / across, (v + 0.55) / up]
      ctx.fillStyle = look.windows[Math.floor(chance * 97) % 3]
      ctx.globalAlpha = 0.35 + chance * 0.55
      ctx.fillRect(b[0] + (a[0] - b[0]) * side - 0.55, b[1] + (a[1] - b[1]) * side - rise * level - 0.6, 1.1, 1.2)
      ctx.globalAlpha = 1
    }
  })
  shape(base.map(([px, py]) => [px, py - rise]), look.roofs[Math.floor(thing.pick * look.roofs.length)])
}

const paintCity = (ctx, w, h, camera, roads, things, look) => {
  const { farLine } = camera
  ctx.clearRect(0, 0, w, h)
  // The ground fades in over the foot of the hills
  const start = farLine - h * 0.07
  const ground = ctx.createLinearGradient(0, start, 0, h)
  const solid = (farLine - start) / (h - start)
  ;[0, solid, 0.5, 1].forEach((at, i) => ground.addColorStop(at, look.ground[i]))
  ctx.fillStyle = ground
  ctx.fillRect(0, start, w, h)

  // Fields and woods: large soft patches
  const random = seeded(9)
  for (let i = 0; i < 70; i++) {
    const [x, y, k] = camera.project([-1300 + random() * 2500, -1100 + random() * 2300])
    const size = (60 + random() * 170) * camera.unit * k
    ctx.fillStyle = random() > 0.5 ? look.leaves[0] : look.leaves[1]
    ctx.globalAlpha = 0.05 + random() * 0.09
    ctx.beginPath()
    ctx.ellipse(x, y, size * 1.5, size * 0.4, 0, 0, 7)
    ctx.fill()
  }
  ctx.globalAlpha = 1

  // The glow a lit town leaves in the air, or sunlight on it
  const [x, y] = camera.project([80, -120])
  const haze = ctx.createRadialGradient(x, y, 0, x, y, w * 0.45)
  haze.addColorStop(0, `rgb(${look.haze} / ${look.hazeStrength})`)
  haze.addColorStop(1, `rgb(${look.haze} / 0)`)
  ctx.save()
  ctx.setTransform(ctx.getTransform().scale(1, 0.5).translate(0, y))
  ctx.fillStyle = haze
  ctx.fillRect(0, y - w * 0.4, w, w * 2)
  ctx.restore()

  ctx.lineCap = ctx.lineJoin = 'round'
  const draw = (paths, layers) => layers.forEach(([color, width, strength]) => {
    ctx.strokeStyle = color
    for (const path of paths) {
      const k = path[path.length >> 1][2]
      ctx.globalAlpha = Math.min(1, Math.max(0.05, (k - 0.5) * 1.5)) * strength
      ctx.lineWidth = width * k * k
      trace(ctx, path)
      ctx.stroke()
    }
  })
  draw(roads.small, look.small)
  if (look.glow) ctx.globalCompositeOperation = 'lighter'
  draw(roads.mid, look.mid)
  draw(roads.big, look.big)
  ctx.globalCompositeOperation = 'source-over'
  if (look.line) {
    ctx.lineCap = 'butt'
    ctx.setLineDash([5, 5])
    draw(roads.big, [[look.line, 0.55, 0.9]])
    ctx.setLineDash([])
  }
  ctx.globalAlpha = 1

  for (const thing of [...things].sort((a, b) => camera.depth(b.at) - camera.depth(a.at))) paintThing(ctx, thing, camera, look)

  if (look.glow) {
    // Street lamps
    ctx.globalCompositeOperation = 'lighter'
    ctx.fillStyle = '#ffe2a6'
    for (const path of [...roads.big, ...roads.mid]) {
      for (let d = 12; d < path.at(-1)[3]; d += 26) {
        const p = pointAt(path, d)
        ctx.globalAlpha = Math.min(0.9, Math.max(0, p.k - 0.55))
        ctx.beginPath()
        ctx.arc(p.x, p.y, 0.95 * p.k, 0, 7)
        ctx.fill()
      }
    }
    ctx.globalCompositeOperation = 'source-over'
  }
  ctx.globalAlpha = 1
}

const drawPin = (ctx, [x, y], label, w, [color, text]) => {
  ctx.strokeStyle = color
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.moveTo(x, y)
  ctx.lineTo(x, y - 34)
  ctx.stroke()
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.ellipse(x, y, 5, 3, 0, 0, 7)
  ctx.fill()
  ctx.font = '700 15px "Overpass Variable", sans-serif'
  const width = ctx.measureText(label).width + 22
  const left = Math.min(w - width - 8, Math.max(8, x - width / 2))
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.roundRect(left, y - 62, width, 29, 9)
  ctx.fill()
  ctx.fillStyle = text
  ctx.fillText(label, left + 11, y - 42)
}

const drawCab = (ctx, { x, y, k, angle }, look) => {
  const size = Math.max(0.8, k)
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(size, size * 0.72)
  ctx.rotate(angle)
  ctx.globalAlpha = look.glow ? 1 : 0 // headlamp
  const beam = ctx.createRadialGradient(8, 0, 2, 8, 0, 95)
  beam.addColorStop(0, 'rgb(255 244 200 / 0.75)')
  beam.addColorStop(1, 'rgb(255 244 200 / 0)')
  ctx.fillStyle = beam
  ctx.beginPath()
  ctx.moveTo(16, -6)
  ctx.lineTo(108, -32)
  ctx.lineTo(108, 32)
  ctx.lineTo(16, 6)
  ctx.fill()
  ctx.globalAlpha = 1
  const shape = (color, x0, y0, width, height, radius) => {
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.roundRect(x0, y0, width, height, radius)
    ctx.fill()
  }
  // A white cab from above: body, green stripes, dark glass, roof and its sign
  ctx.shadowColor = 'rgb(4 8 30 / 0.55)'
  ctx.shadowBlur = 7
  shape('#f7f8fc', -20, -9.5, 40, 19, [6, 8, 8, 6])
  ctx.shadowBlur = 0
  shape('#15803d', -13, -9.5, 24, 1.8, 0)
  shape('#15803d', -13, 7.7, 24, 1.8, 0)
  shape('#1b2440', -14, -7, 25, 14, 5)
  shape('#fff', -9, -6.4, 13, 12.8, 3)
  shape('#ffb020', -4, -3.6, 3.4, 7.2, 1)
  shape('#ff4d4d', -20, -8, 1.8, 4, 0.5)
  shape('#ff4d4d', -20, 4, 1.8, 4, 0.5)
  ctx.restore()
}

const CityMap = ({ route, from, to, className = '' }) => {
  const box = useRef(null)
  const base = useRef(null)
  const lights = useRef(null)
  const trip = useRef(null)
  const redraw = useRef(null)

  useEffect(() => {
    trip.current = { route, from, to, start: null }
    redraw.current?.()
  }, [route, from, to])

  useEffect(() => {
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    const ctx = lights.current.getContext('2d')
    let city, routes, roads, cars, camera, w, h, frame, things, look = LOOKS[getTheme()], last = 0, visible = true, gone = false

    const layout = () => {
      const rect = box.current.getBoundingClientRect()
      if (!city || !rect.width || (rect.width === w && rect.height === h)) return
      w = rect.width
      h = rect.height
      const ratio = Math.min(1.5, window.devicePixelRatio || 1)
      for (const canvas of [base.current, lights.current]) {
        canvas.width = w * ratio
        canvas.height = h * ratio
        canvas.getContext('2d').setTransform(ratio, 0, 0, ratio, 0, 0)
      }
      camera = getCamera(w, h)
      const build = list => list.map(points => makePath(points, camera.project)).filter(path => path.length > 1)
      roads = { big: build(city.big), mid: build(city.mid), small: build(city.small) }
      routes = Object.fromEntries(Object.entries(city.routes).map(([name, points]) => [name, makePath(points, camera.project)]))
      paintCity(base.current.getContext('2d'), w, h, camera, roads, things, look)

      const random = seeded(11)
      const streets = [...roads.big, ...roads.mid].filter(path => path.at(-1)[3] > 45)
      cars = Array.from({ length: w < 900 ? 60 : 120 }, () => ({
        path: streets[Math.floor(random() * streets.length)], at: random(), speed: 12 + random() * 14, away: random() > 0.5, paint: Math.floor(random() * 3),
      }))
      base.current.classList.add('city-on')
      draw(performance.now())
    }

    const drawCars = now => {
      if (look.glow) ctx.globalCompositeOperation = 'lighter'
      for (const { path, at, speed, away, paint } of cars) {
        const length = path.at(-1)[3]
        const done = (at * length + now / 1000 * speed) % length
        const p = pointAt(path, away ? length - done : done)
        if (p.k < 0.62) continue
        const tail = (away ? 1 : -1) * (look.glow ? 7 : 4) * p.k
        const colors = away ? look.going : look.coming
        const color = colors[paint % colors.length]
        for (const [width, alpha] of look.cars) {
          ctx.strokeStyle = `rgb(${color} / ${alpha})`
          ctx.lineWidth = width * p.k
          ctx.beginPath()
          ctx.moveTo(p.x, p.y)
          ctx.lineTo(p.x + Math.cos(p.angle) * tail, p.y + Math.sin(p.angle) * tail)
          ctx.stroke()
        }
      }
      ctx.globalCompositeOperation = 'source-over'
    }

    const drawTrip = now => {
      const path = routes[trip.current.route]
      trip.current.start ??= now + 700
      const time = Math.max(0, now - trip.current.start) % (DRIVE_MS + HOLD_MS)
      const t = still ? 0.62 : Math.min(1, time / DRIVE_MS)
      const eased = t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2
      const cab = pointAt(path, path.at(-1)[3] * eased)

      const stroke = (end, layers) => layers.forEach(([color, width]) => {
        ctx.strokeStyle = color
        ctx.lineWidth = width
        trace(ctx, path, end)
        if (end) ctx.lineTo(cab.x, cab.y)
        ctx.stroke()
      })
      stroke(undefined, look.route)
      stroke(cab.index, look.driven)
      drawPin(ctx, path[0], trip.current.from, w, look.pin)
      drawPin(ctx, path.at(-1), trip.current.to, w, look.end)
      drawCab(ctx, cab, look)
    }

    const draw = now => {
      if (!camera) return
      ctx.clearRect(0, 0, w, h)
      ctx.lineCap = ctx.lineJoin = 'round'
      drawCars(now)
      drawTrip(now)
    }

    const loop = now => {
      frame = requestAnimationFrame(loop)
      if (now - last < FRAME_MS - 2) return
      last = now
      draw(now)
    }
    const run = () => {
      cancelAnimationFrame(frame)
      if (visible && !document.hidden && !still) frame = requestAnimationFrame(loop)
    }
    redraw.current = () => still && draw(performance.now())

    const offTheme = onTheme(() => {
      look = LOOKS[getTheme()]
      if (!camera) return
      paintCity(base.current.getContext('2d'), w, h, camera, roads, things, look)
      draw(performance.now())
    })
    const seen = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
      run()
    })
    const sized = new ResizeObserver(layout)
    import('../data/dehradun.json').then(({ default: data }) => {
      if (gone) return
      const open = list => list.map(decode)
      city = {
        big: open(data.big), mid: open(data.mid), small: open(data.small),
        routes: Object.fromEntries(Object.entries(data.routes).map(([name, line]) => [name, decode(line)])),
      }
      things = plan(city)
      layout()
      sized.observe(box.current)
      seen.observe(box.current)
      document.addEventListener('visibilitychange', run)
    }).catch(() => {}) // the page works without the picture

    return () => {
      gone = true
      cancelAnimationFrame(frame)
      offTheme()
      seen.disconnect()
      sized.disconnect()
      document.removeEventListener('visibilitychange', run)
    }
  }, [])

  return (
    <div ref={box} aria-hidden='true' className={`pointer-events-none ${className}`}>
      <canvas ref={base} className='city absolute inset-0 h-full w-full' />
      <canvas ref={lights} className='absolute inset-0 h-full w-full' />
    </div>
  )
}

export default CityMap
