// Three cursors (the mouse, and two driven by the keyboard) on one surface, one pointer field.
// The target fills with a gauge while any cursor holds it; nobody is "the" pointer.
import { createGauge, createPointerField, insideOf } from '../../dist/index.js'

const stage = document.getElementById('stage')
const target = document.getElementById('target')
const pct = document.getElementById('pct')
const status = document.getElementById('status')

const gauge = createGauge({ fillMs: 2000, drainMs: 1000, now: () => performance.now() })
gauge.on('full', () => { target.classList.add('full'); status.textContent = 'Full!' })
gauge.on('empty', () => { target.classList.remove('full'); status.textContent = '' })

// `map` is the hook of a calibrated surface (a projected wall, a homography): here the stage's own box,
// and anything outside it is off the surface.
const field = createPointerField({
  map: (x, y) => {
    const r = stage.getBoundingClientRect()
    const inside = x >= r.left && x <= r.right && y >= r.top && y <= r.bottom
    return inside ? { x, y } : null
  },
  targetAt: (x, y) => {
    const r = target.getBoundingClientRect()
    const over = Math.hypot(x - (r.left + r.width / 2), y - (r.top + r.height / 2)) <= r.width / 2
    return over ? target : null
  },
})

// The press only keeps the cursor on the target; the gauge decides when it is full.
const onTarget = new Map()   // actor -> the target its press began on
field.on('press', (e) => {
  onTarget.set(e.actor, e.target ?? null)
  return e.target ? { sticky: true, holdMs: null, inside: insideOf(e.target, 0) } : undefined
})

const COLORS = { mouse: '#f0965e', ann: '#5ad151', bob: '#57c0f3' }
const dots = new Map()
const dotOf = (actor) => {
  let d = dots.get(actor)
  if (!d) {
    d = document.createElement('div')
    d.className = 'cursor'
    d.style.setProperty('--c', COLORS[actor])
    d.innerHTML = `<small>${actor}</small>`
    stage.append(d)
    dots.set(actor, d)
  }
  return d
}

// The mouse.
addEventListener('pointermove', (e) => field.move('mouse', e.clientX, e.clientY))
addEventListener('pointerdown', (e) => { field.move('mouse', e.clientX, e.clientY); field.down('mouse') })
addEventListener('pointerup', () => field.up('mouse'))

// Two keyboard cursors: held keys give a direction, the action key is the button.
const keys = new Set()
const KEYS = {
  ann: { left: 'KeyA', right: 'KeyD', up: 'KeyW', down: 'KeyS', act: 'Space', at: [0.25, 0.5] },
  bob: { left: 'ArrowLeft', right: 'ArrowRight', up: 'ArrowUp', down: 'ArrowDown', act: 'Enter', at: [0.75, 0.5] },
}
const pos = {}
const r0 = stage.getBoundingClientRect()
for (const [actor, k] of Object.entries(KEYS)) pos[actor] = { x: r0.left + r0.width * k.at[0], y: r0.top + r0.height * k.at[1] }
addEventListener('keydown', (e) => { if (Object.values(KEYS).some((k) => Object.values(k).includes(e.code))) { keys.add(e.code); e.preventDefault() } })
addEventListener('keyup', (e) => keys.delete(e.code))

let last = performance.now()
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now
  for (const [actor, k] of Object.entries(KEYS)) {
    const p = pos[actor]
    p.x += ((keys.has(k.right) ? 1 : 0) - (keys.has(k.left) ? 1 : 0)) * 420 * dt
    p.y += ((keys.has(k.down) ? 1 : 0) - (keys.has(k.up) ? 1 : 0)) * 420 * dt
    field.move(actor, p.x, p.y)
    // `down` and `up` are the button's edges: a key still held after its press ended (it left the target)
    // must not press again, so only a change of the key calls them.
    const held = keys.has(k.act)
    if (held !== k.held) { k.held = held; if (held) field.down(actor); else field.up(actor) }
  }
  // The gauge is held by every cursor that is down on the target (a press that left is no longer down).
  for (const p of field.pointers()) {
    const d = dotOf(p.actor)
    const r = stage.getBoundingClientRect()
    d.style.transform = `translate(${p.x - r.left}px, ${p.y - r.top}px)`
    d.classList.toggle('down', p.isDown)
    if (p.isDown && onTarget.get(p.actor) === target) gauge.hold(p.actor); else gauge.release(p.actor)
  }
  const v = gauge.read()
  target.style.setProperty('--p', String(v))
  pct.textContent = `${Math.round(v * 100)}%`
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)
