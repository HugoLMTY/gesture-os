import { test, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { createGestures } from '../src/gestures.ts'
import { createVirtualPointer } from '../src/virtual.ts'
import { createDrag, type Drag, type DragOptions } from '../src/drag/index.ts'
import { attach } from '../src/dom.ts'

// ---- a fake DOM: just enough surface for the controller ----

type Fn = (ev: any) => void
interface Rect { left: number; top: number; width: number; height: number }

class FakeEl {
  listeners = new Map<string, Set<Fn>>()
  attrs = new Map<string, string>()
  style: Record<string, string> = {}
  children: FakeEl[] = []
  parentElement: FakeEl | null = null
  rect: Rect = { left: 0, top: 0, width: 0, height: 0 }
  scrollTop = 0; scrollLeft = 0
  clientHeight = 0; clientWidth = 0; scrollHeight = 0; scrollWidth = 0
  overflowY = 'visible'; overflowX = 'visible'
  dataset: Record<string, string> = {}
  captured: number[] = []
  released: number[] = []
  doc: FakeDoc | null = null
  capturing = new Map<string, Set<Fn>>()
  /** Set on the root element only: events bubble on to the window, whose capture listeners run first. */
  view: FakeEl | null = null
  tag: string
  constructor(tag = 'div') { this.tag = tag }
  append(c: FakeEl) { c.parentElement = this; c.doc = this.doc; this.children.push(c); return c }
  appendChild(c: FakeEl) { return this.append(c) }
  remove() { if (this.parentElement) this.parentElement.children = this.parentElement.children.filter((x) => x !== this); this.parentElement = null }
  get isConnected() { let x: FakeEl | null = this; while (x?.parentElement) x = x.parentElement; return x === this.doc?.documentElement }
  private map(opts: unknown) { return opts === true || (opts as { capture?: boolean })?.capture === true ? this.capturing : this.listeners }
  addEventListener(type: string, fn: Fn, opts?: unknown) { const m = this.map(opts); if (!m.has(type)) m.set(type, new Set()); m.get(type)!.add(fn) }
  removeEventListener(type: string, fn: Fn, opts?: unknown) { this.map(opts).get(type)?.delete(fn) }
  count() { return [...this.listeners.values(), ...this.capturing.values()].reduce((n, s) => n + s.size, 0) }
  hasAttribute(n: string) { return this.attrs.has(n) }
  getAttribute(n: string) { return this.attrs.get(n) ?? null }
  setAttribute(n: string, v: string) { this.attrs.set(n, v) }
  removeAttribute(n: string) { this.attrs.delete(n) }
  contains(n: unknown) { for (let x = n as FakeEl | null; x; x = x.parentElement) if (x === this) return true; return false }
  matches(sel: string) {
    return sel.split(',').map((s) => s.trim()).some((p) => (p.startsWith('[') ? this.hasAttribute(p.slice(1, -1)) : this.tag === p))
  }
  closest(sel: string) { for (let x: FakeEl | null = this; x; x = x.parentElement) if (x.matches(sel)) return x; return null }
  descendants(): FakeEl[] { return this.children.flatMap((c) => [c, ...c.descendants()]) }
  querySelectorAll(sel: string) { return this.descendants().filter((d) => d.matches(sel)) }
  cloneNode() {
    const c = new FakeEl(this.tag)
    c.attrs = new Map(this.attrs); c.style = { ...this.style }; c.rect = { ...this.rect }
    for (const k of this.children) c.append(k.cloneNode())
    return c
  }
  setPointerCapture(id: number) { this.captured.push(id) }
  releasePointerCapture(id: number) { this.released.push(id) }
  getBoundingClientRect() { const r = this.rect; return { ...r, right: r.left + r.width, bottom: r.top + r.height } }
  dispatch(type: string, props: Record<string, unknown> = {}) {
    let stopped = false
    const ev: any = {
      type, target: this, prevented: false, cancelable: true,
      pointerId: 1, pointerType: 'mouse', button: 0, isPrimary: true, clientX: 0, clientY: 0,
      shiftKey: false, ctrlKey: false, altKey: false, metaKey: false, key: '',
      stopPropagation() { stopped = true }, preventDefault() { ev.prevented = true },
      ...props,
    }
    const path: FakeEl[] = []
    for (let x: FakeEl | null = this; x; x = x.parentElement ?? x.view) path.push(x)
    for (const [list, capture] of [[[...path].reverse(), true], [path, false]] as const) {
      for (const x of list) {
        if (stopped) return ev
        ev.currentTarget = x
        for (const fn of [...((capture ? x.capturing : x.listeners).get(type) ?? [])]) fn(ev)
      }
    }
    return ev
  }
}

class FakeDoc {
  documentElement = new FakeEl('html')
  body = new FakeEl('body')
  scrollingElement = this.documentElement
  constructor() { this.documentElement.doc = this; this.documentElement.append(this.body) }
  elementFromPoint(x: number, y: number) {
    let hit: FakeEl | null = null
    for (const e of [this.body, ...this.body.descendants()]) {
      const r = e.rect
      if (e.style.pointerEvents === 'none') continue
      if (x >= r.left && x < r.left + r.width && y >= r.top && y < r.top + r.height) hit = e
    }
    return hit
  }
  querySelectorAll(sel: string) { return this.body.querySelectorAll(sel) }
}

const original = { MutationObserver: (globalThis as any).MutationObserver }
afterEach(() => { (globalThis as any).MutationObserver = original.MutationObserver })

// The list: cards A and B on the left, folders G1 (where the cards are), G2 and G3 on the right.
//   A (0,0 100x40)  B (0,50)   G1 (200,0 100x100)  G2 (200,120)  G3 (200,240)
function build(opts: Partial<DragOptions> = {}, extra: { reduced?: boolean; shared?: boolean } = {}) {
  const doc = new FakeDoc()
  const win: any = new FakeEl('window')
  win.document = doc
  doc.documentElement.view = win
  win.innerWidth = 800; win.innerHeight = 600; win.scrollX = 0; win.scrollY = 0
  win.scrolled = [] as [number, number][]
  win.scrollBy = (dx: number, dy: number) => { win.scrolled.push([dx, dy]); win.scrollY += dy }
  win.getComputedStyle = (el: FakeEl) => ({ overflowY: el.overflowY, overflowX: el.overflowX })
  win.matchMedia = () => ({ matches: !!extra.reduced })
  win.navigator = { vibrate: (ms: number) => { win.vibrated.push(ms); return true }, }
  win.vibrated = [] as number[]
  doc.documentElement.scrollHeight = 600; doc.documentElement.scrollWidth = 800
  const root = doc.body.append(new FakeEl('div'))
  root.rect = { left: 0, top: 0, width: 800, height: 600 }
  const mk = (parent: FakeEl, attr: string, left: number, top: number, w = 100, h = 40) => {
    const e = parent.append(new FakeEl('div'))
    e.setAttribute(attr, ''); e.rect = { left, top, width: w, height: h }
    return e
  }
  const A = mk(root, 'data-gos-drag', 0, 0); A.dataset.id = 'A'
  const B = mk(root, 'data-gos-drag', 0, 50); B.dataset.id = 'B'
  const G1 = mk(root, 'data-gos-drop', 200, 0, 100, 100)
  const G2 = mk(root, 'data-gos-drop', 200, 120, 100, 100)
  const G3 = mk(root, 'data-gos-drop', 200, 240, 100, 100)

  let now = 0
  let tid = 0
  const timers = new Map<number, { at: number; fn: () => void }>()
  const setTimer = (fn: () => void, ms: number) => { const i = ++tid; timers.set(i, { at: now + ms, fn }); return i }
  const clearTimer = (h: unknown) => { timers.delete(h as number) }
  const advance = (ms: number) => {
    const end = now + ms
    for (;;) {
      const due = [...timers].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at)[0]
      if (!due) break
      timers.delete(due[0]); now = Math.max(now, due[1].at); due[1].fn()
    }
    now = end
  }
  const frames: (() => void)[] = []
  const frame = (cb: () => void) => { frames.push(cb); return () => { const i = frames.indexOf(cb); if (i >= 0) frames.splice(i, 1) } }
  const runFrame = () => { const f = frames.shift(); f?.() }

  const log: [string, any][] = []
  const rec = (name: string) => (e: unknown) => { log.push([name, e]) }
  const gestures = extra.shared ? createGestures({ now: () => now, setTimer, clearTimer, ticker: (cb) => { frames.push(() => cb(now)); return () => undefined } }) : undefined
  const drag: Drag = createDrag(root as any, {
    window: win, frame, now: () => now, setTimeout: setTimer, clearTimeout: clearTimer,
    onStart: rec('start'), onOver: rec('over'), onOpen: rec('open'), onDrop: rec('drop'), onCancel: rec('cancel'),
    ...(gestures ? { gestures, attach: false } : {}),
    ...opts,
  })
  const of = (n: string) => log.filter(([t]) => t === n).map(([, v]) => v)
  const down = (el: FakeEl, x: number, y: number, props: Record<string, unknown> = {}) => el.dispatch('pointerdown', { clientX: x, clientY: y, ...props })
  const move = (x: number, y: number, props: Record<string, unknown> = {}) => win.dispatch('pointermove', { clientX: x, clientY: y, ...props })
  const up = (x: number, y: number, props: Record<string, unknown> = {}) => win.dispatch('pointerup', { clientX: x, clientY: y, ...props })
  const ghost = () => doc.body.children.find((c) => c.hasAttribute('data-gos-ghost')) ?? null
  return { doc, win, root, A, B, G1, G2, G3, drag, log, of, down, move, up, advance, frames, runFrame, timers, ghost, gestures, now: () => now }
}
const TOUCH = { pointerType: 'touch', pointerId: 7 }

// ---- the mouse

test('a mouse press moves 6 px before it is a drag; under it nothing happens and a click stays a click', () => {
  const r = build()
  r.down(r.A, 20, 20)
  assert.equal(r.drag.state.phase, 'pending')
  r.move(24, 20)
  assert.equal(r.drag.state.phase, 'pending')
  assert.equal(r.ghost(), null)
  r.up(24, 20)
  assert.equal(r.drag.state.phase, 'idle')
  assert.equal(r.log.length, 0)
  assert.equal(r.A.hasAttribute('data-gos-dragging'), false)
  r.down(r.A, 20, 20)
  r.move(27, 20)
  assert.equal(r.drag.state.phase, 'dragging')
  assert.equal(r.drag.state.source, r.A)
})

test('startPx moves the mouse threshold of the private Gestures', () => {
  const r = build({ startPx: 12 })
  r.down(r.A, 20, 20)
  r.move(30, 20)
  assert.equal(r.drag.state.phase, 'pending')
  r.move(33, 20)
  assert.equal(r.drag.state.phase, 'dragging')
})

test('a drag: attributes, ghost, over marks, then one drop with the data; everything is undone', () => {
  const r = build({ accept: (s, t) => !(s.dataset.id === 'A' && (t as unknown) === r.G1) })
  r.down(r.A, 20, 20)
  r.move(30, 20)
  assert.deepEqual(r.of('start').map((e) => [e.source, e.data, e.pointer]), [[r.A, { id: 'A' }, 'mouse']])
  assert.equal(r.A.hasAttribute('data-gos-dragging'), true)
  assert.equal(r.doc.documentElement.getAttribute('data-gos-drag-active'), 'mouse')
  assert.equal(r.doc.body.style.userSelect, 'none')
  assert.equal(r.doc.body.style.cursor, 'grabbing')
  assert.equal(r.G1.hasAttribute('data-gos-refused'), true, 'refused marks are set for every target at the start')
  assert.equal(r.G2.hasAttribute('data-gos-refused'), false)
  const gh = r.ghost()!
  assert.ok(gh, 'a ghost')
  assert.equal(gh.style.pointerEvents, 'none')
  assert.equal(gh.style.position, 'fixed')
  assert.equal(gh.style.opacity, '0.75')
  assert.match(gh.style.transform, /scale\(0.6\)/)
  assert.equal(gh.style.transform, 'translate(18px, 8px) scale(0.6)', 'the grab point (20,20) of the source stays under the pointer (30,20)')
  r.move(250, 150)
  assert.equal(gh.style.transform, `translate(${250 - 20 * 0.6}px, ${150 - 20 * 0.6}px) scale(0.6)`)
  assert.equal(r.G2.hasAttribute('data-gos-over'), true)
  r.move(250, 40)
  assert.equal(r.G2.hasAttribute('data-gos-over'), false)
  assert.equal(r.G1.hasAttribute('data-gos-over'), true, 'a refusing target is hovered too')
  assert.deepEqual(r.of('over').map((e) => [e.target, e.accepted]), [[r.G2, true], [r.G1, false]], 'only changes are reported')
  r.move(250, 150)
  r.up(250, 150)
  assert.deepEqual(r.of('drop').map((e) => [e.source, e.target, e.data]), [[r.A, r.G2, { id: 'A' }]])
  assert.equal(r.of('cancel').length, 0)
  assert.equal(r.drag.state.phase, 'idle')
  for (const el of [r.A, r.G1, r.G2, r.G3]) for (const n of ['data-gos-dragging', 'data-gos-over', 'data-gos-refused']) assert.equal(el.hasAttribute(n), false, n)
  assert.equal(r.doc.documentElement.hasAttribute('data-gos-drag-active'), false)
  assert.equal(r.doc.body.style.userSelect ?? '', '')
})

test('the ghost never pops out: it fades, then goes', () => {
  const r = build()
  r.down(r.A, 20, 20); r.move(30, 20)
  const gh = r.ghost()!
  r.up(250, 150)
  assert.ok(r.ghost(), 'still there right after the drop')
  assert.equal(gh.style.opacity, '0')
  assert.match(gh.style.transition, /opacity/)
  r.advance(200)
  assert.equal(r.ghost(), null)
})

test('a cancelled ghost travels back to the source and fades; with reduced motion it only fades', () => {
  const r = build()
  r.down(r.A, 20, 20); r.move(30, 20); r.move(500, 400)
  r.up(500, 400)
  const gh = r.of('cancel')[0] && r.doc.body.children.find((c) => c.hasAttribute('data-gos-ghost'))!
  assert.equal(gh.style.transform, 'translate(0px, 0px) scale(1)', 'back on the source')
  r.advance(300)
  assert.equal(r.ghost(), null)

  const q = build({}, { reduced: true })
  q.down(q.A, 20, 20); q.move(30, 20); q.move(500, 400)
  const before = q.ghost()!.style.transform
  q.up(500, 400)
  assert.equal(q.ghost()!.style.transform, before, 'no travel')
  assert.equal(q.ghost()!.style.opacity, '0')
  q.advance(300)
  assert.equal(q.ghost(), null)
})

test('released over no target: cancel outside; over a refusing one: cancel refused with that target', () => {
  const a = build()
  a.down(a.A, 20, 20); a.move(40, 20); a.up(500, 500)
  assert.deepEqual(a.of('cancel').map((e) => [e.reason, e.target]), [['outside', null]])
  const b = build({ accept: (_s, t) => (t as unknown) !== b.G1 })
  b.down(b.A, 20, 20); b.move(40, 20); b.move(250, 40); b.up(250, 40)
  assert.deepEqual(b.of('cancel').map((e) => [e.reason, e.target]), [['refused', b.G1]])
  assert.equal(b.of('drop').length, 0)
})

test('Escape, a blur and cancel() each cancel a drag with their reason; the press is over', () => {
  for (const [name, fire, reason] of [
    ['escape', (r: ReturnType<typeof build>) => r.win.dispatch('keydown', { key: 'Escape' }), 'escape'],
    ['blur', (r: ReturnType<typeof build>) => r.win.dispatch('blur'), 'blur'],
    ['api', (r: ReturnType<typeof build>) => r.drag.cancel(), 'api'],
  ] as const) {
    const r = build()
    r.down(r.A, 20, 20); r.move(40, 20); r.move(250, 150)
    fire(r)
    assert.deepEqual(r.of('cancel').map((e) => e.reason), [reason], name)
    assert.equal(r.drag.state.phase, 'idle', name)
    assert.equal(r.G2.hasAttribute('data-gos-over'), false, name)
    r.up(250, 150)
    assert.equal(r.of('drop').length, 0, `${name}: no drop after a cancel`)
  }
})

test('a pointercancel cancels the drag', () => {
  const r = build()
  r.down(r.A, 20, 20); r.move(40, 20)
  r.win.dispatch('pointercancel', {})
  assert.deepEqual(r.of('cancel').map((e) => e.reason), ['pointercancel'])
})

test('the click that follows a real drag is swallowed once; the click of a plain press is not', () => {
  const r = build()
  r.down(r.A, 20, 20); r.up(20, 20)
  assert.equal(r.win.dispatch('click').prevented, false)
  r.down(r.A, 20, 20); r.move(40, 20); r.up(250, 150)
  assert.equal(r.drag.recentlyDragged(), true)
  assert.equal(r.win.dispatch('click').prevented, true)
  assert.equal(r.win.dispatch('click').prevented, false, 'once')
  r.down(r.A, 20, 20); r.move(40, 20); r.up(250, 150)
  r.advance(400)
  assert.equal(r.win.dispatch('click').prevented, false, 'the guard expires')
  assert.equal(r.drag.recentlyDragged(), false)
})

test('the native HTML5 drag of a source is prevented', () => {
  const r = build()
  assert.equal(r.A.dispatch('dragstart').prevented, true)
  assert.equal(r.G1.dispatch('dragstart').prevented, false)
})

// ---- what is a source

test('a press on a button, a link or a data-gos-no-drag part inside a source is not a drag', () => {
  const r = build()
  const btn = r.A.append(new FakeEl('button')); btn.rect = { left: 60, top: 0, width: 30, height: 30 }
  const no = r.A.append(new FakeEl('span')); no.setAttribute('data-gos-no-drag', ''); no.rect = { left: 30, top: 0, width: 20, height: 30 }
  r.down(btn, 70, 10); r.move(100, 10)
  assert.equal(r.drag.state.phase, 'idle')
  r.up(100, 10)
  r.down(no, 40, 10); r.move(100, 10)
  assert.equal(r.drag.state.phase, 'idle')
  r.up(100, 10)
  r.down(r.A, 5, 10); r.move(100, 10)
  assert.equal(r.drag.state.phase, 'dragging')
})

test('a source with a data-gos-handle drags only from the handle', () => {
  const r = build()
  const h = r.B.append(new FakeEl('span')); h.setAttribute('data-gos-handle', ''); h.rect = { left: 0, top: 50, width: 20, height: 40 }
  r.down(r.B, 60, 60); r.move(90, 60)
  assert.equal(r.drag.state.phase, 'idle')
  r.up(90, 60)
  r.down(h, 10, 60); r.move(40, 60)
  assert.equal(r.drag.state.source, r.B)
  r.up(250, 150)
  assert.equal(r.of('drop')[0].source, r.B)
})

test('the right button and a press outside a source start nothing; options.data and selectors are honoured', () => {
  const r = build({ source: '[data-card]', target: '[data-folder]', data: (el) => ({ n: el.getAttribute('data-card') }) })
  r.A.removeAttribute('data-gos-drag'); r.A.setAttribute('data-card', 'a')
  r.G2.removeAttribute('data-gos-drop'); r.G2.setAttribute('data-folder', '')
  r.down(r.A, 20, 20, { button: 2 }); r.move(60, 20)
  assert.equal(r.drag.state.phase, 'idle')
  r.up(60, 20)
  r.down(r.B, 20, 70); r.move(60, 70)
  assert.equal(r.drag.state.phase, 'idle', 'B is no longer a source')
  r.up(60, 70)
  r.down(r.A, 20, 20); r.move(60, 20); r.move(250, 150); r.up(250, 150)
  assert.deepEqual(r.of('drop').map((e) => [e.data, e.target]), [[{ n: 'a' }, r.G2]])
})

// ---- the finger

test('a finger that moves before its hold is a scroll: no drag, the page scroll is not blocked', () => {
  const r = build()
  r.down(r.A, 20, 20, TOUCH)
  assert.equal(r.drag.state.phase, 'pending')
  r.advance(100)
  const blocked = r.win.dispatch('touchmove', {})
  assert.equal(blocked.prevented, false, 'before the hold the scroll is free')
  r.move(20, 40, TOUCH)
  r.advance(500)
  assert.equal(r.drag.state.phase, 'idle')
  assert.equal(r.ghost(), null)
  assert.equal(r.log.length, 0)
  r.up(20, 40, TOUCH)
})

test('a finger that holds 400 ms lifts the source (ghost, haptics, no scroll); it then follows and drops', () => {
  const r = build()
  r.down(r.A, 20, 20, TOUCH)
  r.advance(399)
  assert.equal(r.drag.state.phase, 'pending')
  r.advance(1)
  assert.equal(r.drag.state.phase, 'dragging')
  assert.deepEqual(r.win.vibrated, [15])
  assert.ok(r.ghost())
  assert.equal(r.A.hasAttribute('data-gos-dragging'), true)
  assert.equal(r.win.dispatch('touchmove', {}).prevented, true, 'lifted: the page does not scroll')
  assert.equal(r.win.dispatch('contextmenu', {}).prevented, true, 'no long-press menu')
  assert.deepEqual(r.of('start').map((e) => e.pointer), ['touch'])
  r.move(24, 20, TOUCH)
  r.move(250, 150, TOUCH)
  assert.equal(r.G2.hasAttribute('data-gos-over'), true)
  r.up(250, 150, TOUCH)
  assert.deepEqual(r.of('drop').map((e) => e.target), [r.G2])
  assert.equal(r.win.dispatch('touchmove', {}).prevented, false, 'the scroll is back')
})

test('the touched element may leave the DOM during a finger drag: its touchmove is still prevented', () => {
  // Touch events keep their first target: from a detached node they no longer reach the window.
  const r = build()
  const label = r.A.append(new FakeEl('span')); label.rect = { left: 0, top: 0, width: 50, height: 40 }
  r.down(label, 20, 20, TOUCH)
  assert.equal(label.dispatch('touchmove').prevented, false, 'before the hold the scroll is free')
  r.advance(400)
  r.A.remove()
  assert.equal(label.dispatch('touchmove').prevented, true)
  assert.equal(label.dispatch('touchmove', { cancelable: false }).prevented, false, 'a scroll already running is left alone')
  r.move(250, 150, TOUCH)
  r.up(250, 150, TOUCH)
  assert.deepEqual(r.of('drop').map((e) => e.target), [r.G2])
  assert.equal(r.of('cancel').length, 0)
})

test('the touchmove listener of the touched element is removed when the press ends', () => {
  for (const [name, end] of [
    ['drop', (r: ReturnType<typeof build>) => r.up(250, 150, TOUCH)],
    ['cancel()', (r: ReturnType<typeof build>) => r.drag.cancel()],
    ['destroy()', (r: ReturnType<typeof build>) => r.drag.destroy()],
  ] as const) {
    const r = build()
    r.down(r.A, 20, 20, TOUCH)
    r.advance(400)
    r.A.remove()
    end(r)
    assert.equal(r.A.listeners.get('touchmove')?.size ?? 0, 0, name)
    assert.equal(r.A.dispatch('touchmove').prevented, false, name)
  }
  const r = build()
  r.down(r.A, 20, 20, TOUCH)
  r.up(20, 20, TOUCH)
  assert.equal(r.A.listeners.get('touchmove')?.size ?? 0, 0, 'tap')
})

test('a finger that stays within 8 px keeps its hold; one that leaves 8 px does not', () => {
  const r = build()
  r.down(r.A, 20, 20, TOUCH)
  r.advance(100); r.move(26, 25, TOUCH)
  r.advance(300)
  assert.equal(r.drag.state.phase, 'dragging', 'moved 7.8 px: still a hold')
  r.up(26, 25, TOUCH)
  const s = build()
  s.down(s.A, 20, 20, TOUCH)
  s.advance(100); s.move(30, 20, TOUCH)
  s.advance(500)
  assert.equal(s.drag.state.phase, 'idle', 'moved 10 px: a scroll')
  s.up(30, 20, TOUCH)
})

test('held, then released without moving: a release in place (cancelled, nothing to drop on)', () => {
  const r = build()
  r.down(r.A, 20, 20, TOUCH)
  r.advance(450)
  r.up(20, 20, TOUCH)
  assert.equal(r.of('drop').length, 0)
  assert.deepEqual(r.of('cancel').map((e) => e.reason), ['outside'])
  assert.equal(r.drag.state.phase, 'idle')
  assert.equal(r.A.hasAttribute('data-gos-dragging'), false)
})

test('holdMs sets the finger delay; a Escape during the hold cancels without a callback', () => {
  const r = build({ holdMs: 150 })
  r.down(r.A, 20, 20, TOUCH)
  r.advance(150)
  assert.equal(r.drag.state.phase, 'dragging')
  r.win.dispatch('keydown', { key: 'Escape' })
  assert.deepEqual(r.of('cancel').map((e) => e.reason), ['escape'])
  const w = build()
  w.down(w.A, 20, 20, TOUCH)
  w.advance(100)
  w.win.dispatch('keydown', { key: 'Escape' })
  w.advance(500)
  assert.equal(w.drag.state.phase, 'idle')
  assert.equal(w.log.length, 0)
})

test('onHoldProgress follows the wait for the hold', () => {
  const seen: [string, number][] = []
  const r = build({ onHoldProgress: (e) => { seen.push([e.phase, Math.round(e.progress * 100) / 100]) } }, { shared: true })
  const vp = createVirtualPointer(r.gestures!, { kind: 'touch', now: r.now })
  vp.move(20, 20); vp.down()
  r.runFrame()
  assert.equal(seen[0]![0], 'start')
  r.advance(200)
  r.runFrame()
  assert.equal(seen.at(-1)![0], 'move')
  assert.ok(seen.at(-1)![1] > 0.4 && seen.at(-1)![1] <= 0.5)
  vp.up()
})

// ---- hovering, opening, scrolling, new targets

test('hovering an accepting target for 800 ms opens it once; the drag goes on', () => {
  const r = build({ accept: (_s, t) => (t as unknown) !== r.G1 })
  r.down(r.A, 20, 20); r.move(40, 20)
  r.move(250, 150)
  r.advance(700)
  assert.equal(r.of('open').length, 0)
  r.advance(100)
  assert.deepEqual(r.of('open').map((e) => e.target), [r.G2])
  assert.equal(r.drag.state.phase, 'dragging')
  r.move(250, 40)
  r.advance(2000)
  assert.equal(r.of('open').length, 1, 'a refusing target never opens')
  r.up(250, 150)
})

test('openDelayMs can be changed or turned off', () => {
  const r = build({ openDelayMs: 100 })
  r.down(r.A, 20, 20); r.move(40, 20); r.move(250, 150); r.advance(100)
  assert.equal(r.of('open').length, 1)
  const q = build({ openDelayMs: null })
  q.down(q.A, 20, 20); q.move(40, 20); q.move(250, 150); q.advance(5000)
  assert.equal(q.of('open').length, 0)
})

test('near the bottom edge the window scrolls each frame and the target under the pointer is read again', () => {
  const r = build()
  r.doc.documentElement.scrollHeight = 2000
  r.down(r.A, 20, 20); r.move(40, 20)
  r.move(250, 590)
  r.runFrame()
  assert.deepEqual(r.win.scrolled.at(-1), [0, 18 * (590 - 540) / 60])
  r.move(250, 599)
  r.runFrame()
  const [, dy] = r.win.scrolled.at(-1)!
  assert.ok(dy > 17 && dy <= 18)
  r.move(250, 300)
  const n = r.win.scrolled.length
  r.runFrame()
  assert.equal(r.win.scrolled.length, n, 'nothing in the middle')
  // the page scrolled away under a still pointer: the hit is recomputed every frame
  r.move(250, 150)
  assert.equal(r.G2.hasAttribute('data-gos-over'), true)
  r.G2.rect = { ...r.G2.rect, top: 400 }
  r.runFrame()
  assert.equal(r.G2.hasAttribute('data-gos-over'), false)
  r.up(250, 150)
})

test('over [data-gos-no-scroll] nothing scrolls, neither a scroller nor the window; beside it the edge scrolls again', () => {
  const r = build()
  r.doc.documentElement.scrollHeight = 2000
  const list = r.root.append(new FakeEl('div'))
  list.rect = { left: 0, top: 400, width: 800, height: 200 }
  list.overflowY = 'auto'; list.clientHeight = 200; list.scrollHeight = 800
  const corner = list.append(new FakeEl('div'))
  corner.rect = { left: 700, top: 500, width: 100, height: 100 }
  corner.setAttribute('data-gos-drop', ''); corner.setAttribute('data-gos-no-scroll', '')
  const icon = corner.append(new FakeEl('span'))
  icon.rect = { left: 750, top: 550, width: 50, height: 50 }
  r.down(r.A, 20, 20); r.move(40, 20)
  r.move(720, 595); r.runFrame()
  r.move(790, 595); r.runFrame()
  assert.equal(list.scrollTop, 0)
  assert.deepEqual(r.win.scrolled, [])
  assert.equal(corner.hasAttribute('data-gos-over'), true, 'it is still a target')
  r.move(300, 595); r.runFrame()
  assert.ok(list.scrollTop > 0)
  r.up(300, 595)
})

test('the scroller under the pointer scrolls first; at its end the window takes over; scroll: false and zone/speed', () => {
  const r = build()
  const list = r.root.append(new FakeEl('div'))
  list.rect = { left: 0, top: 100, width: 200, height: 200 }
  list.overflowY = 'auto'; list.clientHeight = 200; list.scrollHeight = 800
  r.doc.documentElement.scrollHeight = 2000
  r.down(r.A, 20, 20); r.move(40, 20)
  r.move(100, 295)
  r.runFrame()
  assert.ok(list.scrollTop > 0, 'the list scrolled down')
  assert.deepEqual(r.win.scrolled, [])
  list.scrollTop = 600
  r.runFrame()
  assert.deepEqual(r.win.scrolled, [], 'a scroller at its end does not take the window along (the pointer is not near its edge)')
  r.move(100, 105)
  r.runFrame()
  assert.ok(list.scrollTop < 600, 'and the top edge scrolls it back')
  r.up(100, 105)

  const off = build({ scroll: false })
  off.down(off.A, 20, 20); off.move(40, 20); off.move(250, 599); off.runFrame()
  assert.deepEqual(off.win.scrolled, [])
  const fast = build({ scroll: { zone: 100, speed: 30 } })
  fast.doc.documentElement.scrollHeight = 2000
  fast.down(fast.A, 20, 20); fast.move(40, 20); fast.move(250, 600); fast.runFrame()
  assert.deepEqual(fast.win.scrolled.at(-1), [0, 30])
})

test('a target that appears during the drag is validated and marked; a refused one is marked refused', () => {
  const observers: ((...a: any[]) => void)[] = []
  ;(globalThis as any).MutationObserver = class { constructor(cb: (...a: any[]) => void) { observers.push(cb) } observe() {} disconnect() {} }
  const seen: string[] = []
  const r = build({ accept: (_s, t) => { seen.push(t.dataset.id ?? '?'); return t.dataset.id !== 'NEW' } })
  r.down(r.A, 20, 20); r.move(40, 20)
  const n = r.root.append(new FakeEl('div'))
  n.setAttribute('data-gos-drop', ''); n.dataset.id = 'NEW'; n.rect = { left: 400, top: 0, width: 100, height: 100 }
  observers[0]!()
  r.runFrame()
  assert.ok(seen.includes('NEW'))
  assert.equal(n.hasAttribute('data-gos-refused'), true)
  r.move(450, 50)
  assert.equal(n.hasAttribute('data-gos-over'), true)
  r.up(450, 50)
  assert.equal(n.hasAttribute('data-gos-over') || n.hasAttribute('data-gos-refused'), false, 'cleaned')
})

test('a custom ghost is used as given (positioned, not scaled); ghost: false has none', () => {
  const custom = new FakeEl('div')
  const r = build({ ghost: () => custom as any })
  r.down(r.A, 20, 20); r.move(40, 20)
  assert.ok(r.doc.body.children.includes(custom))
  assert.equal(custom.style.position, 'fixed')
  assert.equal(custom.style.transform, 'translate(20px, 0px) scale(1)')
  r.up(250, 150)
  const none = build({ ghost: false })
  none.down(none.A, 20, 20); none.move(40, 20)
  assert.equal(none.ghost(), null)
  assert.equal(none.drag.state.phase, 'dragging')
})

test('the pointer capture of the pressed element is released when the drag starts', () => {
  const r = build()
  r.down(r.A, 20, 20); r.move(40, 20)
  assert.deepEqual(r.A.released, [1])
})

// ---- priority and the virtual pointer

test('a virtual pointer (a hand, a gaze) drags like the mouse: same Gestures, no DOM event', () => {
  const r = build({}, { shared: true })
  const vp = createVirtualPointer(r.gestures!, { now: r.now, targetAt: (x, y) => r.doc.elementFromPoint(x, y) })
  vp.move(20, 20); vp.down()
  assert.equal(r.drag.state.phase, 'pending')
  vp.move(22, 20)
  assert.equal(r.drag.state.phase, 'pending')
  vp.move(40, 20); vp.move(250, 150)
  assert.equal(r.drag.state.phase, 'dragging')
  assert.equal(r.G2.hasAttribute('data-gos-over'), true)
  vp.up()
  assert.deepEqual(r.of('drop').map((e) => [e.source, e.target]), [[r.A, r.G2]])
  assert.equal(r.drag.state.phase, 'idle')
})

test('a virtual pointer without targetAt finds the source under it; a hand that closes its fist cancels with cancel()', () => {
  const r = build({}, { shared: true })
  const vp = createVirtualPointer(r.gestures!, { now: r.now })
  vp.move(20, 20); vp.down(); vp.move(60, 20)
  assert.equal(r.drag.state.source, r.A)
  vp.cancel()
  assert.deepEqual(r.of('cancel').map((e) => e.reason), ['api'])
})

test('a touch virtual pointer needs the hold like a finger', () => {
  const r = build({}, { shared: true })
  const vp = createVirtualPointer(r.gestures!, { kind: 'touch', now: r.now })
  vp.move(20, 20); vp.down()
  r.advance(399)
  assert.equal(r.drag.state.phase, 'pending')
  r.advance(1)
  assert.equal(r.drag.state.phase, 'dragging')
  vp.move(250, 150); vp.up()
  assert.equal(r.of('drop').length, 1)
})

test('a handler of higher priority on the shared Gestures takes the drag: ours does not start', () => {
  const r = build({}, { shared: true })
  const taken: string[] = []
  r.gestures!.on('drag', (e) => { if (e.phase === 'start') taken.push('other'); return true }, { priority: 20 })
  const vp = createVirtualPointer(r.gestures!, { now: r.now })
  vp.move(20, 20); vp.down(); vp.move(60, 20); vp.move(90, 20)
  assert.deepEqual(taken, ['other'])
  assert.equal(r.drag.state.phase, 'pending')
  assert.equal(r.ghost(), null)
  vp.up()
  assert.equal(r.log.length, 0)
  assert.equal(r.drag.state.phase, 'idle')
})

test('a priority option lets the drag win over another handler', () => {
  const r = build({ priority: 30 }, { shared: true })
  r.gestures!.on('drag', () => true, { priority: 20 })
  const vp = createVirtualPointer(r.gestures!, { now: r.now })
  vp.move(20, 20); vp.down(); vp.move(60, 20)
  assert.equal(r.drag.state.phase, 'dragging')
  vp.up()
})

// ---- life

test('destroy ends a drag in progress and removes every listener and the ghost', () => {
  const r = build()
  r.down(r.A, 20, 20); r.move(40, 20)
  r.drag.destroy()
  assert.deepEqual(r.of('cancel').map((e) => e.reason), ['api'])
  assert.equal(r.root.count(), 0)
  assert.equal(r.win.count(), 0)
  assert.equal(r.ghost(), null)
  assert.equal(r.doc.documentElement.hasAttribute('data-gos-drag-active'), false)
  assert.equal(r.timers.size, 0)
  r.drag.destroy()
})

test('the next drag starts clean after a drop, with the ghost of the first one still fading', () => {
  const r = build()
  r.down(r.A, 20, 20); r.move(40, 20); r.up(250, 150)
  r.down(r.B, 20, 70); r.move(40, 70)
  assert.equal(r.drag.state.source, r.B)
  r.up(250, 40)
  assert.equal(r.of('drop').length + r.of('cancel').length, 2)
})

test('a callback that throws does not break the drag', () => {
  const quiet = console.error
  console.error = () => {}
  try {
    const r = build({ onOver: () => { throw new Error('boom') }, onStart: () => { throw new Error('boom') } })
    r.down(r.A, 20, 20); r.move(40, 20); r.move(250, 150); r.up(250, 150)
    assert.equal(r.of('drop').length, 1)
  } finally { console.error = quiet }
})

// ---- several items

const EXTRA = { pointerType: 'touch', pointerId: 8, isPrimary: false }
type Rig = ReturnType<typeof build>
/** A rig with `multiple`, two more cards C and D, and A held by a finger. */
function several(opts: Partial<DragOptions> = {}, extra: Parameters<typeof build>[1] = {}, lift = true) {
  const added: any[] = []
  const removed: any[] = []
  const r = build({ multiple: true, onAdd: (e) => { added.push(e) }, onRemove: (e) => { removed.push(e) }, ...opts }, extra)
  const [C, D] = ['C', 'D'].map((id, i) => {
    const e = r.root.append(new FakeEl('div'))
    e.setAttribute('data-gos-drag', ''); e.dataset.id = id; e.rect = { left: 0, top: 100 + 50 * i, width: 100, height: 40 }
    return e
  }) as [FakeEl, FakeEl]
  if (lift) { r.down(r.A, 20, 20, TOUCH); r.advance(400) }
  const tap = (el: FakeEl, props: Record<string, unknown> = {}) => {
    const p = { ...EXTRA, clientX: el.rect.left + 5, clientY: el.rect.top + 5, ...props }
    el.dispatch('pointerdown', p); el.dispatch('pointerup', p)
  }
  return { ...r, C, D, tap, added, removed }
}
const ids = (els: unknown[]) => (els as FakeEl[]).map((e) => e.dataset.id)
const dragging = (r: { A: FakeEl; B: FakeEl; C: FakeEl; D: FakeEl }) => ids([r.A, r.B, r.C, r.D].filter((e) => e.hasAttribute('data-gos-dragging')))

test('a tap of another finger adds a source before the first move; the drop moves everything', () => {
  const r = several()
  r.tap(r.B)
  r.tap(r.C)
  assert.equal(r.drag.state.phase, 'dragging')
  assert.deepEqual(ids(r.drag.state.sources), ['A', 'B', 'C'])
  assert.deepEqual(dragging(r), ['A', 'B', 'C'])
  assert.equal(r.ghost()!.getAttribute('data-gos-count'), '3')
  assert.deepEqual(r.win.vibrated, [15, 15, 15])
  assert.deepEqual(r.added.map((e) => [e.added, ids(e.sources), e.source]), [[r.B, ['A', 'B'], r.A], [r.C, ['A', 'B', 'C'], r.A]])
  r.move(30, 20, TOUCH)
  r.move(250, 150, TOUCH)
  r.up(250, 150, TOUCH)
  assert.deepEqual(r.of('drop').map((e) => [e.source, e.data, ids(e.sources), e.items]), [[r.A, { id: 'A' }, ['A', 'B', 'C'], [{ id: 'A' }, { id: 'B' }, { id: 'C' }]]])
  assert.equal(r.of('cancel').length, 0)
  assert.deepEqual(dragging(r), [])
  assert.deepEqual(r.drag.state.sources, [])
})

test('adding while moving; a second tap removes; the held source stays; extra fingers never move the ghost', () => {
  const r = several()
  r.move(30, 20, TOUCH)
  r.move(250, 150, TOUCH)
  const at = r.ghost()!.style.transform
  r.tap(r.B)
  r.tap(r.C)
  r.tap(r.B)
  r.tap(r.A)
  assert.equal(r.ghost()!.style.transform, at)
  assert.deepEqual(ids(r.drag.state.sources), ['A', 'C'])
  assert.deepEqual(r.removed.map((e) => [e.removed, ids(e.sources), e.items]), [[r.B, ['A', 'C'], [{ id: 'A' }, { id: 'C' }]]])
  assert.equal(r.B.hasAttribute('data-gos-dragging'), false)
  assert.equal(r.ghost()!.getAttribute('data-gos-count'), '2')
  r.tap(r.C)
  assert.equal(r.ghost()!.getAttribute('data-gos-count'), null)
  assert.equal(r.drag.state.phase, 'dragging')
  r.up(250, 150, TOUCH)
  assert.deepEqual(r.of('drop').map((e) => e.items), [[{ id: 'A' }]])
})

test('a target accepts only if it accepts every source; adding and removing update the hovered one', () => {
  const asked: string[] = []
  const r = several({ accept: (s, t) => { asked.push(s.dataset.id!); return !(s.dataset.id === 'B' && (t as unknown) === r.G2) } })
  r.move(30, 20, TOUCH)
  r.move(250, 150, TOUCH)
  r.tap(r.B)
  assert.equal(r.G2.hasAttribute('data-gos-refused'), true)
  assert.equal(r.G1.hasAttribute('data-gos-refused'), false)
  assert.equal(r.drag.state.accepted, false)
  r.advance(2000)
  assert.equal(r.of('open').length, 0, 'the open timer is stopped')
  r.tap(r.B)
  assert.equal(r.G2.hasAttribute('data-gos-refused'), false)
  assert.deepEqual(r.of('over').map((e) => [e.accepted, ids(e.sources)]), [[true, ['A']], [false, ['A', 'B']], [true, ['A']]])
  r.advance(800)
  assert.equal(r.of('open').length, 1, 'and armed again')
  r.tap(r.B)
  assert.equal(asked.filter((s) => s === 'B').length, 3, 'once per pair')
  r.up(250, 150, TOUCH)
  assert.deepEqual(r.of('cancel').map((e) => [e.reason, ids(e.sources)]), [['refused', ['A', 'B']]])
  assert.deepEqual(dragging(r), [])
})

test('multiple as a function says who may join; a throw refuses', () => {
  const quiet = console.error
  console.error = () => {}
  try {
    const seen: string[] = []
    const r = several({
      multiple: (s, c) => {
        seen.push(`${s.dataset.id}+${c.dataset.id}`)
        if (c.dataset.id === 'C') throw new Error('boom')
        return c.dataset.id !== 'B'
      },
    })
    r.tap(r.B); r.tap(r.C); r.tap(r.D)
    assert.deepEqual(seen, ['A+B', 'A+C', 'A+D'])
    assert.deepEqual(ids(r.drag.state.sources), ['A', 'D'])
  } finally { console.error = quiet }
})

test('an extra finger that slides, is cancelled, or lands on a control adds nothing', () => {
  const r = several()
  const p = { ...EXTRA, clientX: 5, clientY: 55 }
  r.B.dispatch('pointerdown', p)
  r.B.dispatch('pointermove', { ...p, clientX: 40 })
  r.B.dispatch('pointerup', p)
  r.B.dispatch('pointerdown', p)
  r.B.dispatch('pointerup', { ...p, clientY: 70 })
  r.B.dispatch('pointerdown', p)
  r.B.dispatch('pointercancel', p)
  const btn = r.B.append(new FakeEl('button'))
  r.tap(btn)
  r.tap(r.G1)
  assert.deepEqual(ids(r.drag.state.sources), ['A'])
  r.B.dispatch('pointerdown', p)
  r.B.dispatch('pointerup', { ...p, clientX: 12 })
  assert.deepEqual(ids(r.drag.state.sources), ['A', 'B'], 'a small wobble is still a tap')
})

test('extra fingers are kept from the app: no pointer event, no click, no menu, no scroll', () => {
  const r = several()
  const heard: string[] = []
  for (const type of ['pointerdown', 'pointermove', 'pointerup', 'click', 'contextmenu']) r.B.addEventListener(type, () => heard.push(type))
  r.tap(r.B)
  r.B.dispatch('pointerdown', { ...EXTRA, clientY: 55 }); r.B.dispatch('pointermove', { ...EXTRA, clientY: 99 }); r.B.dispatch('pointerup', { ...EXTRA, clientY: 99 })
  assert.equal(r.B.dispatch('click').prevented, true)
  r.B.dispatch('contextmenu')
  assert.deepEqual(heard, [])
  assert.equal(r.B.dispatch('click', { isTrusted: false }).prevented, false, 'a click of the app itself passes')
  assert.equal(r.win.dispatch('touchmove').prevented, true)
  assert.equal(r.win.dispatch('touchend').prevented, true)
  r.up(250, 150, TOUCH)
  assert.equal(r.win.dispatch('touchend').prevented, false)
  r.advance(400)
  assert.equal(r.win.capturing.get('click')!.size, 0, 'only the one-shot guard of the drop remained')
})

test('the first finger up while another is down: a normal drop; the extra one adds nothing and leaves nothing', () => {
  const r = several()
  const before = () => [...r.win.listeners.values(), ...r.win.capturing.values()].reduce((n, s) => n + s.size, 0)
  r.move(30, 20, TOUCH)
  r.move(250, 150, TOUCH)
  r.B.dispatch('pointerdown', { ...EXTRA, clientX: 5, clientY: 55 })
  r.up(250, 150, TOUCH)
  assert.deepEqual(r.of('drop').map((e) => ids(e.sources)), [['A']])
  r.B.dispatch('pointerup', { ...EXTRA, clientX: 5, clientY: 55 })
  assert.equal(r.added.length, 0)
  assert.equal(r.B.dispatch('click').prevented, true, 'its click is swallowed too')
  r.advance(1000)
  // only what attach() of the private Gestures keeps for the life of the drag
  const idle = build()
  assert.equal(before(), idle.win.count())
  r.down(r.A, 20, 20, TOUCH); r.advance(400)
  assert.equal(r.drag.state.phase, 'dragging', 'the next drag is normal')
  r.up(250, 150, TOUCH)
})

test('a finger whose up never came is forgotten at the next first finger; destroy removes everything', () => {
  const r = several()
  r.B.dispatch('pointerdown', { ...EXTRA, clientY: 55 })
  r.up(250, 150, TOUCH)
  r.advance(1000)
  r.B.dispatch('pointerdown', { pointerType: 'touch', pointerId: 9, clientY: 55 })
  assert.equal(r.win.capturing.get('pointerdown')!.size, 0)
  const s = several()
  s.B.dispatch('pointerdown', { ...EXTRA, clientY: 55 })
  s.drag.destroy()
  assert.equal(s.win.count(), 0)
  assert.equal(s.root.count(), 0)
  assert.deepEqual(dragging(s), [])
})

test('a second finger still cancels without multiple, and before the lift', () => {
  const r = several({ multiple: false })
  r.tap(r.B)
  assert.deepEqual(r.of('cancel').map((e) => e.reason), ['multitouch'])
  const q = several({}, {}, false)
  q.down(q.A, 20, 20, TOUCH)
  q.advance(100)
  q.B.dispatch('pointerdown', { ...EXTRA, clientY: 55 })
  assert.equal(q.drag.state.phase, 'idle')
  q.advance(1000)
  assert.equal(q.ghost(), null)
  assert.equal(q.log.length, 0)
})

test('a shared Gestures fed by the app, even ahead of the drag: the extra finger does not cancel the lifted source', () => {
  for (const early of [false, true]) {
    const r = several({}, { shared: true }, false)
    const off = attach((early ? r.win : r.root) as any, r.gestures!, { window: r.win, track: 'window', listenCapture: early })
    r.down(r.A, 20, 20, TOUCH)
    r.advance(400)
    r.tap(r.B)
    assert.equal(r.drag.state.phase, 'dragging', String(early))
    assert.deepEqual(ids(r.drag.state.sources), ['A', 'B'], String(early))
    r.move(30, 20, TOUCH)
    r.move(250, 150, TOUCH)
    r.up(250, 150, TOUCH)
    assert.equal(r.of('drop').length, 1, String(early))
    off()
  }
})

test('an added source that leaves the DOM stays; the sources that took its place can be added', () => {
  const r = several()
  r.tap(r.B)
  r.B.remove()
  const n = r.root.append(new FakeEl('div'))
  n.setAttribute('data-gos-drag', ''); n.dataset.id = 'N'; n.rect = { left: 0, top: 50, width: 100, height: 40 }
  r.tap(n)
  r.move(30, 20, TOUCH)
  r.move(250, 150, TOUCH)
  r.up(250, 150, TOUCH)
  assert.deepEqual(r.of('drop').map((e) => ids(e.sources)), [['A', 'B', 'N']])
  assert.equal(r.B.hasAttribute('data-gos-dragging'), false)
})

test('the mouse and a virtual pointer are unchanged by multiple', () => {
  const r = several({}, {}, false)
  r.down(r.A, 20, 20); r.move(40, 20)
  r.tap(r.B)
  assert.deepEqual(ids(r.drag.state.sources), ['A'])
  assert.equal(r.win.capturing.get('pointerdown')?.size ?? 0, 0)
  r.up(250, 150)
  const v = several({}, { shared: true }, false)
  const vp = createVirtualPointer(v.gestures!, { kind: 'touch', now: v.now })
  vp.move(20, 20); vp.down(); v.advance(400)
  assert.equal(v.drag.state.phase, 'dragging')
  assert.equal(v.win.capturing.get('pointerdown')?.size ?? 0, 0)
  vp.up()
})
