import * as THREE from 'three'

const query = new URLSearchParams(location.search)
const name = (query.get('m') || 'auto').split(',')[0]
const { default: build } = await import(`./${name}.js`)

const W = 1600, H = 1200
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true })
renderer.setPixelRatio(1)
renderer.setSize(W, H)
renderer.toneMapping = THREE.NeutralToneMapping
renderer.toneMappingExposure = 1.05
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFSoftShadowMap
renderer.domElement.style.cssText = 'width:100vw;height:auto'
document.body.append(renderer.domElement)

const scene = new THREE.Scene()
const { body, wheels, lamp, look, distance: far } = build()
scene.add(body, ...wheels)
scene.traverse(m => { if (m.isMesh) { m.castShadow = !m.material.transparent; m.receiveShadow = true } })

// Reflections: a night street with soft lamps overhead, the moon behind and wet road below
const studio = new THREE.Scene()
studio.background = new THREE.Color('#0d2b33')
const panel = (color, power, w, h, x, y, z) => {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide }))
  m.position.set(x, y, z); m.lookAt(0, 0.8, 0); studio.add(m)
}
panel('#ffe2b0', 9, 5, 1.2, 3, 6, 4)
panel('#ffd9a0', 7, 7, 0.7, -3, 5, 5)
panel('#bfe0ff', 6, 3, 5, -7, 4, -4)
panel('#cfe8ff', 4, 1, 5, 7, 3, 1)
panel('#ffffff', 5, 6, 0.35, 1, 2.2, 8)
panel('#0a1a16', 1, 40, 40, 0, -3, 0)
const pmrem = new THREE.PMREMGenerator(renderer)
scene.environment = pmrem.fromScene(studio, 0.02).texture
scene.environmentIntensity = 0.62

const light = (color, power, x, y, z, shadow) => {
  const l = new THREE.DirectionalLight(color, power)
  l.position.set(x, y, z)
  if (shadow) { l.castShadow = true; l.shadow.mapSize.set(4096, 4096); Object.assign(l.shadow.camera, { left: -2.2, right: 2.2, top: 2.2, bottom: -2.2, near: 1, far: 16 }); l.shadow.radius = 5; l.shadow.bias = -0.0004; l.shadow.normalBias = 0.012 }
  scene.add(l)
  return l
}
const key = light('#fff0d6', 1.9, 3.2, 6, 5, true)
light('#9ccbff', 2.0, -5, 4, -5)
light('#fff6e8', 0.45, 1.5, 1.6, 7)
const sky = light('#e6f2ff', 2.0, 0, 8, 0, true) // moves over the whole sky while the picture is averaged

const camera = new THREE.PerspectiveCamera(24, W / H, 0.1, 60)
const place = (angle = 33, height = 1.35, distance = far) => {
  const a = THREE.MathUtils.degToRad(angle) // 0 = from the side, 90 = from the front
  camera.position.set(Math.sin(a) * distance, height, Math.cos(a) * distance)
  camera.lookAt(-0.03, look, 0)
}
place(+(query.get('a') || 33), +(query.get('h') || 1.35), +(query.get('d') || far))

const turn = angle => wheels.forEach(w => { w.rotation.z = angle })
// Averages many renders with moving lights: soft shadows and dark corners, like a studio photo
const sheet = Object.assign(document.createElement('canvas'), { width: W, height: H })
renderer.domElement.style.display = 'none'
sheet.style.cssText = 'width:100vw;height:auto;display:block'
document.body.append(sheet)
const draw = async (samples = 64) => {
  const g = sheet.getContext('2d', { willReadFrequently: true }), sum = new Float32Array(W * H * 4), gl = renderer.getContext(), px = new Uint8Array(W * H * 4)
  for (let i = 0; i < samples; i++) {
    const u = (i + 0.5) / samples, th = i * 2.39996
    const r = Math.sqrt(1 - (1 - u) ** 2 * 0.98)
    sky.position.set(Math.cos(th) * r * 8, (1 - u) * 8 + 0.8, Math.sin(th) * r * 8)
    key.position.set(3.2 + Math.cos(th * 1.7) * 1.1 * Math.sqrt(u), 6 + Math.sin(th * 1.7) * 1.1 * Math.sqrt(u), 5)
    camera.setViewOffset(W, H, (i * 0.618) % 1 - 0.5, (i * 0.7548) % 1 - 0.5, W, H)
    renderer.render(scene, camera)
    gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px)
    for (let k = 0; k < sum.length; k++) sum[k] += px[k]
    if (i % 8 === 7) await new Promise(done => setTimeout(done))
  }
  const out = g.createImageData(W, H)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { // rows come bottom first, colours multiplied by alpha
    const a = ((H - 1 - y) * W + x) * 4, b = (y * W + x) * 4, alpha = sum[a + 3] / samples
    for (let c = 0; c < 3; c++) out.data[b + c] = alpha ? Math.min(255, sum[a + c] / samples * 255 / alpha) : 0
    out.data[b + 3] = alpha
  }
  g.putImageData(out, 0, 0)
}
const save = (name, canvas = sheet) => new Promise(done => canvas.toBlob(b => fetch('/' + name, { method: 'POST', body: b }).then(done), 'image/png'))
window.shoot = async (frames = 8) => {
  wheels.forEach(w => { w.visible = false })
  await draw(); await save(`${name}-body.png`)
  // Wheels alone, cut out by the body in front of them
  wheels.forEach(w => { w.visible = true })
  const old = new Map()
  body.traverse(m => { if (m.isMesh) { old.set(m, m.material); m.renderOrder = -1; if (m.material.userData.masked) m.material.colorWrite = false; else m.material = m.material.transparent ? new THREE.MeshBasicMaterial({ visible: false }) : new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide }) } })
  for (let i = 0; i < frames; i++) { turn(-i / frames * wheels[0].userData.turn); await draw(32); await save(`${name}-wheel${i}.png`) }
  old.forEach((material, m) => { m.material = material; material.colorWrite = true; m.renderOrder = 0 })
  turn(0); await draw(); await save(`${name}-full.png`)
  const at = new THREE.Vector3(...lamp).project(camera)
  await fetch(`/${name}.json`, { method: 'POST', body: JSON.stringify({ lamp: [(at.x + 1) / 2 * W, (1 - at.y) / 2 * H] }) })
  return 'saved'
}
// All around, one picture every 10 degrees, for the showroom on the first page
window.spin = async (frames = 36) => {
  for (let i = 0; i < frames; i++) {
    place(33 + i * 360 / frames, 1.55, far * 1.12)
    await draw(24)
    await save(`${name}-spin${String(i).padStart(2, '0')}.png`)
    document.title = `${name} ${i + 1}/${frames}`
  }
}
// index.html?m=auto,car,moto,rider&shoot saves the pictures of all of them, one after another
const rest = (query.get('m') || '').split(',').slice(1).join(',')
if (query.has('spin')) window.spin().then(() => { if (rest) location.search = `?m=${rest}&spin`; else document.title = 'saved' }, e => { document.title = 'failed ' + e })
else if (query.has('shoot')) window.shoot().then(() => { if (rest) location.search = `?m=${rest}&shoot`; else document.title = 'saved' }, e => { document.title = 'failed ' + e })
else draw().then(() => { document.title = 'ready' })
