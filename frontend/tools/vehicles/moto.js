// A commuter motorcycle, parked or with its captain (rider.js). x = forward, y = up, z = towards the kerb. Metres.
import * as THREE from 'three'
import { M, box, label, lerp, pow, skin, spline, tube, wheel, weave } from './kit.js'

const R = 0.305
const FRONT = 0.68
const BACK = -0.62

export default function build(rider = false) {
  const body = new THREE.Group()
  const add = (...m) => body.add(...m)
  const ball = (r, material, x, y, z, sx = 1, sy = 1, sz = 1, turn = 0) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 48, 32), material); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.rotation.z = turn; return m }
  // A closed shape along x: height, middle and width change on the way
  const pod = (x0, x1, mid, high, wide, material, boxy = 0.7) => skin(Array.from({ length: 61 }, (_, i) => {
    const x = lerp(x0, x1, i / 60), end = Math.sqrt(Math.max(0, 1 - (2 * i / 60 - 1) ** 8))
    return Array.from({ length: 61 }, (_, j) => { const a = j / 60 * Math.PI * 2; return [x, mid(x) + high(x) * end * pow(Math.sin(a), boxy), wide(x) * end * pow(Math.cos(a), boxy)] })
  }), material)

  // ---- Tank, seat and tail
  const seat = new THREE.MeshStandardMaterial({ color: '#15191a', roughness: 0.8, bumpMap: weave, bumpScale: 0.25, side: THREE.DoubleSide })
  add(pod(-0.06, 0.42, spline([[-0.06, 0.80], [0.18, 0.865], [0.42, 0.85]]), spline([[-0.06, 0.07], [0.20, 0.125], [0.42, 0.07]]), spline([[-0.06, 0.085], [0.2, 0.145], [0.42, 0.085]]), M.green, 0.8))
  for (const s of [1, -1]) {
    const name = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.062), label('VELOX', { font: '900 200px Archivo, Arial Black, Arial', color: '#0a0a0a' }))
    name.position.set(-0.25, 0.605, s * 0.122); if (s < 0) name.rotation.y = Math.PI
    add(name)
  }
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.038, 0.02, 32), M.chrome); cap.position.set(0.24, 0.994, 0); add(cap)
  add(pod(-0.72, -0.02, spline([[-0.72, 0.875], [-0.40, 0.835], [-0.02, 0.83]]), () => 0.042, spline([[-0.72, 0.085], [-0.3, 0.13], [-0.02, 0.09]]), seat, 0.6))
  add(pod(-0.80, -0.10, spline([[-0.80, 0.83], [-0.4, 0.765], [-0.10, 0.72]]), spline([[-0.80, 0.03], [-0.4, 0.06], [-0.10, 0.09]]), spline([[-0.80, 0.06], [-0.4, 0.11], [-0.10, 0.10]]), M.green, 0.7))
  add(pod(-0.42, -0.08, () => 0.60, spline([[-0.42, 0.05], [-0.2, 0.09], [-0.08, 0.08]]), () => 0.115, M.yellow, 0.6))
  add(tube([[-0.40, 0.86, 0.13], [-0.70, 0.93, 0.12], [-0.80, 0.93, 0], [-0.70, 0.93, -0.12], [-0.40, 0.86, -0.13]], 0.012, M.chrome)) // grab rail
  add(box(0.03, 0.05, 0.11, 0.012, M.red, -0.815, 0.83, 0))

  // ---- Frame and engine
  for (const s of [1, -1]) {
    add(tube([[0.40, 0.84, 0], [0.32, 0.55, s * 0.09], [0.20, 0.30, s * 0.11], [-0.20, 0.29, s * 0.11]], 0.016, M.black))
    add(tube([[-0.12, 0.42, s * 0.11], [BACK, R, s * 0.10]], 0.02, M.black)) // swing arm
    add(tube([[-0.38, 0.72, s * 0.135], [BACK + 0.02, 0.34, s * 0.135]], 0.013, M.chrome))
    add(tube(Array.from({ length: 65 }, (_, i) => { const k = i / 64; return [lerp(-0.40, -0.575, k) + 0.028 * Math.cos(k * 44), lerp(0.69, 0.44, k), s * 0.135 + 0.028 * Math.sin(k * 44)] }), 0.006, M.yellow, false, 0.5))
    add(tube([[-0.05, 0.31, s * 0.10], [-0.03, 0.30, s * 0.25]], 0.014, M.rubber)) // foot pegs
  }
  const crank = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.25, 48), M.steel); crank.rotation.x = Math.PI / 2; crank.position.set(0.02, 0.38, 0); add(crank)
  const cover = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.09, 0.27, 48), M.alloy); cover.rotation.x = Math.PI / 2; cover.position.set(0.02, 0.38, 0); add(cover)
  add(box(0.30, 0.16, 0.19, 0.04, M.steel, -0.08, 0.39, 0))
  for (let i = 0; i < 8; i++) { const fin = box(0.17, 0.010, 0.20, 0.004, M.steel, 0.12 + i * 0.006, 0.49 + i * 0.024, 0); fin.rotation.z = 0.22; add(fin) }
  add(box(0.10, 0.22, 0.12, 0.02, M.black, 0.14, 0.58, 0))
  add(tube([[0.21, 0.52, 0.05], [0.33, 0.44, 0.10], [0.24, 0.27, 0.15], [-0.10, 0.25, 0.16], [-0.30, 0.27, 0.165]], 0.020, M.chrome))
  add(tube([[-0.28, 0.27, 0.168], [-0.55, 0.33, 0.178], [-0.86, 0.40, 0.185]], 0.044, M.chrome, false, 0.2), tube([[-0.40, 0.305, 0.20], [-0.66, 0.36, 0.212]], 0.03, M.black, false, 0.2))
  add(ball(0.03, M.dark, -0.865, 0.402, 0.186, 0.4, 1, 1))

  // ---- Fork, mudguards, lamp
  for (const s of [1, -1]) {
    add(tube([[FRONT, R, s * 0.085], [0.565, 0.60, s * 0.085]], 0.026, M.steel), tube([[0.575, 0.58, s * 0.085], [0.43, 0.98, s * 0.085]], 0.018, M.chrome))
  }
  const guard = (x, from, to, out, material) => add(skin(Array.from({ length: 41 }, (_, i) => {
    const a = lerp(from, to, i / 40)
    const w = 0.066 * Math.sqrt(1.0001 - Math.abs(i / 20 - 1) ** 7)
    return Array.from({ length: 25 }, (_, j) => { const u = -1 + j / 12, r = R + out - 0.036 * u ** 4; return [x + r * Math.cos(a), R + r * Math.sin(a), u * w] })
  }), material))
  guard(FRONT, 0.80, 2.70, 0.032, M.green)
  guard(BACK, 1.1, 3.0, 0.06, M.black)
  add(pod(0.40, 0.60, spline([[0.40, 0.93], [0.60, 0.90]]), spline([[0.40, 0.13], [0.60, 0.10]]), spline([[0.40, 0.12], [0.60, 0.115]]), M.green, 0.85))
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.011, 16, 56), M.chrome); ring.rotation.y = Math.PI / 2; ring.position.set(0.600, 0.90, 0)
  const lens = new THREE.Mesh(new THREE.SphereGeometry(0.084, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2), M.lamp); lens.rotation.z = -Math.PI / 2; lens.scale.y = 0.35; lens.position.set(0.598, 0.90, 0)
  add(ring, lens)
  for (const s of [1, -1]) {
    add(ball(0.026, M.amber, 0.53, 0.90, s * 0.185, 0.9, 0.9, 1.2), tube([[0.50, 0.90, s * 0.10], [0.53, 0.90, s * 0.17]], 0.008, M.black))
    add(tube([[0.305, 1.02, s * 0.255], [0.34, 1.16, s * 0.31], [0.35, 1.22, s * 0.34]], 0.007, M.chrome), ball(0.055, M.black, 0.355, 1.255, s * 0.35, 0.35, 0.85, 1.15))
    add(tube([[0.30, 1.012, s * 0.27], [0.255, 1.0, s * 0.40]], 0.02, M.rubber))
  }
  add(tube([[0.255, 1.0, 0.38], [0.31, 1.02, 0.25], [0.41, 1.0, 0.10], [0.42, 0.99, 0], [0.41, 1.0, -0.10], [0.31, 1.02, -0.25], [0.255, 1.0, -0.38]], 0.012, M.chrome))
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.062), label('UK07 TB 2002', { h: 288, font: '800 118px Overpass, Arial', color: '#0a0a0a', background: '#ffc60a', border: '#0a0a0a' }))
  plate.rotation.y = Math.PI / 2; plate.position.set(0.560, 0.745, 0); add(box(0.008, 0.07, 0.23, 0.003, M.black, 0.552, 0.745, 0), plate)

  if (rider) {
    // ---- Captain: dark jacket, gloves and a yellow helmet
    const khaki = new THREE.MeshStandardMaterial({ color: '#1b2224', roughness: 0.62, bumpMap: weave, bumpScale: 0.2, side: THREE.DoubleSide })
    const hands = M.black // gloves
    const trousers = new THREE.MeshStandardMaterial({ color: '#101415', roughness: 0.9 })
    const visor = new THREE.MeshPhysicalMaterial({ color: '#0a1213', roughness: 0.05, clearcoat: 1, envMapIntensity: 2.4, side: THREE.DoubleSide })
    const chest = spline([[0.86, 0.165], [1.02, 0.160], [1.25, 0.205], [1.35, 0.185], [1.42, 0.07]])
    add(skin(Array.from({ length: 41 }, (_, i) => {
      const y = lerp(0.85, 1.42, i / 40), w = chest(y), lean = -0.17 + (y - 0.85) * 0.34
      return Array.from({ length: 49 }, (_, j) => { const a = j / 48 * Math.PI * 2; return [lean + w * 0.62 * Math.cos(a), y, w * pow(Math.sin(a), 0.85)] })
    }), khaki, 0.2))
    const stripe = new THREE.MeshStandardMaterial({ color: '#ffc60a', roughness: 0.5, side: THREE.DoubleSide })
    add(skin(Array.from({ length: 5 }, (_, i) => {
      const y = 1.12 + i * 0.008, w = chest(y) + 0.003, lean = -0.17 + (y - 0.85) * 0.34
      return Array.from({ length: 49 }, (_, j) => { const a = j / 48 * Math.PI * 2; return [lean + w * 0.62 * Math.cos(a), y, w * pow(Math.sin(a), 0.85)] })
    }), stripe))
    const shape = (b, a, out = 0) => { // helmet: longer than wide, with a chin that comes forward
      const front = Math.max(0, Math.cos(a)) * Math.cos(b), r = 0.122 + out
      const chin = 0.030 * Math.exp(-(((b + 0.62) / 0.34) ** 2)) * front
      return [0.085 + (r * 1.10 + chin) * Math.cos(b) * Math.cos(a), 1.525 + r * 1.06 * Math.sin(b), r * 0.90 * Math.cos(b) * Math.sin(a)]
    }
    add(skin(Array.from({ length: 61 }, (_, i) => Array.from({ length: 81 }, (_, j) => shape(lerp(-1.15, Math.PI / 2, i / 60), j / 80 * Math.PI * 2))), M.yellow))
    add(skin(Array.from({ length: 33 }, (_, i) => Array.from({ length: 65 }, (_, j) => {
      const u = lerp(-1, 1, j / 64), open = (1 - Math.abs(u) ** 5) ** 0.5
      return shape(0.07 + lerp(-0.34, 0.36, i / 32) * open, u * 1.30, 0.0035)
    })), visor))
    add(skin(Array.from({ length: 5 }, (_, i) => Array.from({ length: 49 }, (_, j) => shape(lerp(0.80, 0.98, i / 4), j / 48 * Math.PI * 2, 0.002))), M.black))
    add(tube([[0.02, 1.36, 0], [0.06, 1.44, 0]], 0.056, M.black))
    for (const s of [1, -1]) {
      add(ball(0.066, khaki, 0.0, 1.32, s * 0.175), tube([[0.0, 1.32, s * 0.180], [0.06, 1.17, s * 0.255], [0.13, 1.10, s * 0.285]], 0.050, khaki))
      add(ball(0.040, hands, 0.13, 1.10, s * 0.286), tube([[0.12, 1.105, s * 0.285], [0.20, 1.06, s * 0.31], [0.265, 1.025, s * 0.325]], 0.034, hands), ball(0.040, hands, 0.285, 1.022, s * 0.33, 1.1, 0.9, 1.2))
      add(tube([[-0.16, 0.90, s * 0.10], [0.02, 0.885, s * 0.17], [0.20, 0.80, s * 0.205]], 0.078, trousers), ball(0.077, trousers, 0.21, 0.79, s * 0.206))
      add(tube([[0.215, 0.79, s * 0.206], [0.13, 0.60, s * 0.212], [0.01, 0.42, s * 0.212]], 0.058, trousers))
      add(pod(-0.07, 0.17, spline([[-0.07, 0.36], [0.17, 0.335]]), spline([[-0.07, 0.055], [0.05, 0.045], [0.17, 0.03]]), () => 0.045, M.black, 0.7).translateZ(s * 0.215))
    }
  }

  const wheels = [FRONT, BACK].map(x => { const w = wheel(R, 0.052, 0.225, { spokes: 5, open: true }); w.position.set(x, R, 0); return w })
  return { body, wheels, lamp: [0.63, 0.90, 0], look: 0.84, distance: 5.6 }
}
