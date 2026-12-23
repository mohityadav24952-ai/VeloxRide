// A compact white taxi sedan. x = forward, y = up, z = towards the kerb. Metres.
// Windows, lamps, grille and door gaps are drawn by the paint itself (see `masked` in kit.js).
import * as THREE from 'three'
import { M, box, label, lerp, masked, pow, skin, smooth, spline, tube, wheel } from './kit.js'

const R = 0.305
const AXLES = [1.21, -1.20]
const ARCH = 0.352
const HUB = R + 0.012
const [NOSE, TAIL] = [2.0, -1.97]

const BODY = masked({ color: '#e9f1f3', roughness: 0.32, metalness: 0.05 }, `
  if (abs(at.z) > .42 && min(distance(at.xy, vec2(${AXLES[0]}, ${HUB})), distance(at.xy, vec2(${AXLES[1]}, ${HUB}))) < ${ARCH}) discard;
  vec3 dark = vec3(.006, .007, .007);
  float side = abs(at.z), gap = 1.;
  if (side > .5 && at.y < 1.) { // doors, sill and livery
    gap = min(gap, min(seg(at.xy, vec2(.80, 1.), vec2(.79, .62)), seg(at.xy, vec2(.79, .62), vec2(.70, .30))));
    gap = min(gap, seg(at.xy, vec2(-.17, 1.), vec2(-.15, .30)));
    gap = min(gap, min(seg(at.xy, vec2(-1.02, 1.), vec2(-1.00, .80)), seg(at.xy, vec2(-1.00, .80), vec2(-.76, .58))));
    gap = min(gap, min(seg(at.xy, vec2(-.76, .58), vec2(-.72, .30)), seg(at.xy, vec2(-.72, .30), vec2(.70, .30))));
    float cut = at.x - (at.y - .40) * .55;
    if (cut > -.70 && cut < .62) {
      if (at.y > .385 && at.y < .455) col = vec3(.004, .23, .085);
      if (at.y > .463 && at.y < .478) col = vec3(1., .56, 0.);
    }
  }
  if (at.y > .74) { // bonnet and boot
    gap = min(gap, seg(vec2(at.x, side), vec2(.98, .70), vec2(1.74, .585)));
    gap = min(gap, seg(vec2(at.x, side), vec2(-1.30, .64), vec2(-1.86, .60)));
  }
  if (gap < .0032) { col = dark; rough = .9; }
  if (at.y < .262) { col = dark * 1.6; rough = .6; }
  vec2 h = vec2((abs(at.x) - side) * .7071, at.y); // corners seen at 45 degrees
  if (at.x > 1.35) {
    vec2 v[5] = vec2[5](vec2(.50, .775), vec2(.72, .742), vec2(1.075, .652), vec2(1.06, .590), vec2(.70, .640));
    float d = poly(h, v) - .012;
    if (d < 0.) {
      col = vec3(.02, .023, .025); rough = .15; metal = .6;
      float a = distance(h, vec2(.745, .695)), b = distance(h, vec2(.88, .662)), c = distance(h, vec2(.995, .632));
      float ring = min(min(abs(a - .037), abs(b - .034)), abs(c - .027));
      if (ring < .004) { col = vec3(.8); metal = 1.; }
      if (a < .031) glow = vec3(1., .86, .58) * 1.7;
      if (b < .028) glow = vec3(1., .86, .58) * 1.4;
      if (c < .021) { col = vec3(.9, .25, .01); glow = vec3(.5, .13, 0.); }
      if (d > -.020 && d < -.010 && h.y < .735 - (h.x - .5) * .17) glow = vec3(1., .95, .85) * 1.5;
      if (d > -.004) { col = dark; metal = 0.; }
    }
  }
  if (at.x > 1.6) {
    vec2 f = vec2(at.z, at.y);
    float g = rect(f, vec2(-.37, .505), vec2(.37, .600), .03);
    if (g < 0.) { bool bar = fract((at.y - .505) / .0238) > .62; col = bar ? vec3(.35) : dark; metal = bar ? 1. : 0.; rough = .25; }
    if (abs(g) < .0055) { col = vec3(.85); metal = 1.; rough = .12; }
    float low = rect(f, vec2(-.52, .268), vec2(.52, .355), .035);
    if (low < 0.) { col = fract(at.y / .022) > .7 ? vec3(.03) : dark; rough = .7; }
    float fog = rect(vec2(side, at.y), vec2(.545, .300), vec2(.665, .352), .02);
    if (fog < 0.) { col = dark; rough = .3; if (distance(vec2(side, at.y), vec2(.605, .326)) < .019) glow = vec3(1., .85, .55); }
  }
  if (at.x < -1.3) {
    vec2 v[5] = vec2[5](vec2(.60, .905), vec2(.80, .895), vec2(1.08, .860), vec2(1.06, .735), vec2(.78, .745));
    float d = poly(h, v) - .012;
    if (d < 0.) { col = vec3(.42, .006, .006); rough = .12; if (d > -.030 && d < -.012) glow = vec3(1.3, .03, .02); if (d > -.004) col = dark; }
  }`)

// The cabin is one surface drawn twice: once as glass, once as painted roof and pillars
const cabin = (glass, options) => masked(options, `
  float a = in2.y * 180.; a = min(a, 180. - a);
  float side = max(max(a - 37., -(at.x + 1.02 - (at.y - .97) * .72) * 90.), (.968 - at.y) * 90.);
  float wind = max(max(45. - a, (.33 - at.x) * 90.), (.950 - at.y) * 90.);
  float back = max(max(47. - a, (at.x + .86) * 90.), (1.02 - at.y) * 90.);
  bool pane = min(side, min(wind, back)) < 0.;
  if (pane != ${glass}) discard;
  if (${glass}) { if (side < 0. && abs(at.x + .16) < .034) { col *= 2.5; rough = .6; } }
  else if (side < 1.6) { col = vec3(.02); rough = .5; }`)
const PILLARS = cabin(false, { color: '#e9f1f3', roughness: 0.32, metalness: 0.05 })
const GLASS = cabin(true, { color: '#0a1413', roughness: 0.1, clearcoat: 0, specularIntensity: 0.45 })

const top = spline([[TAIL, 0.90], [-1.90, 0.955], [-1.6, 0.985], [-1.2, 0.985], [0.6, 0.965], [1.05, 0.925], [1.45, 0.855], [1.75, 0.765], [1.92, 0.685], [NOSE, 0.62]])
const under = spline([[TAIL, 0.36], [-1.7, 0.245], [-1.0, 0.215], [1.2, 0.205], [1.8, 0.22], [NOSE, 0.25]])
const barrel = spline([[TAIL, 0.80], [-1.2, 0.842], [0, 0.848], [1.2, 0.838], [NOSE, 0.80]])
const wide = x => {
  const f = Math.max(0, (x - 1.40) / (NOSE - 1.40)), b = Math.max(0, (-1.45 - x) / (-1.45 - TAIL))
  return barrel(x) * Math.max(0, 1 - f ** 2.7) ** 0.40 * Math.max(0, 1 - b ** 3) ** 0.36
}
// The body's surface at x and an angle around it
const shell = (x, a) => {
  const mid = (top(x) + under(x)) / 2 + 0.02, h = (top(x) - under(x)) / 2, s = Math.sin(a), c = Math.cos(a)
  const y = mid + h * pow(s, 0.52)
  const tuck = 1 - 0.075 * smooth(0.55, 0.22, y) - 0.06 * smooth(0.70, 1.0, y)
  const d = Math.min(...AXLES.map(ax => Math.hypot(x - ax, y - HUB)))
  const flare = 0.016 * Math.exp(-(((d - ARCH) / 0.045) ** 2)), line = 0.010 * Math.exp(-(((y - 0.80 + 0.03 * x) / 0.028) ** 2))
  const lean = 0.30 * Math.max(0, y - 0.55) * smooth(1.35, NOSE, x) - 0.16 * Math.max(0, y - 0.62) * smooth(-1.45, TAIL, x) + 0.10 * Math.max(0, 0.34 - y) * smooth(1.5, NOSE, x)
  const w = wide(x)
  return [x - lean, y, (w * tuck * pow(c, 0.24) + (w > 0.4 ? flare + line : 0) * Math.sign(c) * Math.min(1, Math.abs(c) * 3))]
}
const zAt = (x, y) => { // side of the body at a height
  let best = [9, 0]
  for (let a = -1.5; a < 1.5; a += 0.004) { const p = shell(x, a); if (Math.abs(p[1] - y) < best[0]) best = [Math.abs(p[1] - y), p[2]] }
  return best[1]
}

export default function build() {
  const body = new THREE.Group()
  const add = (...m) => body.add(...m)

  const xs = Array.from({ length: 421 }, (_, i) => { const u = -1 + i / 210; return (NOSE + TAIL) / 2 + (NOSE - TAIL) / 2 * Math.sin(u * Math.PI / 2 ) })
  add(skin(xs.map(x => Array.from({ length: 361 }, (_, j) => shell(x, j / 360 * Math.PI * 2 - Math.PI / 2))), BODY))
  for (const x of AXLES) for (const s of [1, -1]) {
    const liner = new THREE.Mesh(new THREE.CylinderGeometry(ARCH + 0.003, ARCH + 0.003, 0.385, 64, 1, true, Math.PI * 0.47, Math.PI * 1.06), M.dark)
    liner.rotation.x = Math.PI / 2; liner.position.set(x, HUB, s * 0.6475)
    const end = new THREE.Mesh(new THREE.CircleGeometry(ARCH + 0.003, 48, -0.09, Math.PI + 0.18), M.dark)
    end.position.set(x, HUB, s * 0.46)
    add(liner, end)
  }
  add(box(3.3, 0.10, 1.10, 0.04, M.dark, 0, 0.25, 0))

  const roof = spline([[-1.44, 0.95], [-1.15, 1.165], [-0.80, 1.375], [-0.38, 1.480], [0.02, 1.482], [0.34, 1.400], [0.70, 1.175], [1.07, 0.90]])
  const base = 0.93
  const cabinRows = Array.from({ length: 261 }, (_, i) => {
    const x = lerp(-1.44, 1.07, i / 260)
    return Array.from({ length: 241 }, (_, j) => {
      const a = j / 240 * Math.PI, s = Math.sin(a) ** 0.55
      const w = lerp(0.785, 0.575, s) * (1 - 0.10 * smooth(0.3, 1.15, Math.abs(x + 0.15)))
      return [x, base + Math.max(0.002, roof(x) - base) * s, pow(Math.cos(a), 0.40) * w]
    })
  })
  add(skin(cabinRows, PILLARS), skin(cabinRows, GLASS))
  for (const s of [1, -1]) {
    add(tube([[-1.02, 0.972, s * 0.756], [-0.5, 0.970, s * 0.782], [0.2, 0.966, s * 0.782], [0.90, 0.950, s * 0.735]], 0.007, M.chrome))
    for (const x of [0.02, -0.84]) add(box(0.17, 0.024, 0.026, 0.011, M.chrome, x, 0.845, s * (zAt(x, 0.845) + 0.012)))
    const mirror = box(0.105, 0.115, 0.185, 0.045, new THREE.MeshPhysicalMaterial({ color: '#e9f1f3', roughness: 0.3, clearcoat: 1 }), 0.70, 1.045, s * 0.905)
    mirror.rotation.y = s * 0.18
    add(mirror, box(0.085, 0.022, 0.10, 0.01, M.black, 0.715, 0.985, s * 0.835))
  }
  add(tube([[1.00, 0.955, -0.10], [0.90, 1.045, 0.14], [0.845, 1.085, 0.40]], 0.006, M.black), tube([[1.00, 0.955, 0.16], [0.93, 1.02, -0.10], [0.88, 1.06, -0.34]], 0.006, M.black))

  const name = new THREE.Mesh(new THREE.PlaneGeometry(0.60, 0.135), label('VeloxRide', { font: '900 190px Archivo, Arial Black, Arial', color: '#0b7a46' }))
  name.position.set(0.33, 0.635, zAt(0.33, 0.635) + 0.008)
  add(name)

  // ---- Badge and plate
  const front = y => shell(NOSE, Math.asin(Math.max(-1, Math.min(1, pow((y - (top(NOSE) + under(NOSE)) / 2 - 0.02) / ((top(NOSE) - under(NOSE)) / 2), 1 / 0.52)))))[0]
  const badge = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.008, 12, 40), M.chrome); badge.rotation.y = Math.PI / 2; badge.position.set(front(0.552) + 0.004, 0.552, 0)
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.096), label('UK07 TA 1001', { h: 233, font: '800 116px Overpass, Arial', color: '#0a0a0a', background: '#ffc60a', border: '#0a0a0a' }))
  plate.rotation.y = Math.PI / 2; plate.position.set(NOSE + 0.017, 0.428, 0)
  add(badge, box(0.03, 0.108, 0.435, 0.006, M.black, NOSE, 0.428, 0), plate)

  // ---- Roof sign
  const sign = new THREE.MeshPhysicalMaterial({ color: '#ffc60a', emissive: '#ffae00', emissiveIntensity: 0.6, roughness: 0.35, clearcoat: 1 })
  add(box(0.15, 0.115, 0.46, 0.04, sign, -0.18, 1.565, 0), box(0.18, 0.03, 0.36, 0.012, M.black, -0.18, 1.50, 0))
  const text = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 0.095), label('TAXI', { font: '900 200px Archivo, Arial Black, Arial', color: '#0a0a0a' }))
  text.rotation.y = Math.PI / 2; text.position.set(-0.103, 1.565, 0); add(text)

  const wheels = AXLES.flatMap(x => [0.735, -0.735].map(z => { const w = wheel(R, 0.092, 0.222, { spokes: 5 }); w.position.set(x, R, z); return w }))
  return { body, wheels, lamp: [1.80, 0.68, 0.60], look: 0.78, distance: 8.5 }
}
