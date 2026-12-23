// Shared materials and shapes for the vehicle models. x = forward, y = up, z = towards the kerb. Metres.
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

export const lerp = (a, b, k) => a + (b - a) * k
export const smooth = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k) }
export const curve = points => x => { // smooth interpolation through [x, value] points
  let i = points.findIndex(p => p[0] >= x)
  if (i === 0) return points[0][1]
  if (i < 0) return points.at(-1)[1]
  const [a, b] = [points[i - 1], points[i]]
  return lerp(a[1], b[1], smooth(a[0], b[0], x))
}

// Like curve, but without flat spots at the points: for car bodies
export const spline = p => {
  const n = p.length, d = [], m = []
  for (let i = 0; i < n - 1; i++) d.push((p[i + 1][1] - p[i][1]) / (p[i + 1][0] - p[i][0]))
  for (let i = 0; i < n; i++) m.push(i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]))
  return x => {
    if (x <= p[0][0]) return p[0][1]
    if (x >= p[n - 1][0]) return p[n - 1][1]
    const i = p.findIndex(q => q[0] >= x) - 1, h = p[i + 1][0] - p[i][0], t = (x - p[i][0]) / h
    return (1 + 2 * t) * (1 - t) ** 2 * p[i][1] + t * (1 - t) ** 2 * h * m[i] + t * t * (3 - 2 * t) * p[i + 1][1] + t * t * (t - 1) * h * m[i + 1]
  }
}

// Paint whose colour is chosen per pixel by a piece of shader code, so window and lamp
// edges stay sharp. The code can read `at` (metres) and `in2` (uv) and change
// `col`, `rough`, `metal` and `glow`, or discard.
export function masked(options, code) {
  const material = new THREE.MeshPhysicalMaterial({ clearcoat: 1, clearcoatRoughness: 0.04, side: THREE.DoubleSide, ...options })
  material.userData.masked = true
  material.customProgramCacheKey = () => code
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt; varying vec2 vIn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position; vIn = uv;')
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vAt; varying vec2 vIn;
float seg(vec2 p, vec2 a, vec2 b) { vec2 q = p - a, e = b - a; return length(q - e * clamp(dot(q, e) / dot(e, e), 0., 1.)); }
float rect(vec2 p, vec2 a, vec2 b, float r) { vec2 q = abs(p - (a + b) / 2.) - (b - a) / 2. + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
float poly(vec2 p, vec2 v[5]) {
  float d = dot(p - v[0], p - v[0]), s = 1.;
  for (int i = 0, j = 4; i < 5; j = i, i++) {
    vec2 e = v[j] - v[i], w = p - v[i], b = w - e * clamp(dot(w, e) / dot(e, e), 0., 1.);
    d = min(d, dot(b, b));
    bvec3 c = bvec3(p.y >= v[i].y, p.y < v[j].y, e.x * w.y > e.y * w.x);
    if (all(c) || all(not(c))) s = -s;
  }
  return s * sqrt(d);
}`).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
{ vec3 at = vAt; vec2 in2 = vIn; vec3 col = diffuseColor.rgb, glow = vec3(0.); float rough = roughnessFactor, metal = metalnessFactor;
${code}
diffuseColor.rgb = col; roughnessFactor = rough; metalnessFactor = metal; totalEmissiveRadiance += glow; }`)
  }
  return material
}

function noiseTexture(size, repeat, draw) {
  const c = Object.assign(document.createElement('canvas'), { width: size, height: size }), g = c.getContext('2d')
  draw(g, size)
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(...repeat)
  t.anisotropy = 8
  return t
}
export const weave = noiseTexture(256, [26, 26], (g, s) => {
  for (let y = 0; y < s; y += 8) for (let x = 0; x < s; x += 8) {
    const v = ((x + y) / 8 % 2 ? 150 : 105) + Math.random() * 20
    g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x, y, 8, 8)
  }
})
export const grain = noiseTexture(256, [5, 5], (g, s) => {
  for (let i = 0; i < 9000; i++) { const v = 110 + Math.random() * 50; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(Math.random() * s, Math.random() * s, 2, 2) }
})

export const M = {
  green: new THREE.MeshPhysicalMaterial({ color: '#0b8a4e', roughness: 0.34, metalness: 0.15, clearcoat: 1, clearcoatRoughness: 0.06, side: THREE.DoubleSide }),
  yellow: new THREE.MeshPhysicalMaterial({ color: '#ffcc00', roughness: 0.38, clearcoat: 1, clearcoatRoughness: 0.08, side: THREE.DoubleSide }),
  canopy: new THREE.MeshPhysicalMaterial({ color: '#ffd000', roughness: 0.55, clearcoat: 0.25, clearcoatRoughness: 0.5, bumpMap: weave, bumpScale: 0.35, side: THREE.DoubleSide }),
  lining: new THREE.MeshStandardMaterial({ color: '#241f18', roughness: 0.95, side: THREE.DoubleSide }),
  black: new THREE.MeshPhysicalMaterial({ color: '#0b0d0d', roughness: 0.42, clearcoat: 0.5, clearcoatRoughness: 0.3 }),
  rubber: new THREE.MeshStandardMaterial({ color: '#141516', roughness: 0.86, bumpMap: grain, bumpScale: 0.6 }),
  dark: new THREE.MeshStandardMaterial({ color: '#050706', roughness: 1, side: THREE.DoubleSide }),
  chrome: new THREE.MeshStandardMaterial({ color: '#e9eef0', roughness: 0.12, metalness: 1 }),
  steel: new THREE.MeshStandardMaterial({ color: '#eef3f2', roughness: 0.3, metalness: 0.75, side: THREE.DoubleSide }),
  alloy: new THREE.MeshPhysicalMaterial({ color: '#d3dadb', roughness: 0.24, metalness: 0.85, clearcoat: 1, clearcoatRoughness: 0.1, side: THREE.DoubleSide }),
  vinyl: new THREE.MeshPhysicalMaterial({ color: '#7d1f16', roughness: 0.48, clearcoat: 0.45, clearcoatRoughness: 0.35, bumpMap: grain, bumpScale: 0.4 }),
  glass: new THREE.MeshPhysicalMaterial({ color: '#bfe6ea', roughness: 0.03, metalness: 0, transparent: true, opacity: 0.26, envMapIntensity: 3, side: THREE.DoubleSide, depthWrite: false }),
  lamp: new THREE.MeshStandardMaterial({ color: '#fff6d8', emissive: '#ffdf94', emissiveIntensity: 1.5, roughness: 0.2 }),
  amber: new THREE.MeshPhysicalMaterial({ color: '#ff6200', emissive: '#ff5a00', emissiveIntensity: 0.18, roughness: 0.2, clearcoat: 1 }),
  red: new THREE.MeshPhysicalMaterial({ color: '#c20f0f', emissive: '#d01010', emissiveIntensity: 0.9, roughness: 0.2, clearcoat: 1 }),
}

// A surface through rows of points
export function skin(rows, material, uv = 1) {
  const pos = [], tex = [], index = [], n = rows[0].length
  rows.forEach((row, i) => row.forEach((p, j) => { pos.push(...p); tex.push(i / (rows.length - 1) * uv, j / (n - 1) * uv) }))
  for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < n - 1; j++) {
    const a = i * n + j
    index.push(a, a + 1, a + n, a + 1, a + n + 1, a + n)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(tex, 2))
  g.setIndex(index)
  g.computeVertexNormals()
  // The outside must face outwards, or the surface shades itself
  g.computeBoundingBox()
  const c = g.boundingBox.getCenter(new THREE.Vector3()), nor = g.attributes.normal
  let facing = 0
  for (let i = 0; i < nor.count; i++) facing += nor.getX(i) * (pos[i * 3] - c.x) + nor.getY(i) * (pos[i * 3 + 1] - c.y) + nor.getZ(i) * (pos[i * 3 + 2] - c.z)
  if (facing < 0) { g.setIndex(index.reverse()); g.computeVertexNormals() }
  return new THREE.Mesh(g, material)
}
export const tube = (points, radius, material, closed = false, tension = 0.35) =>
  new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)), closed, 'catmullrom', tension), points.length * 14, radius, 12, closed), material)
export const box = (w, h, d, r, material, x, y, z) => {
  const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 6, r), material)
  m.position.set(x, y, z)
  return m
}
export const extrude = (shape, depth, bevel, material, z) => {
  const m = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: depth - 2 * bevel, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 5, curveSegments: 32 }), material)
  m.position.z = z + bevel
  return m
}
export const pow = (v, e) => Math.sign(v) * Math.abs(v) ** e

export function label(text, { w = 1024, h = 256, font, color, background, border }) {
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h }), g = c.getContext('2d')
  if (background) { g.fillStyle = background; g.beginPath(); g.roundRect(4, 4, w - 8, h - 8, 26); g.fill() }
  if (border) { g.strokeStyle = border; g.lineWidth = 12; g.beginPath(); g.roundRect(12, 12, w - 24, h - 24, 22); g.stroke() }
  g.font = font; g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h / 2 + 10)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 16
  return new THREE.MeshPhysicalMaterial({ map: t, transparent: true, roughness: 0.4, clearcoat: 0.6, polygonOffset: true, polygonOffsetFactor: -2 })
}

// `spokes`: a cast alloy rim instead of pressed steel; `open`: you can look through it
export function wheel(R = 0.235, w = 0.066, rim = 0.15, { spokes = 0, open = false } = {}) {
  const g = new THREE.Group()
  const t = (R - rim) * 0.68, q = rim / 0.15, tyre = []
  for (let i = 0; i <= 40; i++) { // rounded tyre profile
    const a = -Math.PI * 0.86 + (i / 40) * Math.PI * 1.72
    tyre.push(new THREE.Vector2(R - t + t * pow(Math.cos(a), 0.75), w * pow(Math.sin(a), 0.72)))
  }
  const rubber = new THREE.Mesh(new THREE.LatheGeometry(tyre, 96), M.rubber)
  rubber.rotation.x = Math.PI / 2
  g.add(rubber)
  for (const z of [-w * 0.29, 0, w * 0.29]) { const groove = new THREE.Mesh(new THREE.TorusGeometry(R + 0.0005, 0.0035, 6, 96), M.dark); groove.position.z = z; g.add(groove) }
  // Pressed steel rim with six openings
  const disc = new THREE.Shape().absarc(0, 0, 0.148 * q, 0, Math.PI * 2)
  for (let i = 0; i < spokes; i++) {
    const a = i * Math.PI * 2 / spokes, hole = new THREE.Path(), half = Math.PI / spokes
    const [r1, r2] = [0.054 * q, 0.137 * q], [h1, h2] = [half - 0.0135 * q / r1, half - 0.0175 * q / r2]
    const p = (r, th) => [r * Math.cos(a + th), r * Math.sin(a + th)]
    hole.moveTo(...p(r2, -h2 * 0.8))
    for (let k = 1; k <= 12; k++) hole.lineTo(...p(r2, h2 * (-0.8 + 1.6 * k / 12)))
    hole.quadraticCurveTo(...p(r2, h2), ...p(lerp(r2, r1, 0.14), lerp(h2, h1, 0.14)))
    hole.lineTo(...p(lerp(r2, r1, 0.86), lerp(h2, h1, 0.86)))
    hole.quadraticCurveTo(...p(r1, h1), ...p(r1, h1 * 0.4)); hole.lineTo(...p(r1, -h1 * 0.4))
    hole.quadraticCurveTo(...p(r1, -h1), ...p(lerp(r2, r1, 0.86), -lerp(h2, h1, 0.86)))
    hole.lineTo(...p(lerp(r2, r1, 0.14), -lerp(h2, h1, 0.14)))
    hole.quadraticCurveTo(...p(r2, -h2), ...p(r2, -h2 * 0.8))
    disc.holes.push(hole)
  }
  for (let i = 0; i < (spokes ? 0 : 6); i++) {
    const a = i * Math.PI / 3, hole = new THREE.Path()
    for (let k = 0; k <= 24; k++) {
      const b = k / 24 * Math.PI * 2, r = 0.099 * q + 0.021 * q * pow(Math.sin(b), 0.7), th = a + 0.30 * pow(Math.cos(b), 0.7)
      hole[k ? 'lineTo' : 'moveTo'](r * Math.cos(th), r * Math.sin(th))
    }
    disc.holes.push(hole)
  }
  for (const side of [1, -1]) {
    const face = new THREE.Mesh(new THREE.ExtrudeGeometry(disc, { depth: 0.006, bevelEnabled: true, bevelSize: spokes ? 0.005 : 0.003, bevelThickness: spokes ? 0.009 : 0.003, bevelSegments: 5, curveSegments: 40 }), spokes ? M.alloy : M.steel)
    face.position.z = side * w * 0.52 - (side < 0 ? 0.006 : 0)
    const lip = new THREE.Mesh(new THREE.TorusGeometry(0.150 * q, 0.0085, 12, 80), M.chrome)
    lip.position.z = side * w * 0.76
    const cap = new THREE.Mesh(new THREE.SphereGeometry((spokes ? 0.026 : 0.05) * q, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), M.chrome)
    cap.rotation.x = side * Math.PI / 2
    cap.scale.y = 0.62
    cap.position.z = side * w * 0.6
    g.add(face, lip, cap)
    for (let i = 0; i < (spokes || 6); i++) {
      const r = (spokes ? 0.040 : 0.064) * q, a = (i + 0.5) * Math.PI * 2 / (spokes || 6)
      const nut = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.012, 6), M.chrome)
      nut.rotation.x = Math.PI / 2
      nut.position.set(r * Math.cos(a), r * Math.sin(a), side * w * 0.7)
      g.add(nut)
    }
  }
  const back = new THREE.Mesh(new THREE.CylinderGeometry(0.15 * q, 0.15 * q, 0.02, 48), M.dark)
  back.rotation.x = Math.PI / 2
  if (!open) g.add(back)
  if (spokes) { // brake disc
    const brake = new THREE.Mesh(new THREE.CylinderGeometry(0.098 * q, 0.098 * q, open ? w * 1.5 : 0.03, 64, 1, open), M.steel)
    brake.rotation.x = Math.PI / 2; if (!open) { g.add(brake) }
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.046 * q, 0.046 * q, w * 1.3, 40), M.steel); drum.rotation.x = Math.PI / 2; if (open) g.add(drum)
  }
  g.userData.turn = Math.PI * 2 / (spokes || 6) // looks the same after this angle
  return g
}

