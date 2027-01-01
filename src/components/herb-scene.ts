/**
 * The floating medicine bottle on the login page: real-time 3D, drawn with three.js.
 * Everything is made in code (no picture files). The shapes are also used on the home page (herb-card.ts).
 */
import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'

const FOV = 28, DIST = 14
const GREEN = '#2c7560', CREAM = '#f7f3e6'
const rand = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647 })() // the same arrangement every time
const between = (a: number, b: number) => a + (b - a) * rand()

function paint(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = w; canvas.height = h
  draw(canvas.getContext('2d')!)
  const t = new THREE.CanvasTexture(canvas)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}
const leafMark = (c: CanvasRenderingContext2D, x: number, y: number, s: number, fill: string, vein: string) => {
  c.save(); c.translate(x, y); c.scale(s, s)
  c.fillStyle = fill; c.beginPath(); c.moveTo(-50, 55); c.bezierCurveTo(-72, -45, -5, -105, 95, -108); c.bezierCurveTo(98, 5, 30, 92, -50, 55); c.fill()
  c.strokeStyle = vein; c.lineWidth = 9; c.lineCap = 'round'; c.beginPath(); c.moveTo(-50, 55); c.quadraticCurveTo(-18, -10, 45, -55); c.stroke(); c.restore()
}

export function bottle() {
  const g = new THREE.Group()
  const p = [[0, -2], [0.86, -2], [0.96, -1.95], [1, -1.84], [1, 0.72], [0.97, 0.92], [0.86, 1.12], [0.68, 1.27], [0.58, 1.36], [0.56, 1.5], [0.56, 1.7]].map(([x, y]) => new THREE.Vector2(x, y))
  const curve = new THREE.SplineCurve(p.slice(4, 10)).getPoints(28)
  g.add(new THREE.Mesh(new THREE.LatheGeometry([...p.slice(0, 4), ...curve, p[10]], 72),
    new THREE.MeshPhysicalMaterial({ color: '#5e2a0a', roughness: 0.1, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 1.5, emissive: '#5a2406', emissiveIntensity: 0.3 })))

  const capMat = new THREE.MeshPhysicalMaterial({ color: '#1f5a48', roughness: 0.42, clearcoat: 0.35 })
  const cap = new THREE.Mesh(new THREE.LatheGeometry([[0, 2.2], [0.6, 2.2], [0.67, 2.16], [0.69, 2.08], [0.69, 1.52], [0.6, 1.5]].map(([x, y]) => new THREE.Vector2(x, y)).reverse(), 72), capMat)
  const ridges = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.022, 0.022, 0.5, 6), capMat, 56), m = new THREE.Matrix4()
  for (let i = 0; i < 56; i++) { const a = (i / 56) * Math.PI * 2; ridges.setMatrixAt(i, m.makeTranslation(Math.sin(a) * 0.692, 1.79, Math.cos(a) * 0.692)) }
  g.add(cap, ridges)

  const label = paint(2048, 660, (c) => {
    c.fillStyle = GREEN; c.fillRect(0, 0, 2048, 660)
    c.globalAlpha = 0.13
    for (const x of [130, 330, 530, 1518, 1718, 1918]) for (const y of [120, 330, 540]) leafMark(c, x, y, 0.55, CREAM, GREEN)
    c.globalAlpha = 1
    c.fillStyle = CREAM; c.fillRect(0, 22, 2048, 7); c.fillRect(0, 631, 2048, 7)
    leafMark(c, 1016, 158, 0.72, CREAM, GREEN)
    c.textAlign = 'center'; c.fillStyle = CREAM
    c.font = '700 178px "Anek Latin Variable", sans-serif'; c.fillText('Ayush', 1024, 372)
    c.font = '600 88px "Anek Latin Variable", sans-serif'; c.fillText('Ayurvedic', 1024, 462)
    c.fillStyle = '#e9bd68'; c.fillRect(874, 498, 300, 6)
    c.fillStyle = CREAM; c.font = '500 40px "Instrument Sans Variable", sans-serif'; c.fillText('Herbs, churna and tablets', 1024, 568)
  })
  const wrap = new THREE.Mesh(new THREE.CylinderGeometry(1.012, 1.012, 2.04, 96, 1, true), new THREE.MeshPhysicalMaterial({ map: label, roughness: 0.5, clearcoat: 0.25, clearcoatRoughness: 0.4 }))
  wrap.rotation.y = Math.PI; wrap.position.y = -0.58
  g.add(wrap)
  return g
}

/** Amla: a pale green fruit with six faint ribs. */
function amla() {
  const geo = new THREE.SphereGeometry(1, 64, 40), v = geo.attributes.position, p = new THREE.Vector3()
  for (let i = 0; i < v.count; i++) {
    p.fromBufferAttribute(v, i)
    const rib = Math.abs(Math.cos(Math.atan2(p.z, p.x) * 3)), side = 1 - p.y * p.y
    const r = 1 - 0.05 * side * Math.pow(1 - rib, 5) - 0.16 * Math.exp(-(1 - Math.abs(p.y)) * 22)
    v.setXYZ(i, p.x * r, p.y * r * 0.88, p.z * r)
  }
  geo.computeVertexNormals()
  const g = new THREE.Group()
  g.add(new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({ color: '#b9c653', roughness: 0.32, clearcoat: 0.6, clearcoatRoughness: 0.25, emissive: '#5d6b12', emissiveIntensity: 0.22 })))
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.07, 0.2, 8), new THREE.MeshStandardMaterial({ color: '#6f5a33', roughness: 0.9 }))
  stem.position.y = 0.8
  g.add(stem)
  return g
}

/** Tulsi leaf: toothed edge, folded along the middle and curling at the tip. */
function leaf() {
  const N = 48, W = 10, pos: number[] = [], uv: number[] = [], idx: number[] = []
  for (let i = 0; i <= N; i++) for (let j = 0; j <= W; j++) {
    const t = i / N, s = (j / W) * 2 - 1
    const w = 0.52 * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.8)), 0.85) * (1 + 0.07 * (((t * 15) % 1) - 0.5)) + 0.012
    pos.push(s * w, t * 2.2 - 1.1, 0.24 * Math.abs(s) * w * 2 - 0.42 * (t - 0.4) ** 2 + 0.03 * Math.sin(t * 18) * Math.abs(s))
    uv.push(j / W, t)
    if (i < N && j < W) { const a = i * (W + 1) + j; idx.push(a, a + 1, a + W + 1, a + 1, a + W + 2, a + W + 1) }
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals()
  const map = paint(256, 512, (c) => {
    const f = c.createLinearGradient(0, 512, 0, 0); f.addColorStop(0, '#2f7a3f'); f.addColorStop(1, '#6fae4e'); c.fillStyle = f; c.fillRect(0, 0, 256, 512)
    c.strokeStyle = '#b8d88b'; c.lineCap = 'round'; c.lineWidth = 7; c.beginPath(); c.moveTo(128, 512); c.lineTo(128, 0); c.stroke()
    c.lineWidth = 2.5; c.globalAlpha = 0.7
    for (let y = 470; y > 40; y -= 52) for (const d of [-1, 1]) { c.beginPath(); c.moveTo(128, y); c.quadraticCurveTo(128 + d * 60, y - 20, 128 + d * 126, y - 66); c.stroke() }
  })
  return new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({ map, side: THREE.DoubleSide, roughness: 0.45, clearcoat: 0.3 }))
}

function tablet() {
  const pts = [[0, -0.3], [0.8, -0.28], [0.94, -0.2], [1, -0.08], [1, 0.08], [0.94, 0.2], [0.8, 0.28], [0, 0.32]].map(([x, y]) => new THREE.Vector2(x, y))
  const map = paint(256, 256, (c) => {
    c.fillStyle = '#a9804f'; c.fillRect(0, 0, 256, 256)
    for (let i = 0; i < 900; i++) { c.fillStyle = ['#8a6236', '#c39a66', '#7c6b3a'][i % 3]; c.globalAlpha = 0.5; c.fillRect(rand() * 256, rand() * 256, 1 + rand() * 3, 1 + rand() * 3) }
  })
  return new THREE.Mesh(new THREE.LatheGeometry(pts, 48), new THREE.MeshStandardMaterial({ map, roughness: 0.75 }))
}

/** Shilajit: lumps of dark, glossy resin with broken faces. */
function shilajit() {
  const g = new THREE.Group(), mat = new THREE.MeshPhysicalMaterial({ color: '#2a1409', roughness: 0.42, clearcoat: 0.8, clearcoatRoughness: 0.28, envMapIntensity: 1.15 })
  for (const [x, y, z, size, k] of [[0, 0, 0, 1, 0], [0.92, -0.52, 0.25, 0.46, 4], [-0.78, 0.55, 0.3, 0.34, 9]]) {
    const geo = new THREE.SphereGeometry(1, 56, 40), v = geo.attributes.position, p = new THREE.Vector3()
    const cuts = Array.from({ length: 9 }, () => ({ n: new THREE.Vector3(between(-1, 1), between(-1, 1), between(-1, 1)).normalize(), d: between(0.8, 0.95) }))
    for (let i = 0; i < v.count; i++) {
      p.fromBufferAttribute(v, i)
      let q = 1 + 0.1 * Math.sin(p.x * 3 + k) * Math.sin(p.y * 4 + k) + 0.035 * Math.sin(p.z * 8 + p.x * 5) + 0.012 * Math.sin(p.x * 23 + k) * Math.sin(p.y * 19) * Math.sin(p.z * 21)
      for (const c of cuts) { const a = p.dot(c.n); if (a * q > c.d) q = q * 0.35 + (c.d / a) * 0.65 }
      v.setXYZ(i, p.x * q * 1.12, p.y * q * 0.86, p.z * q)
    }
    geo.computeVertexNormals()
    const lump = new THREE.Mesh(geo, mat); lump.position.set(x, y, z); lump.scale.setScalar(size)
    g.add(lump)
  }
  return g
}

/** A root along a bent line: thick at the top, thin at the end, with rings and small bumps. */
function root(points: number[][], thick: number, tip: number, rough: number, mat: THREE.Material) {
  const curve = new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z))), N = 64, M = 14
  const { normals, binormals } = curve.computeFrenetFrames(N), pos: number[] = [], uv: number[] = [], idx: number[] = [], c = new THREE.Vector3(), k = between(0, 9)
  for (let i = 0; i <= N; i++) {
    const t = i / N, end = Math.sqrt(Math.min(1, t * 14)) * Math.sqrt(Math.min(1, (1 - t) * 10))
    curve.getPointAt(t, c)
    for (let j = 0; j <= M; j++) {
      const a = (j / M) * Math.PI * 2, u = Math.cos(a), w = Math.sin(a)
      const size = end * (thick + (tip - thick) * t) * (1 + rough * (Math.sin(t * 70 + k) * 0.5 + Math.sin(t * 27 + u * 2 + k) + Math.sin(a * 3 + t * 9) * 0.7))
      pos.push(c.x + size * (u * normals[i].x + w * binormals[i].x), c.y + size * (u * normals[i].y + w * binormals[i].y), c.z + size * (u * normals[i].z + w * binormals[i].z))
      uv.push(j / M, t * 3)
      if (i < N && j < M) { const q = i * (M + 1) + j; idx.push(q, q + M + 1, q + 1, q + 1, q + M + 1, q + M + 2) }
    }
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals()
  return new THREE.Mesh(geo, mat)
}
const bark = (base: string, lines: string[], count: number) => {
  const map = paint(256, 256, (c) => {
    c.fillStyle = base; c.fillRect(0, 0, 256, 256)
    for (let i = 0; i < count; i++) { c.strokeStyle = lines[i % lines.length]; c.globalAlpha = between(0.15, 0.5); c.lineWidth = between(0.8, 2.6); const x = rand() * 256, y = rand() * 256; c.beginPath(); c.moveTo(x, y); c.lineTo(x + between(14, 70), y + between(-5, 5)); c.stroke() }
  })
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  return new THREE.MeshStandardMaterial({ map, roughness: 0.82, side: THREE.DoubleSide })
}

/** Safed musli: a bunch of cream, finger-like roots hanging from one crown. */
function musli() {
  const g = new THREE.Group(), mat = bark('#efe3c4', ['#cdb98c', '#fbf5e2', '#bfa674'], 170)
  for (const [x, z, len, bend] of [[-0.62, 0.1, 1.75, -0.2], [-0.3, 0.3, 2.1, 0.1], [0.04, -0.12, 2.3, -0.08], [0.36, 0.24, 1.95, 0.14], [0.68, 0, 1.6, 0.24]])
    g.add(root([[x * 0.22, 1.05, z * 0.3], [x * 0.75, 0.6, z], [x + bend * 0.5, 0.5 - len * 0.4, z * 1.2], [x * 1.1 - bend, 1 - len, z]], 0.16, 0.075, 0.035, mat))
  const crown = new THREE.Mesh(new THREE.SphereGeometry(0.21, 24, 16), bark('#a58a58', ['#7d6335', '#c9b07c'], 90)); crown.position.y = 1.06; crown.scale.y = 0.7
  g.add(crown)
  return g
}

/** Ashwagandha: one long tan root with side branches. */
function ashwagandha() {
  const g = new THREE.Group(), mat = bark('#b98d58', ['#8a6236', '#d9b480', '#6f4c27'], 260)
  g.add(root([[0.05, 1.25, 0], [-0.08, 0.6, 0.06], [0.08, -0.1, 0], [-0.02, -0.75, 0.1], [0.16, -1.45, 0]], 0.25, 0.035, 0.05, mat),
    root([[0, 0.55, 0.05], [0.34, 0.12, 0.16], [0.55, -0.5, 0.12], [0.86, -1.0, 0.2]], 0.13, 0.022, 0.05, mat),
    root([[0, 0.25, 0], [-0.34, -0.15, 0.1], [-0.5, -0.72, 0.2], [-0.78, -1.15, 0.12]], 0.12, 0.02, 0.05, mat),
    root([[0.04, -0.3, 0], [0.26, -0.72, -0.12], [0.36, -1.22, -0.1]], 0.075, 0.016, 0.05, mat))
  for (const [x, z] of [[0.02, 0.05], [0.14, -0.04]]) g.add(root([[x, 1.18, z], [x * 1.4, 1.45, z], [x * 2.6, 1.7, z * 2]], 0.06, 0.035, 0.03, mat))
  return g
}

export type Kind = 'amla' | 'leaf' | 'tablet' | 'shilajit' | 'musli' | 'ashwagandha'
/** kind, x, y, z, size, then x, y, size on a phone (left out there when missing). Bottle is 4.2 tall and 2 wide, centred on 0,0. */
const FLOATERS: [Kind, number, number, number, number, [number, number, number]?][] = [
  ['ashwagandha', 2.85, 1.75, -0.6, 0.62, [-1.38, 0.62, 0.42]], ['ashwagandha', -2.95, -0.95, -0.7, 0.5],
  ['musli', -2.9, 1.5, -0.6, 0.56, [1.5, 1.6, 0.4]], ['musli', 3.05, -1.2, -0.7, 0.5],
  ['shilajit', 3.05, 0.2, 0.1, 0.36, [-1.5, -1.95, 0.2]], ['shilajit', -2.35, -1.95, 0.5, 0.29],
  ['amla', -1.85, 0.75, 0.5, 0.38], ['amla', 1.8, -1.45, 0.9, 0.46, [1.6, -1.25, 0.34]], ['amla', 1.4, 1.95, -1, 0.28, [1.62, 0.45, 0.25]],
  ['leaf', -1.7, -0.7, 0.9, 0.58], ['leaf', 1.95, 0.7, 0.2, 0.62], ['leaf', -1.25, 2.05, -0.7, 0.52, [-1.2, 2.05, 0.46]], ['leaf', 0.75, -2.35, 1, 0.42, [0.9, -2.35, 0.36]],
  ['tablet', -1.4, -2.15, 0.6, 0.23], ['tablet', 2.2, -0.35, -0.4, 0.2], ['tablet', -2.55, 0.1, -0.6, 0.2], ['tablet', 1.75, 2.7, 0.2, 0.17, [0.8, 2.5, 0.16]],
]

export const makeParts = (): Record<Kind, THREE.Object3D> => ({ amla: amla(), leaf: leaf(), tablet: tablet(), shilajit: shilajit(), musli: musli(), ashwagandha: ashwagandha() })
/** A clear canvas with the light that suits glass, fruit and roots. */
export function studio() {
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true })
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 0.86
  const scene = new THREE.Scene()
  const pmrem = new THREE.PMREMGenerator(renderer), env = pmrem.fromScene(new RoomEnvironment(), 0.04)
  scene.environment = env.texture; scene.environmentIntensity = 0.75
  pmrem.dispose()
  const sun = new THREE.DirectionalLight('#fff3dc', 2.4); sun.position.set(-4, 6, 7)
  const rim = new THREE.DirectionalLight('#d9ffe9', 1.6); rim.position.set(6, 2, -4)
  scene.add(sun, rim)
  return { renderer, scene, env, sun }
}

interface Scene { canvas: HTMLCanvasElement; attach(host: HTMLElement, stage: HTMLElement): void; detach(): void; dispose(): void }

function create(): Scene {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
  const { renderer, scene, env, sun } = studio()
  let ratio = Math.min(devicePixelRatio, 1.75)
  const camera = new THREE.PerspectiveCamera(FOV, 1, 1, 40)
  camera.position.z = DIST

  const world = new THREE.Group(), hero = bottle()
  scene.add(world); world.add(hero)
  const parts = makeParts()
  const floaters = FLOATERS.map(([kind, x, y, z, size, mini], i) => {
    const o = parts[kind].clone()
    o.position.set(x, y, z); o.scale.setScalar(size); o.rotation.set(between(-0.6, 0.6), between(-0.7, 0.7), between(-1.2, 1.2))
    world.add(o)
    return { o, x, y, z, big: [x, y, size] as [number, number, number], mini, r: o.rotation.clone(), k: i * 1.7, speed: between(0.5, 0.85), turn: kind === 'leaf' || kind === 'musli' || kind === 'ashwagandha' ? 0.45 : 0.9 }
  })

  /* Churna: a cloud of fine powder drifting out from behind the bottle. */
  const phone = matchMedia('(max-width: 47.99rem)'), COUNT = phone.matches ? 260 : 620, dust = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ roughness: 0.8 }), COUNT)
  const shades = ['#c98a2b', '#a8641f', '#dba943', '#7d6a2f'].map((c) => new THREE.Color(c))
  const grains = Array.from({ length: COUNT }, (_, i) => {
    dust.setColorAt(i, shades[i % 4])
    const right = i % 5 < 3
    return { a: right ? between(-0.42, 0.62) : Math.PI + between(-0.35, 0.5), s: rand(), z: between(-1.2, 0.8), size: 0.007 + 0.026 * rand() ** 3, v: between(0.012, 0.03), up: between(-0.25, 0.25) }
  })
  dust.frustumCulled = false
  world.add(dust)

  /* Soft shadow on the ground. */
  const shade = paint(256, 256, (c) => { const f = c.createRadialGradient(128, 128, 0, 128, 128, 128); f.addColorStop(0, 'rgba(24,60,46,.5)'); f.addColorStop(1, 'rgba(24,60,46,0)'); c.fillStyle = f; c.fillRect(0, 0, 256, 256) })
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 0.75), new THREE.MeshBasicMaterial({ map: shade, transparent: true, depthWrite: false, toneMapped: false }))
  shadow.position.set(0.15, -2.75, -1.2)
  world.add(shadow)

  /* Out-of-focus pieces close to the camera: each is drawn once, blurred, then moved as a flat picture. */
  const near = ([['leaf', -3.45, -2.2, 1.9, 0.6], ['amla', 3.3, -2.5, 1.55, 0.4]] as const).map(([kind, x, y, size, tilt], i) => {
    const s = new THREE.Scene(), o = parts[kind].clone(), cam = new THREE.PerspectiveCamera(30, 1, 0.1, 20)
    s.environment = env.texture; s.add(o, sun.clone()); o.rotation.set(0.5, -0.6, tilt); cam.position.z = 5.4
    renderer.setPixelRatio(1); renderer.setSize(384, 384, false); renderer.render(s, cam)
    const map = paint(384, 384, (c) => { c.filter = 'blur(11px)'; c.drawImage(renderer.domElement, 0, 0) })
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthTest: false, toneMapped: false }))
    sprite.scale.setScalar(size); sprite.position.set(x, y, 1.6); sprite.renderOrder = 2
    world.add(sprite)
    return { sprite, x, y, k: i * 2.4 }
  })

  let host: HTMLElement | null = null, stage: HTMLElement | null = null, frame = 0, begin = 0, clock = 0, last = 0, small = false
  const aim = { x: 0, y: 0 }, look = { x: 0, y: 0 }, m = new THREE.Matrix4(), q = new THREE.Quaternion(), at = new THREE.Vector3(), sz = new THREE.Vector3()
  const canvas = renderer.domElement
  canvas.className = 'herb-canvas'

  function layout() {
    if (!host || !stage) return
    const h = host.getBoundingClientRect(), s = stage.getBoundingClientRect()
    if (!h.width || !h.height) return
    small = phone.matches
    renderer.setPixelRatio(ratio); renderer.setSize(h.width, h.height, false)
    camera.aspect = h.width / h.height; camera.updateProjectionMatrix()
    const unit = (2 * Math.tan((FOV * Math.PI) / 360) * DIST) / h.height // world size of one pixel
    world.position.set((s.left + s.width / 2 - h.left - h.width / 2) * unit, -(s.top + s.height / 2 - h.top - h.height / 2) * unit, 0)
    world.scale.setScalar((Math.min(s.height / 5.4, s.width / (small ? 2.6 : 5.2))) * unit)
    // A phone has its own arrangement, clear of the words. On a narrow panel the outer pieces move in.
    const reach = h.width / 2 * unit / world.scale.x - 0.3
    for (const f of floaters) {
      const [x, y, size] = (small && f.mini) || f.big
      f.o.visible = !small || !!f.mini
      f.x = small ? x : Math.max(-reach, Math.min(reach, x)); f.y = y
      f.o.scale.setScalar(size)
    }
    near[0].sprite.visible = !small
    draw(clock)
  }
  function draw(t: number) {
    const inn = calm ? 1 : 1 - Math.pow(1 - Math.min(1, t / 1.5), 4)
    look.x += (aim.x - look.x) * 0.05; look.y += (aim.y - look.y) * 0.05
    hero.position.y = Math.sin(t * 0.9) * 0.1 - (1 - inn) * 1.6
    hero.rotation.set(0.1 + look.y * 0.14 + Math.sin(t * 0.6) * 0.02, -0.28 + Math.sin(t * 0.45) * 0.2 + look.x * 0.4 - (1 - inn) * 2.6, -0.15 + Math.sin(t * 0.7) * 0.025)
    shadow.scale.setScalar(inn * (1 - hero.position.y * 0.5))
    for (const f of floaters) {
      const depth = 0.12 + f.z * 0.12, out = 0.25 + 0.75 * inn
      f.o.position.set(f.x * out + Math.cos(t * f.speed * 0.7 + f.k) * 0.09 + look.x * depth, f.y * out + Math.sin(t * f.speed + f.k) * 0.15 - look.y * depth, f.z)
      f.o.rotation.set(f.r.x + Math.sin(t * 0.5 + f.k) * f.turn * 0.5, f.r.y + (f.turn > 0.5 ? t * 0.35 : Math.sin(t * 0.4 + f.k) * 0.6), f.r.z + Math.sin(t * 0.35 + f.k) * f.turn * 0.35)
    }
    grains.forEach((g, i) => {
      const s = (g.s + t * g.v) % 1, d = 0.75 + s * 2.5 * inn, left = Math.cos(g.a) < 0
      at.set(Math.cos(g.a) * d + look.x * 0.1, Math.sin(g.a) * d * 0.75 + 0.1 + (left ? -0.35 : 0.25) + Math.sin(t * 0.6 + i) * 0.05 + g.up * s, g.z)
      const fade = Math.min(1, s * 6, (1 - s) * 3) * (small && left ? 0 : 1)
      dust.setMatrixAt(i, m.compose(at, q, sz.setScalar(g.size * fade * inn)))
    })
    dust.instanceMatrix.needsUpdate = true
    for (const n of near) { n.sprite.position.set(n.x + look.x * 0.45 + Math.cos(t * 0.4 + n.k) * 0.1, n.y - look.y * 0.35 + Math.sin(t * 0.55 + n.k) * 0.22, 1.6); n.sprite.material.rotation = Math.sin(t * 0.3 + n.k) * 0.22; n.sprite.material.opacity = inn }
    renderer.render(scene, camera)
  }

  let slow = 0, counted = 0
  function tick(now: number) {
    frame = requestAnimationFrame(tick)
    const dt = last ? now - last : 16
    last = now
    clock = (begin += Math.min(dt, 50) / 1000)
    draw(clock)
    // On a weak phone: first draw fewer pixels, then stop on a still picture.
    if (dt < 400) { counted++; slow += dt }
    if (counted === 50) {
      if (slow / counted > 45 && clock > 1.6) {
        if (ratio > 1) { ratio = 1; layout() } else { cancelAnimationFrame(frame); frame = 0 }
      }
      counted = slow = 0
    }
  }
  const move = (e: PointerEvent) => { aim.x = (e.clientX / innerWidth) * 2 - 1; aim.y = (e.clientY / innerHeight) * 2 - 1 }
  const resize = new ResizeObserver(layout)

  return {
    canvas,
    attach(h, s) {
      host = h; stage = s
      h.append(canvas); resize.observe(h); layout()
      if (calm) return
      addEventListener('pointermove', move, { passive: true })
      last = 0; frame = requestAnimationFrame(tick)
    },
    detach() { cancelAnimationFrame(frame); frame = 0; resize.disconnect(); removeEventListener('pointermove', move); canvas.remove(); host = stage = null },
    dispose() {
      const free = (o: THREE.Object3D) => { const x = o as THREE.Mesh; x.geometry?.dispose(); for (const mat of [x.material].flat()) { if (!mat) continue; (mat as THREE.MeshStandardMaterial).map?.dispose(); mat.dispose() } }
      scene.traverse(free); env.dispose(); renderer.dispose(); renderer.forceContextLoss()
    },
  }
}

/* One scene is kept while moving between Log in and Forgot password, and freed soon after leaving them. */
let current: Scene | null = null, timer: ReturnType<typeof setTimeout>
export async function showHerbs(host: HTMLElement, stage: HTMLElement): Promise<() => void> {
  await Promise.all([document.fonts.load('700 100px "Anek Latin Variable"'), document.fonts.load('500 40px "Instrument Sans Variable"')]).catch(() => {})
  clearTimeout(timer)
  const scene = (current ??= create())
  scene.attach(host, stage)
  return () => { scene.detach(); clearTimeout(timer); timer = setTimeout(() => { if (current === scene && !scene.canvas.isConnected) { scene.dispose(); current = null } }, 2000) }
}
