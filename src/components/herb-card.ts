/**
 * Ayurvedic medicines floating behind a card: real-time 3D, always moving.
 * They find the free places between the words by themselves, so no figure is ever covered,
 * and glide to new places when the figures change. One unit is one pixel of the card.
 */
import * as THREE from 'three'
import { bottle, makeParts, studio, type Kind } from './herb-scene'

/** kind, half height of the shape as modelled, largest half height on the card in pixels. The first ones get the best places. */
const PIECES: ['bottle' | Kind, number, number][] = [
  ['bottle', 2.15, 66], ['ashwagandha', 1.75, 48], ['amla', 1, 26], ['musli', 1.25, 42], ['leaf', 1.15, 32], ['shilajit', 1.55, 28],
  ['tablet', 1, 14], ['leaf', 1.15, 26], ['amla', 1, 19], ['tablet', 1, 12], ['leaf', 1.15, 20], ['tablet', 1, 10],
]
const GAP = 6, GRAINS = 90
interface Box { l: number; t: number; r: number; b: number }

/** Everything on the card that must stay readable, in card pixels. */
function solids(card: HTMLElement, host: HTMLElement) {
  const o = host.getBoundingClientRect(), out: Box[] = []
  const add = (r: DOMRect) => { if (r.width && r.height) out.push({ l: r.left - o.left, t: r.top - o.top, r: r.right - o.left, b: r.bottom - o.top }) }
  const words = document.createTreeWalker(card, NodeFilter.SHOW_TEXT), range = document.createRange()
  while (words.nextNode()) { range.selectNodeContents(words.currentNode); for (const r of range.getClientRects()) add(r) }
  card.querySelectorAll('button, .skeleton, [data-solid]').forEach((e) => add(e.getBoundingClientRect()))
  return out
}

function create() {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
  const { renderer, scene, env } = studio()
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -600, 600)
  const parts = makeParts()
  const pieces = PIECES.map(([kind, half, max], i) => {
    const o = new THREE.Group(), shape = kind === 'bottle' ? bottle() : parts[kind].clone()
    o.add(shape); o.visible = false; scene.add(o)
    return { kind, half, max, o, k: i * 1.9, x: 0, y: 0, size: 0, sway: 0, to: { x: 0, y: 0, size: 0 } }
  })
  const dust = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ roughness: 0.8 }), GRAINS)
  const shades = ['#c98a2b', '#a8641f', '#dba943', '#7d6a2f'].map((c) => new THREE.Color(c))
  const grains = Array.from({ length: GRAINS }, (_, i) => { dust.setColorAt(i, shades[i % 4]); return { x: Math.random(), y: Math.random(), size: 0.5 + Math.random() ** 3 * 1.3, speed: 0.012 + Math.random() * 0.02, k: i } })
  dust.frustumCulled = false; dust.position.z = -300
  scene.add(dust)

  const canvas = renderer.domElement
  canvas.className = 'herb-canvas'
  let host: HTMLElement | null = null, card: HTMLElement | null = null, w = 0, h = 0, frame = 0, clock = 0, last = 0, started = false
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), at = new THREE.Vector3(), sz = new THREE.Vector3()

  /** Gives each piece the roomiest free place that is left. A piece without room is not shown. */
  function plan() {
    if (!host || !card) return
    const box = host.getBoundingClientRect()
    if (!box.width || !box.height) return
    if (box.width !== w || box.height !== h) {
      w = box.width; h = box.height
      renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setSize(w, h, false)
      Object.assign(camera, { left: 0, right: w, top: 0, bottom: -h }); camera.updateProjectionMatrix()
    }
    const words = solids(card, host), placed: { x: number; y: number; r: number }[] = []
    for (const p of pieces) {
      const inside = p.kind === 'bottle' ? 1.05 : 0.35 // small pieces may be cut by the card's edge, the bottle not
      let best = { score: 0, x: 0, y: 0, room: 0 }
      for (let y = 4; y < h; y += 7) for (let x = 4; x < w; x += 7) {
        let room = Math.min(x, y, w - x, h - y) / inside
        for (const b of words) { const d = Math.hypot(Math.max(b.l - x, 0, x - b.r), Math.max(b.t - y, 0, y - b.b)) - GAP; if (d < room) room = d; if (room < 8) break }
        if (room < 8) continue
        let apart = 200
        for (const o of placed) apart = Math.min(apart, Math.hypot(o.x - x, o.y - y) - o.r)
        room = Math.min(room, apart - 4)
        const score = Math.min(room, p.max * 1.15) + Math.min(apart, 120) * 0.06
        if (room >= 8 && score > best.score) best = { score, x, y, room }
      }
      const size = Math.min(p.max, best.room * 0.88)
      if (best.room && size > Math.max(7, p.max * 0.45)) {
        placed.push({ x: best.x, y: best.y, r: size })
        if (!p.size) { p.x = best.x; p.y = best.y } // the first time it grows in place
        p.to = { x: best.x, y: best.y, size }; p.sway = Math.min(7, (best.room - size) * 0.9)
      } else p.to = { ...p.to, size: 0 }
    }
    if (calm || !started) { if (calm) for (const p of pieces) Object.assign(p, p.to); started = true; draw(0) }
  }

  function draw(dt: number) {
    const t = clock, near = 1 - Math.exp(-dt * 2.6)
    for (const p of pieces) {
      p.x += (p.to.x - p.x) * near; p.y += (p.to.y - p.y) * near; p.size += (p.to.size - p.size) * near
      p.o.visible = p.size > 1
      p.o.position.set(p.x + Math.cos(t * 0.55 + p.k) * p.sway, -p.y + Math.sin(t * 0.8 + p.k) * p.sway, 0)
      p.o.scale.setScalar(p.size / p.half)
      if (p.kind === 'bottle') p.o.rotation.set(0.1, -0.1 + Math.sin(t * 0.5) * 0.5, -0.16 + Math.sin(t * 0.7) * 0.07)
      else if (p.kind === 'amla' || p.kind === 'tablet' || p.kind === 'shilajit') p.o.rotation.set(0.7 + Math.sin(t * 0.5 + p.k) * 0.5, t * 0.5 + p.k, Math.sin(t * 0.4 + p.k) * 0.6)
      else p.o.rotation.set(Math.sin(t * 0.6 + p.k) * 0.35, Math.sin(t * 0.45 + p.k) * 0.7, p.k * 0.5 + Math.sin(t * 0.4 + p.k) * 0.35)
    }
    grains.forEach((g, i) => {
      const up = (g.y + t * g.speed) % 1
      at.set(g.x * w + Math.sin(t * 0.5 + g.k) * 9, -h * (1 - up), 0)
      dust.setMatrixAt(i, m.compose(at, q, sz.setScalar(g.size * Math.min(1, up * 6, (1 - up) * 6))))
    })
    dust.instanceMatrix.needsUpdate = true
    renderer.render(scene, camera)
  }
  // 30 pictures a second look smooth at this slow speed, and use half the battery.
  function tick(now: number) {
    frame = requestAnimationFrame(tick)
    const dt = last ? now - last : 33
    if (dt < 30) return
    last = now
    const s = Math.min(dt, 100) / 1000
    clock += s; draw(s)
  }
  const run = (on: boolean) => { cancelAnimationFrame(frame); frame = 0; last = 0; if (on && !calm) frame = requestAnimationFrame(tick) }

  let soon = 0
  const replan = () => { cancelAnimationFrame(soon); soon = requestAnimationFrame(plan) }
  const resize = new ResizeObserver(replan), words = new MutationObserver(replan)
  const seen = new IntersectionObserver(([e]) => run(e.isIntersecting)) // rests while scrolled away

  return {
    canvas,
    attach(to: HTMLElement) {
      host = to; card = to.parentElement!
      to.append(canvas); plan()
      resize.observe(to); seen.observe(to); words.observe(card, { childList: true, characterData: true, subtree: true })
    },
    detach() { run(false); cancelAnimationFrame(soon); resize.disconnect(); words.disconnect(); seen.disconnect(); canvas.remove(); host = card = null },
    dispose() {
      scene.traverse((o) => { const x = o as THREE.Mesh; x.geometry?.dispose(); for (const mat of [x.material].flat()) { if (!mat) continue; (mat as THREE.MeshStandardMaterial).map?.dispose(); mat.dispose() } })
      env.dispose(); renderer.dispose(); renderer.forceContextLoss()
    },
  }
}

/* Kept for a minute after leaving Home, so coming back shows it at once. */
let current: ReturnType<typeof create> | null = null, timer: ReturnType<typeof setTimeout>
export async function showCardHerbs(host: HTMLElement): Promise<() => void> {
  await Promise.all([document.fonts.load('700 100px "Anek Latin Variable"'), document.fonts.load('500 40px "Instrument Sans Variable"')]).catch(() => {})
  clearTimeout(timer)
  const scene = (current ??= create())
  scene.attach(host)
  return () => {
    if (host.contains(scene.canvas)) scene.detach()
    clearTimeout(timer); timer = setTimeout(() => { if (current === scene && !scene.canvas.isConnected) { scene.dispose(); current = null } }, 60_000)
  }
}
