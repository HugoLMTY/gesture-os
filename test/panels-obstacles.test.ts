import { test, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { effectScope, nextTick, ref } from 'vue'
import { avoidZones, obstacleBounds, passThrough, penetration, snapToObstacles } from '../src/panels/geometry.ts'
import { createPanelsCore, type PanelRefusal } from '../src/panels/store.ts'
import { createPanels, markObstacle } from '../src/panels/dom.ts'
import { usePanelObstacle, vPanelObstacle } from '../src/panels/vue.ts'
import { createGestures } from '../src/gestures.ts'

// ---- geometry ----

test('avoidZones: a free place stays, a covered one goes to the nearest free side', () => {
  const size = { width: 200, height: 100 }
  const bar = { x: 100, y: 500, width: 600, height: 60 } // a band at the bottom
  assert.deepEqual(avoidZones({ x: 300, y: 300 }, size, [bar]), { x: 300, y: 300 })
  // Mostly above the band: pushed up, against it.
  assert.deepEqual(avoidZones({ x: 300, y: 430 }, size, [bar]), { x: 300, y: 400 })
  // Over the band's left end: pushed left (100 px) or up (80 px): up.
  assert.deepEqual(avoidZones({ x: 0, y: 480 }, size, [bar]), { x: 0, y: 400 })
  // Further left: pushed left (50 px) rather than up (70 px) or down (90 px).
  assert.deepEqual(avoidZones({ x: -50, y: 470 }, size, [bar]), { x: -100, y: 470 })
  // With the host's clamp, the push left is not possible: up.
  const fit = (p: { x: number; y: number }) => ({ x: Math.max(8, Math.min(592, p.x)), y: Math.max(8, Math.min(492, p.y)) })
  assert.deepEqual(avoidZones({ x: -50, y: 470 }, size, [bar], fit), { x: 8, y: 400 })
})

test('avoidZones: a push that lands on another zone goes on, and nowhere free gives the least covered place', () => {
  const size = { width: 100, height: 100 }
  const a = { x: 100, y: 100, width: 100, height: 100 }
  const b = { x: 0, y: 100, width: 100, height: 100 }
  // Pushed left of `a` lands on `b`: it goes above or below them instead, or right of a.
  const p = avoidZones({ x: 110, y: 100 }, size, [a, b])
  assert.ok([a, b].every((z) => !(p.x < z.x + z.width && p.x + 100 > z.x && p.y < z.y + z.height && p.y + 100 > z.y)), JSON.stringify(p))
  assert.deepEqual(p, { x: 200, y: 100 })
  // A host fully covered: it stays where it covers the least.
  const fit = (q: { x: number; y: number }) => ({ x: Math.max(0, Math.min(0, q.x)), y: Math.max(0, Math.min(0, q.y)) })
  assert.deepEqual(avoidZones({ x: 0, y: 0 }, size, [{ x: 0, y: 0, width: 100, height: 100 }], fit), { x: 0, y: 0 })
})

test('snapToObstacles: flush with the gap, then lined up with an edge or the centre', () => {
  const o = { rect: { x: 200, y: 500, width: 400, height: 60 }, gap: 8, snap: true }
  assert.deepEqual(obstacleBounds(o), { x: 192, y: 492, width: 416, height: 76 })
  const size = { width: 200, height: 100 }
  // 10 px above the gap, 6 px right of the band's left edge.
  assert.deepEqual(snapToObstacles({ x: 206, y: 382 }, size, [o], 16), { x: 200, y: 392 })
  // Its right side near the band's right edge.
  assert.deepEqual(snapToObstacles({ x: 390, y: 392 }, size, [o], 16), { x: 400, y: 392 })
  // Its centre near the band's centre.
  assert.deepEqual(snapToObstacles({ x: 305, y: 392 }, size, [o], 16), { x: 300, y: 392 })
  // Too far: nothing.
  assert.deepEqual(snapToObstacles({ x: 260, y: 300 }, size, [o], 16), { x: null, y: null })
  // `snap: false`: nothing.
  assert.deepEqual(snapToObstacles({ x: 206, y: 382 }, size, [{ ...o, snap: false }], 16), { x: null, y: null })
  // Beside it (to its left): flush on x, lined up on its top.
  assert.deepEqual(snapToObstacles({ x: -15, y: 505 }, { width: 200, height: 40 }, [o], 16), { x: -8, y: 500 })
})

// ---- the store ----

const BAR = { x: 100, y: 500, width: 600, height: 60 }

function rig(def: Record<string, unknown> = {}) {
  const core = createPanelsCore({ autosave: false })
  core.setHostBox({ width: 800, height: 600 })
  const panel = core.define({ id: 'a', width: 200, ...def })
  core.reportGeometry('a', { width: 200, height: 100 })
  const seen: PanelRefusal[] = []
  core.on('refused', (r) => seen.push(r))
  core.on('change', () => {
    const s = panel.state
    const r = panel.rect
    core.reportGeometry('a', { width: s.width ?? r.width, height: s.height ?? r.height })
  })
  return { core, panel, seen }
}

test('a placed panel never shows over an obstacle, and goes back to its place once it is gone', () => {
  const { core, panel } = rig()
  panel.moveTo(300, 420)
  assert.deepEqual([panel.rect.x, panel.rect.y], [300, 420])
  core.setObstacle('bar', BAR)
  // Shown 8 px above the band; the chosen place is kept in the draft.
  assert.deepEqual([panel.rect.x, panel.rect.y], [300, 392])
  assert.deepEqual([panel.state.x, panel.state.y], [300, 420])
  core.setObstacle('bar', null)
  assert.deepEqual([panel.rect.x, panel.rect.y], [300, 420])
})

test('an expanded or taller panel moves off the obstacle; gap 0 keeps it flush', () => {
  const { core, panel } = rig()
  core.setObstacle('bar', BAR, { gap: 0 })
  panel.moveTo(300, 380)
  assert.equal(panel.rect.y, 380)
  core.reportGeometry('a', { width: 200, height: 200 }) // the content grew
  assert.equal(panel.rect.y, 300)
})

test('a drag slides around a wall and crosses it past half way; the place stored is the place shown', () => {
  const { core, panel, seen } = rig()
  core.setObstacle('bar', { x: 300, y: 200, width: 200, height: 200 }, { pass: false })
  panel.moveTo(40, 250)
  // Pushed right into the block: stops 8 px before it.
  panel.moveTo(150, 250, { source: 'pointer' })
  assert.deepEqual([panel.rect.x, panel.rect.y], [92, 250])
  assert.deepEqual([panel.state.x, panel.state.y], [92, 250])
  assert.equal(seen.at(-1)?.reason, 'obstacle')
  assert.equal(seen.at(-1)?.edge, 'right')
  assert.equal(seen.at(-1)?.fresh, true)
  panel.moveTo(160, 250, { source: 'pointer' })
  assert.equal(seen.at(-1)?.fresh, false) // the same contact
  // Further than half way through: it goes below the block (nearer than its far side).
  panel.moveTo(330, 330, { source: 'pointer' })
  assert.deepEqual([panel.rect.x, panel.rect.y], [330, 408])
})

test('arrow keys stop at the obstacle, reported as refused', () => {
  const { core, panel, seen } = rig()
  core.setObstacle('bar', BAR)
  panel.moveTo(300, 380)
  panel.moveBy(0, 16, { source: 'key' })
  assert.equal(panel.rect.y, 392)
  panel.moveBy(0, 16, { source: 'key' })
  assert.equal(panel.rect.y, 392)
  assert.deepEqual(seen.at(-1), { id: 'a', kind: 'move', edge: 'bottom', reason: 'obstacle', source: 'key', requested: 16, granted: 0, fresh: true })
})

test('the end of a drag sticks to the obstacle and lines up with its edge; the host edge wins on the other axis', () => {
  const { core, panel } = rig()
  core.setObstacle('bar', BAR)
  panel.moveTo(106, 380, { snap: true })
  assert.deepEqual([panel.rect.x, panel.rect.y], [100, 392])
  // Near the host's left edge but lined up with nothing of the band on x: the host's edge.
  core.setObstacle('bar', { x: 300, y: 500, width: 400, height: 60 })
  panel.moveTo(12, 380, { snap: true })
  assert.deepEqual([panel.rect.x, panel.rect.y], [8, 380])
  // `snap: false`: only kept out of it.
  core.setObstacle('bar', BAR, { snap: false })
  panel.moveTo(106, 380, { snap: true })
  assert.deepEqual([panel.rect.x, panel.rect.y], [106, 380])
})

test('a resize stops at an obstacle to the right or below (canGrow says so), never under the minimum', () => {
  const { core, panel, seen } = rig({ resize: 'xy' })
  core.setObstacle('side', { x: 400, y: 0, width: 100, height: 600 })
  panel.moveTo(100, 100)
  panel.resizeTo(400, undefined, { source: 'pointer' })
  assert.equal(panel.rect.width, 292)
  assert.equal(panel.state.canGrow.right, false)
  assert.equal(seen.at(-1)?.reason, 'obstacle')
  assert.equal(seen.at(-1)?.edge, 'right')
  core.setObstacle('side', null)
  core.setObstacle('band', BAR)
  panel.resizeTo(200, 450)
  assert.equal(panel.rect.height, 392)
  assert.equal(panel.state.canGrow.bottom, false)
})

test('automatic placement keeps out of obstacles, even when the host is crowded', () => {
  const core = createPanelsCore({ autosave: false })
  core.setHostBox({ width: 400, height: 300 })
  const a = core.define({ id: 'a', width: 200, defaultPosition: { anchor: 'bottom-left', x: 8, y: 8 } })
  core.reportGeometry('a', { width: 200, height: 100 })
  assert.deepEqual([a.rect.x, a.rect.y], [8, 192])
  core.setObstacle('bar', { x: 0, y: 240, width: 400, height: 60 })
  assert.deepEqual([a.rect.x, a.rect.y], [8, 132])
  assert.equal(core.obstacles.get('bar')?.gap, 8)
})

test('setObstacle: whole pixels outwards, nothing new = no change event, bad rectangles remove it', () => {
  const { core } = rig()
  let changes = 0
  core.on('change', () => { changes++ })
  core.setObstacle('x', { x: 10.4, y: 20.6, width: 30.2, height: 5 })
  assert.deepEqual(core.obstacles.get('x')?.rect, { x: 10, y: 20, width: 31, height: 6 })
  const after = changes
  core.setObstacle('x', { x: 10.4, y: 20.6, width: 30.2, height: 5 })
  assert.equal(changes, after)
  core.setObstacle('x', { x: 0, y: 0, width: 0, height: 10 })
  assert.equal(core.obstacles.has('x'), false)
  core.setObstacle('', { x: 0, y: 0, width: 10, height: 10 })
  assert.equal(core.obstacles.size, 0)
})

// ---- the DOM controller ----

type Fn = (ev: unknown) => void
class El {
  listeners = new Map<string, Set<Fn>>()
  attrs = new Map<string, string>()
  style: Record<string, string> = {}
  parentElement: El | null = null
  isConnected = true
  box = { left: 0, top: 0, width: 0, height: 0 }
  offsetWidth = 0
  offsetHeight = 0
  clientWidth = 0
  clientHeight = 0
  clientLeft = 0
  clientTop = 0
  constructor(props: Partial<El> = {}) { Object.assign(this, props) }
  append(c: El) { c.parentElement = this; return c }
  addEventListener(t: string, f: Fn) { (this.listeners.get(t) ?? this.listeners.set(t, new Set()).get(t)!).add(f) }
  removeEventListener(t: string, f: Fn) { this.listeners.get(t)?.delete(f) }
  count() { return [...this.listeners.values()].reduce((n, s) => n + s.size, 0) }
  hasAttribute(n: string) { return this.attrs.has(n) }
  getAttribute(n: string) { return this.attrs.get(n) ?? null }
  setAttribute(n: string, v: string) { this.attrs.set(n, v) }
  removeAttribute(n: string) { this.attrs.delete(n) }
  contains(n: unknown) { return n === this }
  closest() { return null }
  querySelector() { return null }
  querySelectorAll() { return [] }
  getBoundingClientRect() {
    const b = this.box
    return { left: b.left, top: b.top, width: b.width, height: b.height, right: b.left + b.width, bottom: b.top + b.height }
  }
  getAnimations() { return [] }
}

class FakeObserver {
  static all: FakeObserver[] = []
  observed = new Set<unknown>()
  disconnected = false
  cb: () => void
  constructor(cb: () => void) { this.cb = cb; FakeObserver.all.push(this) }
  observe(el: unknown) { this.observed.add(el) }
  unobserve(el: unknown) { this.observed.delete(el) }
  disconnect() { this.disconnected = true; this.observed.clear() }
}
const original = (globalThis as { ResizeObserver?: unknown }).ResizeObserver
beforeEach(() => { FakeObserver.all = []; (globalThis as { ResizeObserver?: unknown }).ResizeObserver = FakeObserver })
afterEach(() => { (globalThis as { ResizeObserver?: unknown }).ResizeObserver = original })

function domRig() {
  const frames: (() => void)[] = []
  const frame = (cb: () => void) => { frames.push(cb); return () => { const i = frames.indexOf(cb); if (i >= 0) frames.splice(i, 1) } }
  const runFrames = () => { while (frames.length) frames.shift()!() }
  const win = new El()
  const g = createGestures({ setTimer: () => 0, clearTimer: () => undefined, ticker: () => () => undefined })
  // The host sits at (50, 40) on the page, with a 2 px border.
  const host = new El({ box: { left: 50, top: 40, width: 804, height: 604 }, clientWidth: 800, clientHeight: 600, clientLeft: 2, clientTop: 2 })
  const panels = createPanels({ autosave: false, window: win as never, frame, gestures: g })
  const root = host.append(new El({ offsetWidth: 200, offsetHeight: 100 }))
  const panel = panels.define({ id: 'a', width: 200 })
  panel.mount({ root: root as never })
  return { panels, panel, host, root, win, frames, runFrames }
}

test('trackObstacle: measured against the host (inside its border), followed, removed with its element', () => {
  const r = domRig()
  r.panel.moveTo(300, 420)
  // The band at (152, 542) on the page = (100, 500) in the host.
  const bar = new El({ box: { left: 152, top: 542, width: 600, height: 60 } })
  const stop = r.panels.trackObstacle('bar', bar as never)
  assert.deepEqual(r.panels.obstacles.get('bar')?.rect, BAR)
  assert.deepEqual([r.panel.rect.x, r.panel.rect.y], [300, 392])
  assert.equal(r.root.style.transform, 'translate3d(300px, 392px, 0)')
  assert.ok(bar.count() > 0)
  assert.ok(r.win.listeners.get('resize')?.size)
  // It grows taller: the observer schedules a measure for the next frame.
  bar.box = { left: 152, top: 502, width: 600, height: 100 }
  FakeObserver.all.at(-1)!.cb()
  r.runFrames()
  assert.equal(r.panel.rect.y, 352)
  // Not shown any more (no box): it stops counting.
  bar.box = { left: 0, top: 0, width: 0, height: 0 }
  r.panels.relayout()
  assert.equal(r.panels.obstacles.has('bar'), false)
  assert.equal(r.panel.rect.y, 420)
  bar.box = { left: 152, top: 542, width: 600, height: 60 }
  r.panels.relayout()
  assert.equal(r.panel.rect.y, 392)
  // visibility: hidden keeps the box but is no obstacle.
  let visibility = 'hidden'
  ;(bar as unknown as { ownerDocument: unknown }).ownerDocument = { defaultView: { getComputedStyle: () => ({ visibility }) } }
  r.panels.relayout()
  assert.equal(r.panel.rect.y, 420)
  visibility = 'visible'
  r.panels.relayout()
  assert.equal(r.panel.rect.y, 392)
  stop()
  assert.equal(r.panels.obstacles.size, 0)
  assert.equal(bar.count(), 0)
  assert.equal(r.win.listeners.get('resize')?.size ?? 0, 0)
  assert.equal(r.panel.rect.y, 420)
})

test('markObstacle: every controller, present and future, keeps clear of the element until it is unmarked', () => {
  const r1 = domRig()
  const bar = new El({ box: { left: 152, top: 542, width: 600, height: 60 } })
  const unmark = markObstacle(bar as never, { gap: 0 })
  assert.deepEqual([...r1.panels.obstacles.values()].map((o) => [o.rect, o.gap]), [[BAR, 0]])
  const r2 = domRig()
  assert.equal(r2.panels.obstacles.size, 1)
  // Marked again: the options change, still one obstacle.
  const unmark2 = markObstacle(bar as never, { gap: 12 })
  assert.deepEqual([...r1.panels.obstacles.values()].map((o) => o.gap), [12])
  unmark() // stale: does nothing
  assert.equal(r1.panels.obstacles.size, 1)
  unmark2()
  assert.equal(r1.panels.obstacles.size, 0)
  assert.equal(r2.panels.obstacles.size, 0)
  r2.panels.destroy()
  markObstacle(bar as never)() // a destroyed controller is not told any more
  r1.panels.destroy()
})

// ---- Vue ----

test('usePanelObstacle marks the element while the ref is set and the options are not false', async () => {
  const r = domRig()
  const el = ref<El | null>(null)
  const on = ref<boolean | { gap: number }>(true)
  const scope = effectScope()
  scope.run(() => usePanelObstacle(el as never, on))
  await nextTick()
  assert.equal(r.panels.obstacles.size, 0)
  el.value = new El({ box: { left: 152, top: 542, width: 600, height: 60 } })
  await nextTick()
  assert.equal(r.panels.obstacles.size, 1)
  on.value = { gap: 20 }
  await nextTick()
  assert.deepEqual([...r.panels.obstacles.values()].map((o) => o.gap), [20])
  on.value = false
  await nextTick()
  assert.equal(r.panels.obstacles.size, 0)
  on.value = true
  await nextTick()
  assert.equal(r.panels.obstacles.size, 1)
  scope.stop()
  assert.equal(r.panels.obstacles.size, 0)
  r.panels.destroy()
})

test('v-panel-obstacle marks its element, follows its value and unmarks it with the element', () => {
  const r = domRig()
  const el = new El({ box: { left: 152, top: 542, width: 600, height: 60 } }) as unknown as HTMLElement
  type Hook = (el: HTMLElement, binding: { value: unknown }) => void
  const d = vPanelObstacle as unknown as { mounted: Hook; updated: Hook; beforeUnmount: (el: HTMLElement) => void }
  d.mounted(el, { value: undefined })
  assert.equal(r.panels.obstacles.size, 1)
  d.updated(el, { value: { gap: 4 } })
  assert.deepEqual([...r.panels.obstacles.values()].map((o) => o.gap), [4])
  d.updated(el, { value: false })
  assert.equal(r.panels.obstacles.size, 0)
  d.updated(el, { value: true })
  assert.equal(r.panels.obstacles.size, 1)
  d.beforeUnmount(el)
  assert.equal(r.panels.obstacles.size, 0)
  r.panels.destroy()
})

// ---- going behind an obstacle ----

test('penetration: the shortest push out, 0 apart', () => {
  const z = { x: 100, y: 100, width: 200, height: 50 }
  assert.equal(penetration({ x: 0, y: 0, width: 50, height: 50 }, z), 0)
  assert.equal(penetration({ x: 150, y: 80, width: 100, height: 40 }, z), 20) // 20 px in from above
  assert.equal(penetration({ x: 280, y: 110, width: 100, height: 20 }, z), 20) // 20 px in from the right… or 30 from below
})

test('passThrough: held within the pass distance, behind past it, the title bar kept in sight', () => {
  const strip = { rect: { x: 100, y: 400, width: 400, height: 50 }, gap: 8, snap: true, pass: 48 }
  const size = { width: 200, height: 100 }
  // 40 px into the zone (392): held 8 px above the strip.
  assert.deepEqual(passThrough({ x: 200, y: 332 }, size, [strip]), { position: { x: 200, y: 292 }, behind: false })
  // 60 px in: behind it, where asked (its top band still above the strip).
  assert.deepEqual(passThrough({ x: 200, y: 352 }, size, [strip]), { position: { x: 200, y: 352 }, behind: true })
  // Deeper, its top band would touch the strip: it stays just above it.
  assert.deepEqual(passThrough({ x: 200, y: 390 }, size, [strip]), { position: { x: 200, y: 376 }, behind: true })
  assert.deepEqual(passThrough({ x: 200, y: 405 }, size, [strip]), { position: { x: 200, y: 376 }, behind: true })
  // An obstacle above: its top band would go first, so it is held below it.
  const top = { rect: { x: 0, y: 0, width: 600, height: 50 }, gap: 8, snap: true, pass: 48 }
  const fit = (q: { x: number; y: number }) => ({ x: Math.max(0, q.x), y: Math.max(0, q.y) })
  assert.deepEqual(passThrough({ x: 100, y: 0 }, size, [top], fit), { position: { x: 100, y: 58 }, behind: false })
  // …unless enough of the band shows beside it: then behind it.
  assert.deepEqual(passThrough({ x: 500, y: 0 }, size, [top], fit), { position: { x: 500, y: 0 }, behind: true })
  // Within the pass distance of the far side: held below it.
  assert.deepEqual(passThrough({ x: 200, y: 440 }, size, [strip]), { position: { x: 200, y: 458 }, behind: false })
  // A wall (pass null) never lets it through.
  assert.deepEqual(passThrough({ x: 200, y: 352 }, size, [{ ...strip, pass: null }]).behind, false)
  // A narrow obstacle leaves the band in sight: nothing to correct.
  const dot = { rect: { x: 150, y: 50, width: 60, height: 40 }, gap: 8, snap: true, pass: 48 }
  assert.deepEqual(passThrough({ x: 100, y: 40 }, size, [dot]), { position: { x: 100, y: 40 }, behind: true })
})

test('a drag pushed past the pass distance goes behind; dropped there it sticks to nothing and stays behind', () => {
  const { core, panel, seen } = rig()
  core.setObstacle('bar', BAR)
  panel.moveTo(300, 300)
  // 40 px into the band's zone (492 - 8 = 392 is flush): held, refused as an obstacle.
  panel.moveTo(300, 432, { source: 'pointer' })
  assert.deepEqual([panel.rect.x, panel.rect.y], [300, 392])
  assert.equal(seen.at(-1)?.reason, 'obstacle')
  assert.equal(!!panel.state.behind, false)
  // 60 px in: behind the band, where the pointer is (its title bar still above the band: 452 + 24 < 500).
  panel.moveTo(306, 452, { source: 'pointer' })
  assert.deepEqual([panel.rect.x, panel.rect.y], [306, 452])
  assert.equal(panel.state.behind, true)
  // The drop: no magnet (6 px from the band's left edge, it stays at 306), the place kept.
  panel.moveTo(306, 452, { snap: true })
  assert.deepEqual([panel.rect.x, panel.rect.y], [306, 452])
  assert.equal(panel.state.behind, true)
  // The obstacle goes and comes back: the panel stays where it was left.
  core.setObstacle('bar', null)
  core.setObstacle('bar', BAR)
  assert.deepEqual([panel.rect.x, panel.rect.y], [306, 452])
  // Keys move it freely while it is behind; once out of the band it is kept out again.
  panel.moveBy(0, -16, { source: 'key' })
  assert.equal(panel.rect.y, 436)
  panel.moveTo(306, 300, { source: 'key' })
  assert.equal(!!panel.state.behind, false)
  panel.moveBy(0, 120, { source: 'key' })
  assert.equal(panel.rect.y, 392)
})

test('once behind, a drag stays behind while it covers an obstacle: no snap zone on the far side or the next obstacle', () => {
  const { core, panel } = rig()
  core.setHostBox({ width: 800, height: 900 })
  // A thin strip (500..550, its zone 492..558) and, right under it, a second obstacle (560..600, its zone 552..608).
  core.setObstacle('strip', { x: 200, y: 500, width: 400, height: 50 })
  core.setObstacle('dock', { x: 200, y: 560, width: 400, height: 40 })
  panel.moveTo(300, 300)
  const drag = (y: number) => { panel.moveTo(300, y, { source: 'pointer' }); return [panel.rect.y, !!panel.state.behind] }
  assert.deepEqual(drag(420), [392, false]) // 28 px into the strip's zone: held
  assert.deepEqual(drag(452), [452, true]) // 60 px: behind
  // Behind, it also goes behind the second obstacle at once (18 px into it, no snap zone there).
  assert.deepEqual(drag(470), [470, true])
  // Deeper, its title bar would go under the strip: it waits just above it, never snapping back to 392…
  assert.deepEqual(drag(480), [476, true])
  assert.deepEqual(drag(520), [476, true])
  // …then, nearer the far side, just past both, where its bar shows again: out of them, nothing holds it.
  assert.deepEqual(drag(560), [608, false])
  assert.deepEqual(drag(612), [612, false])
  // Coming back from there, the second obstacle holds it again (8 px into its zone).
  assert.deepEqual(drag(600), [608, false])
  // On the way out, nothing holds it: free as soon as it covers nothing; on the way back in, the snap zone again.
  panel.moveTo(300, 452, { behind: true })
  assert.deepEqual(drag(380), [380, false])
  assert.deepEqual(drag(420), [392, false])
  // resetPosition forgets it.
  panel.moveTo(300, 452, { behind: true })
  panel.resetPosition()
  assert.equal(!!panel.state.behind, false)
})

test('pass: per obstacle (false = a wall) and the config default (obstaclePassPx, null = never)', () => {
  const { core, panel } = rig()
  core.setObstacle('bar', BAR, { pass: false })
  assert.equal(core.obstacles.get('bar')?.pass, null)
  panel.moveTo(300, 300)
  panel.moveTo(300, 480, { source: 'pointer' })
  assert.equal(!!panel.state.behind, false)
  core.setObstacle('bar', BAR, { pass: 100 })
  assert.equal(core.obstacles.get('bar')?.pass, 100)
  panel.moveTo(300, 470, { source: 'pointer' }) // 78 px in
  assert.equal(!!panel.state.behind, false)
  const never = createPanelsCore({ autosave: false, config: { ...core.config, obstaclePassPx: null } })
  never.setObstacle('bar', BAR)
  assert.equal(never.obstacles.get('bar')?.pass, null)
  assert.equal(core.config.obstaclePassPx, 48)
})

test('usePanelObstacle and v-panel-obstacle apply a change of `pass` alone', async () => {
  const r = domRig()
  const passes = () => [...r.panels.obstacles.values()].map((o) => o.pass)
  const box = { left: 152, top: 542, width: 600, height: 60 }
  const el = ref<El | null>(new El({ box }))
  const options = ref<{ pass: number | false }>({ pass: 10 })
  const scope = effectScope()
  scope.run(() => usePanelObstacle(el as never, options))
  await nextTick()
  assert.deepEqual(passes(), [10])
  options.value = { pass: false }
  await nextTick()
  assert.deepEqual(passes(), [null])
  scope.stop()
  const other = new El({ box }) as unknown as HTMLElement
  type Hook = (el: HTMLElement, binding: { value: unknown }) => void
  const d = vPanelObstacle as unknown as { mounted: Hook; updated: Hook; beforeUnmount: (el: HTMLElement) => void }
  d.mounted(other, { value: { pass: 10 } })
  d.updated(other, { value: { pass: 30 } })
  assert.deepEqual(passes(), [30])
  d.beforeUnmount(other)
  r.panels.destroy()
})
