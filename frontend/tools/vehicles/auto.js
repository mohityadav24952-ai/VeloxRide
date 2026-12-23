// A three-wheeled auto-rickshaw. x = forward, y = up, z = towards the kerb. Metres.
import * as THREE from 'three'
import { M, box, curve, extrude, label, lerp, pow, skin, smooth, tube, weave, wheel } from './kit.js'

const LENGTH = 0.9 // the shape was drawn a little long
const R = 0.235 // wheel radius
const WHEELS = { front: [1.02, R, 0], rearNear: [-0.93, R, 0.53], rearFar: [-0.93, R, -0.53] }

export default function build() {
  const body = new THREE.Group()
  const add = (...m) => body.add(...m)

  // ---- Rear body: block under the bench with open wheel arches, then thin side panels
  const arch = 0.295, wx = WHEELS.rearNear[0]
  const block = new THREE.Shape()
  block.moveTo(-0.32, 0.27); block.lineTo(-0.30, 0.50); block.quadraticCurveTo(-0.30, 0.54, -0.34, 0.54)
  block.lineTo(-1.36, 0.54); block.quadraticCurveTo(-1.42, 0.54, -1.42, 0.47); block.lineTo(-1.40, 0.32); block.quadraticCurveTo(-1.39, 0.27, -1.34, 0.27)
  block.lineTo(wx - arch, 0.27); block.absarc(wx, R + 0.02, arch, Math.PI, 0, true); block.lineTo(-0.32, 0.27)
  add(extrude(block, 0.80, 0.015, M.dark, -0.40))
  const side = new THREE.Shape()
  side.moveTo(-0.30, 0.27); side.lineTo(-0.27, 0.62); side.quadraticCurveTo(-0.27, 0.76, -0.42, 0.79)
  side.lineTo(-0.78, 0.90); side.lineTo(-1.36, 0.90); side.quadraticCurveTo(-1.44, 0.90, -1.445, 0.80); side.lineTo(-1.42, 0.34)
  side.quadraticCurveTo(-1.41, 0.27, -1.34, 0.27); side.lineTo(wx - arch, 0.27); side.absarc(wx, R + 0.02, arch, Math.PI, 0, true); side.lineTo(-0.30, 0.27)
  for (const s of [1, -1]) {
    add(extrude(side, 0.075, 0.02, M.green, s > 0 ? 0.565 : -0.64))
    // Rolled lip around the wheel arch
    add(tube(Array.from({ length: 13 }, (_, i) => { const a = Math.PI * (1 - i / 12) ; return [wx + (arch - 0.005) * Math.cos(a), R + 0.02 + (arch - 0.005) * Math.sin(a), s * 0.642] }), 0.013, M.green))
    // Yellow band and a chrome strip above it
    add(box(0.25, 0.085, 0.012, 0.005, M.yellow, -0.435, 0.415, s * 0.641), box(0.17, 0.085, 0.012, 0.005, M.yellow, -1.325, 0.415, s * 0.641))
    add(tube([[-0.31, 0.655, s * 0.644], [-1.43, 0.655, s * 0.644]], 0.008, M.chrome))
    add(tube([[-0.29, 0.785, s * 0.603], [-0.42, 0.812, s * 0.603], [-0.80, 0.922, s * 0.603], [-1.38, 0.922, s * 0.603]], 0.016, M.black))
  }
  add(box(0.05, 0.62, 1.22, 0.02, M.green, -1.42, 0.59, 0))
  const name = new THREE.Mesh(new THREE.PlaneGeometry(0.60, 0.135), label('VeloxRide', { font: '900 190px Archivo, Arial Black, Arial', color: '#ffc60a' }))
  name.position.set(-0.93, 0.745, 0.643)
  add(name)

  // ---- Floor with a yellow sill
  add(box(1.36, 0.07, 1.20, 0.025, M.green, 0.32, 0.30, 0), box(1.22, 0.02, 1.10, 0.008, M.rubber, 0.25, 0.342, 0))
  for (const s of [1, -1]) add(box(0.98, 0.022, 0.03, 0.01, M.chrome, 0.20, 0.337, s * 0.600))

  // ---- Front cowl: rounded in plan, pulled in at the bottom and leaning back at the top
  const front = curve([[0.27, 1.15], [0.40, 1.31], [0.58, 1.365], [0.78, 1.30], [1.03, 1.06]])
  const half = curve([[0.27, 0.40], [0.40, 0.52], [0.62, 0.595], [1.03, 0.605]])
  const cowl = (inset, material, from = 0.27, to = 1.03, back = 0.70) => {
    const rows = []
    for (let i = 0; i <= 60; i++) {
      const y = lerp(from, to, i / 60), row = []
      for (let j = 0; j <= 80; j++) {
        const a = -Math.PI / 2 + Math.PI * j / 80
        row.push([back + (front(y) - inset - back) * Math.abs(Math.cos(a)) ** 0.62, y, (half(y) - inset) * pow(Math.sin(a), 0.70)])
      }
      rows.push(row)
    }
    return skin(rows, material)
  }
  add(cowl(0, M.green), cowl(0.03, M.dark, 0.28, 1.02))
  add(cowl(-0.007, M.yellow, 0.372, 0.457)) // the band runs around the nose
  // Dash closes the top of the cowl
  const lid = []
  for (let i = 0; i <= 8; i++) {
    const k = i / 8, row = []
    for (let j = 0; j <= 80; j++) { const a = -Math.PI / 2 + Math.PI * j / 80; row.push([0.70 + (1.06 - 0.70) * (1 - k) * Math.abs(Math.cos(a)) ** 0.62, 1.03 + 0.012 * Math.sin(k * Math.PI), 0.605 * pow(Math.sin(a), 0.70) * (1 - k * 0.02)]) }
    lid.push(row)
  }
  add(skin(lid, M.black))
  const on = (y, z) => { // x on the cowl surface for a height and side position
    const s = Math.min(1, Math.abs(z) / half(y)) ** (1 / 0.70), c = Math.sqrt(1 - s * s)
    return 0.70 + (front(y) - 0.70) * c ** 0.62
  }

  // Headlamp
  const lampX = on(0.70, 0) - 0.02
  const shell = new THREE.Mesh(new THREE.SphereGeometry(0.128, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2), M.green)
  shell.rotation.z = Math.PI / 2; shell.scale.y = 0.8; shell.position.set(lampX + 0.05, 0.70, 0)
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.118, 0.017, 20, 72), M.chrome)
  ring.rotation.y = Math.PI / 2; ring.position.set(lampX + 0.055, 0.70, 0)
  const lens = new THREE.Mesh(new THREE.SphereGeometry(0.115, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2), M.lamp)
  lens.rotation.z = -Math.PI / 2; lens.scale.y = 0.34; lens.position.set(lampX + 0.052, 0.70, 0)
  add(shell, ring, lens)
  for (const s of [1, -1]) {
    const z = s * 0.36, y = 0.72, x = on(y, z)
    const amber = new THREE.Mesh(new THREE.SphereGeometry(0.042, 32, 20), M.amber)
    amber.scale.set(0.55, 0.8, 1.25); amber.position.set(x + 0.008, y, z); amber.rotation.y = -s * 0.55
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.046, 0.007, 12, 48), M.chrome)
    rim.scale.set(1.2, 0.82, 1); rim.position.set(x + 0.003, y, z); rim.rotation.y = Math.PI / 2 - s * 0.55
    add(amber, rim)
  }
  // Plate and badge
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.40, 0.095), label('UK07 TA 4521', { h: 244, font: '800 116px Overpass, Arial', color: '#0a0a0a', background: '#ffc60a', border: '#0a0a0a' }))
  plate.rotation.y = Math.PI / 2; plate.position.set(front(0.50) + 0.022, 0.505, 0)
  const holder = box(0.012, 0.115, 0.42, 0.005, M.black, front(0.50) + 0.012, 0.505, 0)
  add(holder, plate)
  // Bumper guard
  add(tube([[1.10, 0.33, 0.50], [1.36, 0.33, 0.38], [1.43, 0.335, 0], [1.36, 0.33, -0.38], [1.10, 0.33, -0.50]], 0.018, M.chrome))
  add(tube([[1.41, 0.335, 0.17], [1.42, 0.42, 0.15], [1.40, 0.455, 0.12]], 0.011, M.chrome), tube([[1.41, 0.335, -0.17], [1.42, 0.42, -0.15], [1.40, 0.455, -0.12]], 0.011, M.chrome))
  // Grille slots
  for (let i = 0; i < 3; i++) { const y = 0.875 + i * 0.03; add(tube([[on(y, 0.14) + 0.002, y, 0.14], [on(y, 0) + 0.002, y, 0], [on(y, 0.14) + 0.002, y, -0.14]], 0.006, M.dark)) }

  // ---- Windscreen
  const wy = [1.045, 1.63], wxs = [1.035, 0.77], wz = [0.575, 0.535]
  const point = (u, v, out = 0) => { const y = lerp(...wy, v), z = lerp(...wz, v) * u; return [lerp(...wxs, v) + 0.045 * (1 - u * u) + out, y, z] }
  add(skin(Array.from({ length: 17 }, (_, i) => Array.from({ length: 33 }, (_, j) => point(-1 + j / 16, i / 16))), M.glass))
  const frame = []
  for (let i = 0; i <= 12; i++) frame.push(point(-1 + i / 6, 0))
  for (let i = 1; i <= 8; i++) frame.push(point(1, i / 8))
  for (let i = 1; i <= 12; i++) frame.push(point(1 - i / 6, 1))
  for (let i = 1; i < 8; i++) frame.push(point(-1, 1 - i / 8))
  add(tube(frame, 0.02, M.black, true, 0.2))
  add(tube([point(-0.12, 0.01, 0.02), point(-0.30, 0.22, 0.016), point(-0.62, 0.50, 0.014)], 0.006, M.black)) // wiper
  add(skin(Array.from({ length: 5 }, (_, i) => Array.from({ length: 33 }, (_, j) => point((-1 + j / 16) * 0.985, 0.86 + i / 4 * 0.13, 0.004))), M.yellow))

  // ---- Canopy
  const top = curve([[-1.47, 1.30], [-1.42, 1.56], [-1.28, 1.70], [-0.9, 1.765], [-0.2, 1.79], [0.45, 1.765], [0.80, 1.70], [0.93, 1.665]])
  const wide = curve([[-1.47, 0.55], [-1.40, 0.60], [-1.2, 0.628], [0.3, 0.625], [0.93, 0.575]])
  const low = x => lerp(0.90, 1.50, smooth(-0.86, -0.52, x)) + 0.10 * smooth(0.45, 0.93, x)
  const canopy = (inset, material) => skin(Array.from({ length: 121 }, (_, i) => {
    const x = lerp(-1.47, 0.93, i / 120), row = [], y0 = low(x), yt = top(x) - inset, w = wide(x) - inset
    const sag = 0.007 * Math.abs(Math.sin((x + 1.28) / 0.44 * Math.PI)) // cloth between the hoops
    for (let j = 0; j <= 90; j++) {
      const k = j / 90, arc = Math.PI * k
      // straight sides, then a boxy arch
      const z = w * pow(Math.cos(arc), 0.42), y = Math.max(y0, 1.30) + (yt - sag - Math.max(y0, 1.30)) * Math.abs(Math.sin(arc)) ** 0.52
      const drop = y0 < 1.30 ? (1.30 - y0) * Math.max(0, 1 - Math.sin(arc) / 0.12) : 0
      row.push([x, y - drop, z])
    }
    return row
  }), material, inset ? 1 : 1)
  add(canopy(0, M.canopy), canopy(0.018, M.lining))
  // Back wall of the canopy
  const rear = new THREE.Shape(); rear.moveTo(-0.55, 0.88); rear.lineTo(0.55, 0.88); rear.lineTo(0.55, 1.22); rear.quadraticCurveTo(0.54, 1.31, 0.45, 1.31); rear.lineTo(-0.45, 1.31); rear.quadraticCurveTo(-0.54, 1.31, -0.55, 1.22)
  const wall = new THREE.Mesh(new THREE.ShapeGeometry(rear), M.canopy); wall.rotation.y = -Math.PI / 2; wall.position.x = -1.465
  add(wall)
  // Hoops show through as seams; piping along the lower edge
  for (const x of [-1.28, -0.84, -0.40, 0.04, 0.48]) {
    const w = wide(x) + 0.002, yt = top(x) + 0.002, y0 = Math.max(low(x), 1.30)
    add(tube(Array.from({ length: 41 }, (_, j) => { const a = Math.PI * j / 40; return [x, y0 + (yt - y0) * Math.abs(Math.sin(a)) ** 0.52, w * pow(Math.cos(a), 0.42)] }), 0.0065, M.canopy))
  }
  for (const s of [1, -1]) add(tube(Array.from({ length: 30 }, (_, i) => { const x = lerp(-1.42, 0.93, i / 29); return [x, low(x), s * wide(x)] }), 0.013, M.black))
  add(tube(Array.from({ length: 31 }, (_, j) => { const a = Math.PI * j / 30, y0 = low(0.93); return [0.93, y0 + (top(0.93) - y0) * Math.abs(Math.sin(a)) ** 0.52, wide(0.93) * pow(Math.cos(a), 0.42)] }), 0.014, M.black))

  // ---- Pillars and rails
  for (const s of [1, -1]) {
    add(tube([[0.72, 1.02, s * 0.585], [0.70, 1.30, s * 0.585], [0.66, 1.58, s * 0.575]], 0.018, M.black))
    add(tube([[-0.02, 0.34, s * 0.575], [-0.02, 1.0, s * 0.585], [-0.03, 1.55, s * 0.585]], 0.017, M.black))
    add(tube([[-0.80, 0.90, s * 0.60], [-0.70, 1.2, s * 0.60], [-0.56, 1.52, s * 0.60]], 0.015, M.black))
  }
  add(tube([[-0.02, 0.92, 0.575], [-0.02, 0.92, -0.575]], 0.015, M.chrome), tube([[-0.02, 1.10, 0.575], [-0.02, 1.10, -0.575]], 0.012, M.chrome))

  // ---- Seats
  add(box(0.56, 0.15, 1.10, 0.06, M.vinyl, -0.68, 0.615, 0))
  const backrest = box(0.15, 0.52, 1.10, 0.06, M.vinyl, -1.02, 0.95, 0); backrest.rotation.z = 0.16; add(backrest)
  add(box(0.36, 0.20, 0.62, 0.03, M.black, 0.18, 0.44, 0), box(0.40, 0.12, 0.66, 0.05, M.vinyl, 0.18, 0.595, 0))
  const driverBack = box(0.09, 0.28, 0.60, 0.04, M.vinyl, 0.01, 0.80, 0); driverBack.rotation.z = 0.1; add(driverBack)

  // ---- Handlebar, meter, mirrors
  add(tube([[0.78, 0.60, 0], [0.70, 1.02, 0]], 0.03, M.black), tube([[0.56, 1.06, 0.30], [0.66, 1.10, 0.18], [0.70, 1.08, 0], [0.66, 1.10, -0.18], [0.56, 1.06, -0.30]], 0.014, M.chrome))
  for (const s of [1, -1]) add(tube([[0.60, 1.076, s * 0.25], [0.53, 1.05, s * 0.36]], 0.021, M.rubber))
  add(box(0.10, 0.12, 0.17, 0.02, M.black, 0.86, 1.10, -0.32))
  for (const s of [1, -1]) {
    add(tube([[0.98, 1.03, s * 0.575], [1.05, 1.13, s * 0.67], [1.05, 1.25, s * 0.735]], 0.008, M.chrome))
    const mirror = new THREE.Mesh(new THREE.SphereGeometry(0.075, 32, 20), M.black)
    mirror.scale.set(0.35, 1.05, 0.8); mirror.position.set(1.055, 1.30, s * 0.75)
    add(mirror)
  }
  // ---- Front fork and mudguard
  for (const s of [1, -1]) add(tube([[0.93, 0.60, s * 0.075], [1.02, R, s * 0.092]], 0.02, M.black))
  const guard = skin(Array.from({ length: 31 }, (_, i) => {
    const a = lerp(-0.05, 2.75, i / 30), rr = R + 0.045
    return Array.from({ length: 17 }, (_, j) => { const u = -1 + j / 8; return [1.02 + (rr - 0.045 * u * u * u * u) * Math.cos(a), R + (rr - 0.045 * u * u * u * u) * Math.sin(a), u * 0.095] })
  }), M.green)
  add(guard)
  // ---- Captain, kept dark: a figure in the shade, not a doll
  const khaki = new THREE.MeshStandardMaterial({ color: '#1b2224', roughness: 0.72, bumpMap: weave, bumpScale: 0.2 })
  const skinTone = new THREE.MeshPhysicalMaterial({ color: '#3a2519', roughness: 0.6 })
  const hair = new THREE.MeshStandardMaterial({ color: '#120d0a', roughness: 0.7 })
  const trousers = new THREE.MeshStandardMaterial({ color: '#101415', roughness: 0.9 })
  const ball = (r, material, x, y, z, sx = 1, sy = 1, sz = 1) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 40, 28), material); m.position.set(x, y, z); m.scale.set(sx, sy, sz); return m }
  const torso = []
  const chest = curve([[0.64, 0.17], [0.80, 0.165], [1.02, 0.205], [1.10, 0.19], [1.165, 0.06]])
  for (let i = 0; i <= 30; i++) {
    const y = lerp(0.64, 1.165, i / 30), w = chest(y)
    torso.push(Array.from({ length: 49 }, (_, j) => { const a = j / 48 * Math.PI * 2; return [0.20 + (y - 0.64) * 0.10 + w * 0.60 * Math.cos(a), y, w * pow(Math.sin(a), 0.85)] }))
  }
  khaki.side = THREE.DoubleSide
  add(skin(torso, khaki, 0.2))
  add(ball(0.045, skinTone, 0.262, 1.19, 0, 1, 1.4, 1), ball(0.093, skinTone, 0.285, 1.315, 0, 1, 1.22, 0.86), ball(0.02, skinTone, 0.382, 1.30, 0, 1, 1.2, 0.8))
  add(ball(0.098, hair, 0.268, 1.345, 0, 1.0, 1.02, 0.9))
  for (const s of [1, -1]) {
    add(tube([[0.24, 1.08, s * 0.175], [0.27, 0.95, s * 0.235], [0.36, 0.90, s * 0.265]], 0.048, khaki), tube([[0.35, 0.90, s * 0.265], [0.46, 0.97, s * 0.28], [0.56, 1.055, s * 0.305]], 0.030, skinTone))
    add(ball(0.05, khaki, 0.24, 1.085, s * 0.172), ball(0.036, skinTone, 0.56, 1.075, s * 0.315), ball(0.018, skinTone, 0.285, 1.31, s * 0.082, 0.7, 1.2, 0.6))
    add(tube([[0.22, 0.70, s * 0.09], [0.40, 0.72, s * 0.12], [0.56, 0.69, s * 0.13], [0.60, 0.55, s * 0.13], [0.58, 0.37, s * 0.13]], 0.062, trousers))
  }
  // Tail lamps
  for (const s of [1, -1]) add(box(0.03, 0.10, 0.075, 0.012, M.red, -1.452, 0.56, s * 0.53))
  add(tube([[-1.38, 0.30, 0.55], [-1.49, 0.30, 0.45], [-1.49, 0.30, -0.45], [-1.38, 0.30, -0.55]], 0.017, M.chrome))

  body.scale.x = LENGTH
  const wheels = Object.values(WHEELS).map(at => { const w = wheel(); w.position.set(at[0] * LENGTH, at[1], at[2]); return w })
  return { body, wheels, lamp: [(lampX + 0.09) * LENGTH, 0.70, 0], look: 0.87, distance: 6.7 }
}
