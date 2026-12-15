import { test, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { createGestures } from '../src/gestures.ts'
import { createGrid, DEFAULT_GRID, type Grid, type GridOptions } from '../src/grid/index.ts'
import type { GridLimits, GridTile } from '../src/grid/index.ts'
import type { PressConfig } from '../src/types.ts'

// ---- a fake DOM: just enough surface for the controller ----

type Fn = (ev: any) => void

class FakeEl {
  listeners = new Map<string, Set<Fn>>()
  attrs = new Map<string, string>()
  style: Record<string, string> = {}
  parentElement: FakeEl | null = null
  captured: number[] = []
  clientWidth = 0
  clientHeight = 0
  rect: { left: number; top: number; width: number; height: number } | null = null
  tag: string
  constructor(tag = 'div', props: Partial<Record<'clientWidth' | 'clientHeight', number>> = {}) {
    this.tag = tag
    Object.assign(this, props)
  }
  append(c: FakeEl) { c.parentElement = this; return c }
  addEventListener(type: string, fn: Fn) {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set())
    this.listeners.get(type)!.add(fn)
  }
  removeEventListener(type: string, fn: Fn) { this.listeners.get(type)?.delete(fn) }
  count() { return [...this.listeners.values()].reduce((n, s) => n + s.size, 0) }
  hasAttribute(n: string) { return this.attrs.has(n) }
  getAttribute(n: string) { return this.attrs.get(n) ?? null }
  setAttribute(n: string, v: string) { this.attrs.set(n, v) }
  removeAttribute(n: string) { this.attrs.delete(n) }
  contains(n: unknown) {
    for (let x = n as FakeEl | null; x; x = x.parentElement) if (x === this) return true
    return false
  }
  closest(sel: string) {
    const parts = sel.split(',').map((s) => s.trim())
    for (let x: FakeEl | null = this; x; x = x.parentElement) {
      if (parts.some((p) => (p.startsWith('[') ? x!.hasAttribute(p.slice(1, -1)) : x!.tag === p))) return x
    }
    return null
  }
  setPointerCapture(id: number) { this.captured.push(id) }
  releasePointerCapture() { /* nothing */ }
  getBoundingClientRect() { return this.rect ?? { left: 0, top: 0, width: 0, height: 0 } }
  dispatch(type: string, props: Record<string, unknown> = {}) {
    let stopped = false
    const ev: any = {
      type, target: this, prevented: false,
      pointerId: 1, pointerType: 'mouse', button: 0, isPrimary: true, clientX: 0, clientY: 0,
      shiftKey: false, ctrlKey: false, altKey: false, metaKey: false, key: '',
      stopPropagation() { stopped = true },
      preventDefault() { ev.prevented = true },
      ...props,
    }
    for (let x: FakeEl | null = this; x && !stopped; x = x.parentElement) {
      ev.currentTarget = x
      for (const fn of [...(x.listeners.get(type) ?? [])]) fn(ev)
    }
    return ev
  }
}

class FakeObserver {
  static all: FakeObserver[] = []
  disconnected = false
  cb: () => void
  constructor(cb: () => void) { this.cb = cb; FakeObserver.all.push(this) }
  observe() { /* nothing */ }
  disconnect() { this.disconnected = true }
}

const cfg: PressConfig = {
  tapPx: 5, touchFactor: 2.4, clickMs: 450, holdMs: 300, doubleMs: 320, doublePx: 40, multiTapMs: 450, multiTapPx: 14,
}
const original = (globalThis as any).ResizeObserver
beforeEach(() => { FakeObserver.all = []; (globalThis as any).ResizeObserver = FakeObserver })
afterEach(() => { (globalThis as any).ResizeObserver = original })

// 4 columns, 6 rows; the host is 344 x 520 at (100, 50): cells of 80 x 80 with a gap of 8 (pitch 88).
// Cell (col, row) has its centre at client (100 + 88 col + 40, 50 + 88 row + 40).
const LIMITS: GridLimits = { columns: 4, rows: 6, sizeOf: () => ({ min: { w: 1, h: 1 }, max: { w: 4, h: 4 } }) }
const tile = (id: string, col: number, row: number, width = 1, height = 1): GridTile => ({ id, col, row, width, height })
const cx = (col: number) => 100 + 88 * col + 40
const cy = (row: number) => 50 + 88 * row + 40

interface Rig extends ReturnType<typeof build> {}
function build(opts: Partial<GridOptions> = {}, tiles: GridTile[] = [tile('A', 0, 0), tile('B', 2, 0, 2, 1)]) {
  let now = 0
  const tickers: ((t: number) => void)[] = []
  const g = createGestures({
    config: cfg, now: () => now, setTimer: () => 0, clearTimer: () => undefined,
    ticker: (cb) => { tickers.push(cb); return () => { const i = tickers.indexOf(cb); if (i >= 0) tickers.splice(i, 1) } },
  })
  const win: any = new FakeEl()
  win.innerHeight = 600
  win.scrolled = [] as number[]
  win.scrollBy = (_x: number, y: number) => { win.scrolled.push(y) }
  const frames: (() => void)[] = []
  const frame = (cb: () => void) => { frames.push(cb); return () => { const i = frames.indexOf(cb); if (i >= 0) frames.splice(i, 1) } }
  const runFrame = () => { const f = frames.shift(); f?.() }
  const timers: (() => void)[] = []
  const host = new FakeEl('div', { clientWidth: 344, clientHeight: 520 })
  host.rect = { left: 100, top: 50, width: 344, height: 520 }
  const grid = createGrid({
    limits: LIMITS, tiles, gestures: g, window: win, frame, now: () => now, config: DEFAULT_GRID,
    setTimeout: (fn) => { timers.push(fn); return timers.length }, clearTimeout: () => undefined,
    ...opts,
  })
  grid.setHost(host as any)
  const log: [string, any][] = []
  for (const type of ['preview', 'track', 'commit', 'refused', 'select', 'cell', 'cancel', 'metrics'] as const) {
    grid.on(type, (v: unknown) => { log.push([type, v]) })
  }
  const of = (type: string) => log.filter(([t]) => t === type).map(([, v]) => v)
  const make = (id: string) => {
    const root = host.append(new FakeEl('div'))
    const grip = root.append(new FakeEl('button'))
    const body = root.append(new FakeEl('div'))
    const handle = root.append(new FakeEl('button'))
    const unmount = grid.mount({ id, root: root as any, grip: grip as any, resize: handle as any })
    return { root, grip, body, handle, unmount }
  }
  const A = make('A')
  const B = make('B')
  const advance = (ms: number) => { now += ms }
  const down = (el: FakeEl, x: number, y: number, props: Record<string, unknown> = {}) => el.dispatch('pointerdown', { clientX: x, clientY: y, ...props })
  const move = (x: number, y: number, props: Record<string, unknown> = {}) => win.dispatch('pointermove', { clientX: x, clientY: y, ...props })
  const up = (x: number, y: number, props: Record<string, unknown> = {}) => win.dispatch('pointerup', { clientX: x, clientY: y, ...props })
  const clear = () => { log.length = 0 }
  return { g, win, host, grid, A, B, log, of, clear, advance, down, move, up, frames, runFrame, tickers, timers, make, tiles }
}
const TOUCH = { pointerType: 'touch', pointerId: 7 }

// ---- mounting

test('mount: data-gos-tile, grip and handle are made touch-safe and everything is undone on unmount', () => {
  const r = build()
  assert.equal(r.A.root.getAttribute('data-gos-tile'), 'A')
  assert.equal(r.A.grip.style.touchAction, 'none')
  assert.equal(r.A.handle.style.userSelect, 'none')
  assert.equal(r.A.root.hasAttribute('tabindex'), false, 'no key support: no tabindex')
  assert.ok(r.A.root.count() > 0 && r.A.grip.count() > 0)
  r.A.unmount()
  assert.equal(r.A.root.hasAttribute('data-gos-tile'), false)
  assert.equal(r.A.root.count(), 0)
  assert.equal(r.A.grip.count(), 0)
  assert.notEqual(r.A.grip.style.touchAction, 'none')
})

test('destroy removes every listener of the elements and the window', () => {
  const r = build()
  r.grid.destroy()
  for (const el of [r.A.root, r.A.grip, r.A.handle, r.B.root, r.host, r.win]) assert.equal(el.count(), 0)
  assert.ok(FakeObserver.all.every((o) => o.disconnected))
})

test('metrics: measured from the host, announced when the host changes, boxes follow', () => {
  const r = build()
  assert.deepEqual(r.grid.metrics, { cellW: 80, cellH: 80, gap: 8 })
  assert.deepEqual(r.grid.box('B'), { x: 176, y: 0, width: 168, height: 80 })
  r.host.clientWidth = 1032; r.host.clientHeight = 1560
  r.clear()
  FakeObserver.all[0].cb()
  assert.deepEqual(r.of('metrics')[0], { cellW: 252, cellH: 1520 / 6, gap: 8 })
  r.grid.setGap(0)
  assert.equal(r.grid.metrics?.gap, 0)
  r.grid.setGap(null)
  assert.equal(r.grid.metrics?.gap, 8)
})

test("square cells: the height of a cell is its width, whatever the host's height", () => {
  const r = build({ cells: 'square' })
  r.host.clientHeight = 30
  r.grid.setLimits(LIMITS)
  assert.deepEqual(r.grid.metrics, { cellW: 80, cellH: 80, gap: 8 })
})

// ---- moving

test('a mouse drag on the body moves the tile: track, preview, then one commit', () => {
  const r = build()
  r.down(r.A.body, cx(0), cy(0))
  r.move(cx(0) + 4, cy(0))
  assert.equal(r.grid.busy, false, 'under the threshold nothing started')
  r.move(cx(0) + 12, cy(0) + 6)
  assert.equal(r.grid.busy, true)
  assert.equal(r.A.root.hasAttribute('data-gos-dragging'), true)
  assert.equal(r.A.root.hasAttribute('data-gos-lifted'), true)
  assert.equal(r.host.getAttribute('data-gos-active'), 'move')
  r.move(cx(3), cy(2))
  const t = r.grid.track!
  assert.deepEqual([t.kind, t.id, t.col, t.row, t.valid], ['move', 'A', 3, 2, true])
  assert.deepEqual(t.box, { x: 264, y: 176, width: 80, height: 80 }, 'follows the pointer, the grab point kept')
  assert.deepEqual(r.grid.preview?.find((x) => x.id === 'A'), tile('A', 3, 2))
  r.up(cx(3), cy(2))
  const commits = r.of('commit')
  assert.equal(commits.length, 1)
  assert.deepEqual(commits[0].tile, tile('A', 3, 2))
  assert.equal(commits[0].kind, 'move')
  assert.equal(commits[0].source, 'pointer')
  assert.equal(commits[0].tiles.length, 2)
  assert.equal(r.grid.preview, null)
  assert.equal(r.grid.track, null)
  assert.equal(r.grid.busy, false)
  assert.equal(r.A.root.hasAttribute('data-gos-dragging'), false)
  assert.equal(r.host.hasAttribute('data-gos-active'), false)
  assert.equal(r.of('cancel').length, 0)
})

test('the tile is controlled: nothing changes in grid.tiles until the app applies the commit', () => {
  const r = build()
  r.down(r.A.body, cx(0), cy(0)); r.move(cx(0) + 12, cy(0)); r.move(cx(1), cy(1)); r.up(cx(1), cy(1))
  assert.deepEqual(r.grid.tiles.find((x) => x.id === 'A'), tile('A', 0, 0))
  r.grid.setTiles(r.of('commit')[0].tiles)
  assert.deepEqual(r.grid.tiles.find((x) => x.id === 'A'), tile('A', 1, 1))
})

test('a drag over another tile previews the push-down cascade; the commit carries the whole plan', () => {
  const r = build()
  r.down(r.A.body, cx(0), cy(0)); r.move(cx(0) + 12, cy(0)); r.move(cx(2), cy(0))
  const plan = r.grid.preview!
  assert.deepEqual(plan.find((x) => x.id === 'A'), tile('A', 2, 0))
  assert.deepEqual(plan.find((x) => x.id === 'B'), tile('B', 2, 1, 2, 1))
  r.up(cx(2), cy(0))
  assert.deepEqual(r.of('commit')[0].tiles.find((x: GridTile) => x.id === 'B'), tile('B', 2, 1, 2, 1))
})

test('dropping back on the starting cell: no commit, the preview goes back to null', () => {
  const r = build()
  r.down(r.A.body, cx(0), cy(0)); r.move(cx(0) + 12, cy(0)); r.move(cx(3), cy(3))
  assert.notEqual(r.grid.preview, null)
  r.move(cx(0), cy(0))
  assert.equal(r.grid.preview, null)
  r.up(cx(0), cy(0))
  assert.equal(r.of('commit').length, 0)
})

test('a drag from the grip works the same, and a tap on the grip selects', () => {
  const r = build()
  r.down(r.A.grip, cx(0), cy(0)); r.move(cx(0) + 12, cy(0)); r.move(cx(1), cy(0)); r.up(cx(1), cy(0))
  assert.deepEqual(r.of('commit')[0].tile, tile('A', 1, 0))
  r.clear(); r.advance(1000)
  r.down(r.A.grip, cx(0), cy(0)); r.advance(30); r.up(cx(0), cy(0))
  assert.deepEqual(r.of('select'), [{ id: 'A', double: false }])
})

test('a press on a button, a link or a [data-gos-no-drag] part of the tile never starts a drag', () => {
  const r = build()
  const nested = r.A.root.append(new FakeEl('div'))
  nested.setAttribute('data-gos-no-drag', '')
  const inner = nested.append(new FakeEl('div'))
  const button = r.A.root.append(new FakeEl('button'))
  for (const el of [inner, button]) {
    r.down(el, cx(0), cy(0)); r.move(cx(0) + 20, cy(0)); r.move(cx(2), cy(2)); r.up(cx(2), cy(2))
    r.advance(1000)
  }
  assert.equal(r.of('commit').length, 0)
  assert.equal(r.of('select').length, 0)
  // Not even captured by the root: the click that follows must reach the button, not the tile.
  assert.deepEqual(r.A.root.captured, [])
})

test('a nested gesture of the app (same Gestures, higher priority) wins over moving the tile', () => {
  const r = build()
  const photo = r.A.body.append(new FakeEl('div'))
  photo.setAttribute('data-gos-no-drag', '')
  const taken: string[] = []
  r.g.on('drag', (e) => { taken.push(e.phase!); return true }, { priority: 50 })
  // The photo's own attach would call pointerDown too: the grid must not claim a press that began inside it.
  r.g.pointerDown({ pointerId: 1, kind: 'mouse', button: 'left', x: cx(0), y: cy(0), mods: { shift: false, ctrl: false, alt: false, meta: false }, target: photo })
  r.g.pointerMove({ pointerId: 1, x: cx(0) + 30, y: cy(0), mods: { shift: false, ctrl: false, alt: false, meta: false } })
  r.g.pointerUp({ pointerId: 1, x: cx(0) + 30, y: cy(0), mods: { shift: false, ctrl: false, alt: false, meta: false } })
  assert.deepEqual(taken, ['start', 'end'])
  assert.equal(r.grid.busy, false)
})

// ---- refusals

test('a spot where the cascade would leave the grid is refused (push); the last valid plan is kept', () => {
  const tiles = [tile('A', 0, 0), tile('C', 0, 4, 4, 1), tile('D', 0, 5, 4, 1)]
  const r = build({}, tiles)
  r.down(r.A.body, cx(0), cy(0)); r.move(cx(0) + 12, cy(0)); r.move(cx(1), cy(1))
  const valid = r.grid.preview
  assert.deepEqual(valid?.find((x) => x.id === 'A'), tile('A', 1, 1))
  r.clear()
  r.move(cx(1), cy(4))
  const refused = r.of('refused')
  assert.equal(refused.length, 1)
  assert.deepEqual([refused[0].reason, refused[0].kind, refused[0].source, refused[0].fresh, refused[0].edge], ['push', 'move', 'pointer', true, 'bottom'])
  assert.equal(r.grid.preview, valid, 'the plan is the last valid one')
  assert.equal(r.grid.track!.valid, false)
  assert.deepEqual([r.grid.track!.col, r.grid.track!.row], [1, 1])
  r.move(cx(1), cy(4) + 2)
  assert.equal(r.of('refused')[1].fresh, false, 'the same contact: not fresh again')
  r.move(cx(2), cy(1))
  assert.equal(r.grid.track!.valid, true)
  r.move(cx(2), cy(4))
  assert.equal(r.of('refused').at(-1).fresh, true, 'a new contact')
  r.move(cx(1), cy(1))
  r.up(cx(1), cy(1))
  assert.deepEqual(r.of('commit')[0].tile, tile('A', 1, 1))
})

test('a drag past the host edge reports edge refusals, fresh once per contact', () => {
  const r = build({}, [tile('A', 1, 1)])
  r.down(r.A.body, cx(1), cy(1)); r.move(cx(1) + 12, cy(1)); r.clear()
  r.move(60, cy(1))
  assert.deepEqual(r.of('refused').map((x) => [x.edge, x.reason, x.fresh]), [['left', 'edge', true]])
  r.move(40, cy(1))
  assert.equal(r.of('refused')[1].fresh, false)
  assert.equal(r.grid.track!.col, 0)
  assert.equal(r.grid.track!.box.x, 0, 'the box stays inside the host')
  r.move(cx(1), cy(1))
  r.move(40, cy(1))
  assert.equal(r.of('refused').at(-1).fresh, true)
})

// ---- cancel

test('Escape cancels a drag: no commit, preview and track cleared, flags removed, cancel emitted', () => {
  const r = build()
  r.down(r.A.body, cx(0), cy(0)); r.move(cx(0) + 12, cy(0)); r.move(cx(3), cy(3))
  r.clear()
  r.win.dispatch('keydown', { key: 'Escape' })
  assert.equal(r.of('commit').length, 0)
  assert.deepEqual(r.of('cancel'), [{ kind: 'move', id: 'A' }])
  assert.equal(r.grid.preview, null)
  assert.equal(r.grid.track, null)
  assert.equal(r.A.root.hasAttribute('data-gos-dragging'), false)
  r.up(cx(3), cy(3))
  assert.equal(r.of('commit').length, 0)
})

test('window blur, a lost pointer and removing the tile cancel too', () => {
  const r = build()
  r.down(r.A.body, cx(0), cy(0)); r.move(cx(0) + 12, cy(0)); r.move(cx(3), cy(3))
  r.win.dispatch('blur')
  assert.equal(r.of('cancel').length, 1)
  r.advance(1000)
  r.down(r.A.body, cx(0), cy(0)); r.move(cx(0) + 12, cy(0))
  r.win.dispatch('pointercancel')
  assert.equal(r.of('cancel').length, 2)
  r.advance(1000)
  r.down(r.A.body, cx(0), cy(0)); r.move(cx(0) + 12, cy(0))
  r.grid.setTiles([tile('B', 2, 0, 2, 1)])
  assert.equal(r.of('cancel').length, 3)
  assert.equal(r.grid.busy, false)
  r.advance(1000)
  r.grid.setTiles([tile('A', 0, 0), tile('B', 2, 0, 2, 1)])
  r.down(r.A.body, cx(0), cy(0)); r.move(cx(0) + 12, cy(0))
  r.A.unmount()
  assert.equal(r.of('cancel').length, 4)
  assert.equal(r.of('commit').length, 0)
})

test('grid.cancel() ends the gesture without a commit', () => {
  const r = build()
  r.down(r.B.body, cx(2), cy(0)); r.move(cx(2) + 12, cy(0)); r.move(cx(1), cy(3))
  r.grid.cancel()
  assert.equal(r.grid.busy, false)
  assert.equal(r.of('commit').length, 0)
})

// ---- the click after a drag

test('the click that follows a drag is swallowed once, a tap is not', () => {
  const r = build()
  r.down(r.A.body, cx(0), cy(0)); r.move(cx(0) + 12, cy(0)); r.move(cx(1), cy(0)); r.up(cx(1), cy(0))
  assert.equal(r.grid.recentlyDragged(), true)
  let stopped = 0
  const click = () => r.win.dispatch('click', { stopPropagation() { stopped++ } })
  const first = click()
  assert.equal(first.prevented, true)
  assert.equal(stopped, 1)
  click()
  assert.equal(stopped, 1, 'only the one click')
  r.advance(1000)
  assert.equal(r.grid.recentlyDragged(), false)
  r.down(r.A.body, cx(0), cy(0)); r.advance(30); r.up(cx(0), cy(0))
  assert.equal(click().prevented, false)
})

test('the guard goes away by itself when no click comes', () => {
  const r = build()
  r.down(r.A.body, cx(0), cy(0)); r.move(cx(0) + 12, cy(0)); r.move(cx(1), cy(0)); r.up(cx(1), cy(0))
  assert.ok(r.win.count() > 0)
  r.timers.at(-1)!()
  assert.equal(r.win.listeners.get('click')?.size ?? 0, 0)
})

// ---- resize

test('the resize handle resizes at once, snaps to cells and commits the size', () => {
  const r = build({}, [tile('A', 0, 0)])
  r.down(r.A.handle, cx(0) + 40, cy(0) + 40)
  r.move(cx(0) + 40 + 12, cy(0) + 40)
  assert.equal(r.A.root.hasAttribute('data-gos-resizing'), true)
  assert.equal(r.host.getAttribute('data-gos-active'), 'resize')
  r.move(cx(1) + 40, cy(2) + 40)
  assert.deepEqual([r.grid.track!.kind, r.grid.track!.width, r.grid.track!.height], ['resize', 2, 3])
  assert.deepEqual(r.grid.track!.box, { x: 0, y: 0, width: 168, height: 256 })
  r.up(cx(1) + 40, cy(2) + 40)
  const c = r.of('commit')[0]
  assert.deepEqual([c.kind, c.tile], ['resize', tile('A', 0, 0, 2, 3)])
  assert.equal(r.A.root.hasAttribute('data-gos-resizing'), false)
})

test('resizing pushes what it covers, and reports min, max and the edge', () => {
  const limits: GridLimits = { columns: 4, rows: 6, sizeOf: (id) => (id === 'A' ? { min: { w: 2, h: 1 }, max: { w: 3, h: 3 } } : undefined) }
  const r = build({ limits }, [tile('A', 0, 0, 2, 1), tile('B', 0, 1)])
  r.down(r.A.handle, cx(1) + 40, cy(0) + 40); r.move(cx(1) + 40 + 12, cy(0) + 40); r.clear()
  r.move(cx(1) + 40, cy(1) + 40)
  assert.deepEqual(r.grid.preview?.find((x) => x.id === 'B'), tile('B', 0, 2))
  r.move(cx(0) + 40, cy(0) + 40)
  assert.deepEqual(r.of('refused').at(-1), { id: 'A', kind: 'resize', reason: 'min', edge: 'right', source: 'pointer', requested: 1, granted: 2, fresh: true })
  r.move(cx(3) + 40, cy(0) + 40)
  const max = r.of('refused').at(-1)
  assert.deepEqual([max.reason, max.edge, max.requested, max.granted], ['max', 'right', 4, 3])
  r.move(cx(2) + 40, cy(0) + 40)
  r.up(cx(2) + 40, cy(0) + 40)
  assert.deepEqual(r.of('commit')[0].tile, tile('A', 0, 0, 3, 1))
})

test('a tile at the right edge: growing it is refused with the edge reason', () => {
  const r = build({}, [tile('A', 3, 0)])
  r.down(r.A.handle, cx(3) + 40, cy(0) + 40); r.move(cx(3) + 40 + 12, cy(0) + 40); r.clear()
  r.move(cx(3) + 40 + 100, cy(0) + 40)
  const f = r.of('refused')
  assert.deepEqual(f.map((x) => [x.reason, x.edge]), [['edge', 'right']])
})

// ---- taps

test('a tap selects a tile, a second quick tap is a double; a tap on an empty cell emits cell', () => {
  const r = build()
  r.down(r.B.body, cx(2), cy(0)); r.advance(30); r.up(cx(2), cy(0)); r.advance(50)
  r.down(r.B.body, cx(2), cy(0)); r.advance(30); r.up(cx(2), cy(0)); r.advance(1000)
  assert.deepEqual(r.of('select'), [{ id: 'B', double: false }, { id: 'B', double: true }])
  r.down(r.host, cx(1), cy(3)); r.advance(30); r.up(cx(1), cy(3))
  assert.deepEqual(r.of('cell'), [{ col: 1, row: 3, double: false }])
  r.advance(1000)
  r.down(r.host, cx(2) + 10, cy(0)); r.advance(30); r.up(cx(2) + 10, cy(0))
  assert.equal(r.of('cell').length, 1, 'a cell under a tile is not empty')
  r.advance(1000)
  r.down(r.host, 90, 20); r.advance(30); r.up(90, 20)
  assert.equal(r.of('cell').length, 1, 'outside the grid')
})

test('moving more than the drag threshold is not a tap', () => {
  const r = build({}, [tile('A', 0, 0)])
  r.down(r.A.body, cx(0), cy(0)); r.move(cx(0) + 30, cy(0)); r.move(cx(0), cy(0)); r.up(cx(0), cy(0))
  assert.equal(r.of('select').length, 0)
})

// ---- touch

test('a finger that moves before the hold is a page scroll: nothing starts, nothing is claimed', () => {
  const r = build()
  r.down(r.A.body, cx(0), cy(0), TOUCH); r.advance(30)
  r.move(cx(0), cy(0) + 60, TOUCH)
  r.move(cx(0), cy(0) + 120, TOUCH)
  assert.equal(r.grid.busy, false)
  r.up(cx(0), cy(0) + 120, TOUCH)
  assert.equal(r.of('commit').length, 0)
  assert.equal(r.of('select').length, 0)
  assert.equal(r.A.root.hasAttribute('data-gos-lifted'), false)
})

test('a finger that holds (touchHoldMs) lifts the tile, then moves it', () => {
  const r = build()
  r.down(r.A.body, cx(0), cy(0), TOUCH)
  r.advance(100); r.move(cx(0) + 2, cy(0), TOUCH)
  assert.equal(r.A.root.hasAttribute('data-gos-lifted'), false, 'not yet')
  r.advance(150); r.move(cx(0) + 3, cy(0), TOUCH)
  assert.equal(r.A.root.hasAttribute('data-gos-lifted'), true, 'held')
  assert.equal(r.grid.busy, false)
  r.move(cx(1), cy(1), TOUCH)
  assert.equal(r.grid.busy, true)
  r.move(cx(2), cy(3), TOUCH)
  assert.deepEqual([r.grid.track!.col, r.grid.track!.row], [2, 3])
  r.up(cx(2), cy(3), TOUCH)
  assert.deepEqual(r.of('commit')[0].tile, tile('A', 2, 3))
  assert.equal(r.A.root.hasAttribute('data-gos-lifted'), false)
})

test('the hold delay is the config touchHoldMs; a mouse never waits', () => {
  const r = build({ config: { ...DEFAULT_GRID, touchHoldMs: 500 } })
  r.down(r.A.body, cx(0), cy(0), TOUCH); r.advance(300); r.move(cx(0), cy(0), TOUCH)
  assert.equal(r.A.root.hasAttribute('data-gos-lifted'), false)
  r.advance(250); r.move(cx(0) + 1, cy(0), TOUCH)
  assert.equal(r.A.root.hasAttribute('data-gos-lifted'), true)
  r.up(cx(0), cy(0), TOUCH)
  assert.deepEqual(r.of('select'), [{ id: 'A', double: false }], 'a held finger released in place selects')
  assert.equal(r.A.root.hasAttribute('data-gos-lifted'), false)
})

test('a finger on a tile body blocks the page scroll only once the tile is held', () => {
  const r = build()
  r.down(r.A.body, cx(0), cy(0), TOUCH)
  assert.equal(r.win.listeners.get('touchmove')?.size, 1, 'registered at the press: the browser decides at the start of the touch')
  const early = r.win.dispatch('touchmove', { cancelable: true })
  assert.equal(early.prevented, false)
  r.advance(250); r.move(cx(0) + 2, cy(0), TOUCH)
  const held = r.win.dispatch('touchmove', { cancelable: true })
  assert.equal(held.prevented, true)
  r.up(cx(0), cy(0), TOUCH)
  assert.equal(r.win.listeners.get('touchmove')?.size ?? 0, 0)
  assert.equal(r.win.listeners.get('contextmenu')?.size ?? 0, 0)
  // a finger that scrolls: still no prevention, and no listener left behind
  r.advance(1000)
  r.down(r.A.body, cx(0), cy(0), TOUCH); r.advance(30); r.move(cx(0), cy(0) + 80, TOUCH)
  assert.equal(r.win.dispatch('touchmove', { cancelable: true }).prevented, false)
  r.win.dispatch('pointercancel', TOUCH)
  assert.equal(r.win.listeners.get('touchmove')?.size ?? 0, 0)
})

test('a quick tap with a finger selects', () => {
  const r = build()
  r.down(r.A.body, cx(0), cy(0), TOUCH); r.advance(60); r.up(cx(0), cy(0), TOUCH)
  assert.deepEqual(r.of('select'), [{ id: 'A', double: false }])
})

test('a finger on the grip or the handle acts at once, without a hold', () => {
  const r = build({}, [tile('A', 0, 0)])
  r.down(r.A.grip, cx(0), cy(0), TOUCH); r.move(cx(0) + 14, cy(0), TOUCH); r.move(cx(2), cy(1), TOUCH); r.up(cx(2), cy(1), TOUCH)
  assert.deepEqual(r.of('commit')[0].tile, tile('A', 2, 1))
})

test('holdProgress is forwarded for a finger waiting on a tile, only once someone listens', () => {
  const r = build()
  assert.equal(r.tickers.length, 0)
  const seen: any[] = []
  r.grid.on('holdProgress', (p) => { seen.push(p) })
  r.down(r.A.body, cx(0), cy(0), TOUCH)
  assert.equal(r.tickers.length, 1)
  r.advance(110)
  r.tickers.shift()!(0)
  assert.equal(seen[0].id, 'A')
  assert.equal(seen[0].phase, 'start')
  assert.ok(seen[0].progress > 0.4 && seen[0].progress < 0.6)
  r.up(cx(0), cy(0), TOUCH)
  assert.equal(seen.at(-1).phase, 'end')
})

// ---- edge scroll

test('near the bottom edge of the scroller the page scrolls and the plan follows', () => {
  const r = build()
  r.down(r.A.body, cx(0), cy(0)); r.move(cx(0) + 12, cy(0)); r.move(cx(1), 580)
  r.runFrame()
  assert.ok(r.win.scrolled.length >= 1 && r.win.scrolled[0] > 0)
  r.move(cx(1), 300)
  const n = r.win.scrolled.length
  r.runFrame()
  assert.equal(r.win.scrolled.length, n, 'nothing in the middle')
  r.grid.cancel()
  assert.equal(r.frames.length, 0, 'the loop stops with the gesture')
})

test('near the top edge it scrolls up, with the configured zone and speed', () => {
  const r = build({ config: { ...DEFAULT_GRID, edgeScrollZone: 100, edgeScrollSpeed: 10 } })
  r.down(r.A.body, cx(0), cy(0)); r.move(cx(0) + 12, cy(0)); r.move(cx(1), 0)
  r.runFrame()
  assert.equal(r.win.scrolled[0], -10)
})

// ---- placing from a tray

const trayDown = (r: Rig, x: number, y: number, props: Record<string, unknown> = {}) => {
  const tray = new FakeEl('div')
  const event = { button: 0, isPrimary: true, clientX: x, clientY: y, pointerId: 5, pointerType: 'mouse', currentTarget: tray, ...props }
  return { tray, ok: r.grid.beginPlace('N', { width: 2, height: 1 }, event as any), pointerId: 5 }
}

test('beginPlace: a ghost follows the pointer, the plan previews the spot, a release over the grid commits place', () => {
  const r = build()
  const t = trayDown(r, 600, 100)
  assert.equal(t.ok, true)
  assert.equal(r.grid.busy, true)
  assert.equal(r.grid.track!.inside, false)
  assert.equal(r.grid.preview, null)
  r.move(cx(0) + 44, cy(3), { pointerId: 5 })
  assert.equal(r.grid.track!.inside, true)
  assert.deepEqual([r.grid.track!.kind, r.grid.track!.col, r.grid.track!.row, r.grid.track!.width], ['place', 0, 3, 2])
  assert.equal(r.grid.track!.box.width, 168)
  assert.deepEqual((r.grid.preview as GridTile[] | null)?.find((x) => x.id === 'N'), tile('N', 0, 3, 2, 1))
  r.move(900, 300, { pointerId: 5 })
  assert.equal(r.grid.track!.inside, false)
  assert.equal(r.grid.preview, null, 'outside: no plan')
  r.move(cx(0) + 44, cy(3), { pointerId: 5 })
  r.up(cx(0) + 44, cy(3), { pointerId: 5 })
  const c = r.of('commit')
  assert.equal(c.length, 1)
  assert.deepEqual([c[0].kind, c[0].tile, c[0].source], ['place', tile('N', 0, 3, 2, 1), 'pointer'])
  assert.equal(c[0].tiles.length, 3)
  assert.equal(r.grid.busy, false)
  assert.equal(r.win.count() > 0, true) // the click guard of the drag
})

test('beginPlace: a release outside, Escape, blur and another pointer do not commit', () => {
  const r = build()
  trayDown(r, 600, 100)
  r.move(cx(1), cy(3), { pointerId: 5 })
  r.move(700, 300, { pointerId: 5 })
  r.up(700, 300, { pointerId: 5 })
  assert.equal(r.of('commit').length, 0)
  assert.equal(r.of('cancel').length, 1)

  trayDown(r, 600, 100)
  r.move(cx(1), cy(3), { pointerId: 9 })
  assert.equal(r.grid.track!.inside, false, 'another pointer is ignored')
  r.move(cx(1), cy(3), { pointerId: 5 })
  r.win.dispatch('keydown', { key: 'Escape' })
  assert.equal(r.grid.busy, false)
  assert.equal(r.of('commit').length, 0)

  trayDown(r, 600, 100)
  r.move(cx(1), cy(3), { pointerId: 5 })
  r.win.dispatch('blur')
  assert.equal(r.grid.busy, false)
  assert.equal(r.of('commit').length, 0)
})

test('beginPlace: a plain tap on the source starts nothing the app would notice (no cancel, no click swallowed)', () => {
  const r = build()
  trayDown(r, 600, 100)
  r.up(600, 100, { pointerId: 5 })
  assert.equal(r.of('cancel').length, 0)
  assert.equal(r.of('commit').length, 0)
  assert.equal(r.win.dispatch('click').prevented, false)
})

test('beginPlace: the pointer over a spot that does not fit keeps the last valid plan', () => {
  const tiles = [tile('C', 0, 4, 4, 1), tile('D', 0, 5, 4, 1)]
  const r = build({}, tiles)
  trayDown(r, 600, 100)
  r.move(cx(0) + 44, cy(1), { pointerId: 5 })
  const plan = r.grid.preview
  assert.ok(plan)
  r.clear()
  r.move(cx(0) + 44, cy(4), { pointerId: 5 })
  assert.equal(r.of('refused')[0].reason, 'push')
  assert.equal(r.of('refused')[0].kind, 'place')
  assert.equal(r.grid.preview, plan)
  r.up(cx(0) + 44, cy(4), { pointerId: 5 })
  assert.deepEqual(r.of('commit')[0].tile, tile('N', 0, 1, 2, 1), 'the last valid spot')
})

test('beginPlace refuses a secondary button, a gesture already running and an unmeasured host', () => {
  const r = build()
  assert.equal(trayDown(r, 0, 0, { button: 2 }).ok, false)
  assert.equal(trayDown(r, 0, 0, { isPrimary: false }).ok, false)
  r.host.clientWidth = 0
  assert.equal(trayDown(r, 0, 0).ok, false)
  r.host.clientWidth = 344
  assert.equal(trayDown(r, 0, 0).ok, true)
  assert.equal(trayDown(r, 0, 0).ok, false, 'one gesture at a time')
})

// ---- keyboard

test('keys are off by default: arrows on a tile do nothing', () => {
  const r = build()
  r.A.root.dispatch('keydown', { key: 'ArrowRight' })
  r.A.handle.dispatch('keydown', { key: 'ArrowRight' })
  assert.equal(r.of('commit').length, 0)
  assert.equal(r.A.root.listeners.get('keydown')?.size ?? 0, 0)
})

test('keys on: arrows move a focused tile one cell, with refusals; Enter selects; tabindex is added and removed', () => {
  const r = build({ keys: true })
  assert.equal(r.A.root.getAttribute('tabindex'), '0')
  const e = r.A.root.dispatch('keydown', { key: 'ArrowRight' })
  assert.equal(e.prevented, true)
  assert.deepEqual([r.of('commit')[0].tile, r.of('commit')[0].source], [tile('A', 1, 0), 'key'])
  r.clear()
  r.A.root.dispatch('keydown', { key: 'ArrowLeft' })
  assert.equal(r.of('commit').length, 0)
  assert.deepEqual(r.of('refused').map((x) => [x.reason, x.edge, x.source, x.fresh, x.kind]), [['edge', 'left', 'key', true, 'move']])
  r.A.root.dispatch('keydown', { key: 'ArrowLeft' })
  assert.equal(r.of('refused')[1].fresh, true, 'keys are always fresh')
  r.A.root.dispatch('keydown', { key: 'Enter' })
  assert.deepEqual(r.of('select'), [{ id: 'A', double: false }])
  r.A.root.dispatch('keydown', { key: 'a' })
  // a key that comes from a child (the grip) is not the tile's
  r.A.grip.dispatch('keydown', { key: 'ArrowRight' })
  assert.equal(r.of('commit').length, 0)
  r.A.unmount()
  assert.equal(r.A.root.hasAttribute('tabindex'), false)
})

test('keys on: an arrow moving into another tile pushes it; into the grid bottom reports push', () => {
  const r = build({ keys: true }, [tile('A', 0, 0), tile('B', 1, 0), tile('C', 0, 1, 4, 5)])
  r.A.root.dispatch('keydown', { key: 'ArrowRight' })
  assert.equal(r.of('commit').length, 0)
  assert.deepEqual(r.of('refused').map((x) => x.reason), ['push'])
})

test('keys on: arrows on the resize handle resize by a cell, within the range', () => {
  const limits: GridLimits = { columns: 4, rows: 6, sizeOf: () => ({ min: { w: 1, h: 1 }, max: { w: 2, h: 2 } }) }
  const r = build({ keys: true, limits }, [tile('A', 0, 0)])
  r.A.handle.dispatch('keydown', { key: 'ArrowRight' })
  assert.deepEqual(r.of('commit')[0].tile, tile('A', 0, 0, 2, 1))
  assert.equal(r.of('commit')[0].kind, 'resize')
  r.grid.setTiles(r.of('commit')[0].tiles)
  r.clear()
  r.A.handle.dispatch('keydown', { key: 'ArrowRight' })
  assert.deepEqual(r.of('refused').map((x) => [x.kind, x.reason, x.edge, x.requested, x.granted]), [['resize', 'max', 'right', 3, 2]])
  r.A.handle.dispatch('keydown', { key: 'ArrowLeft' })
  assert.deepEqual(r.of('commit')[0].tile, tile('A', 0, 0, 1, 1))
  r.A.handle.dispatch('keydown', { key: 'ArrowUp' })
  assert.equal(r.of('refused').at(-1).reason, 'min')
  r.A.handle.dispatch('keydown', { key: 'x' })
})

// ---- calls

test('moveTo, resizeTo and placeAt follow the same rules, source api', () => {
  const r = build()
  assert.equal(r.grid.moveTo('A', 3, 3), true)
  assert.deepEqual([r.of('commit')[0].tile, r.of('commit')[0].source], [tile('A', 3, 3), 'api'])
  assert.equal(r.grid.moveTo('A', 0, 0), false, 'already there')
  assert.equal(r.grid.moveTo('zzz', 0, 0), false)
  assert.equal(r.grid.moveTo('A', 9, 0), true, 'brought into the grid')
  assert.deepEqual(r.of('commit')[1].tile, tile('A', 3, 0))
  assert.deepEqual(r.of('refused').map((x) => [x.edge, x.source, x.fresh]), [['right', 'api', true]])
  assert.equal(r.grid.resizeTo('A', 2, 2), true)
  assert.equal(r.of('commit')[2].kind, 'resize')
  assert.equal(r.grid.placeAt(tile('N', 0, 2, 1, 1)), true)
  assert.equal(r.of('commit')[3].kind, 'place')
  assert.equal(r.of('commit')[3].tiles.length, 3)
  assert.equal(r.grid.placeAt(tile('N', 0, 2, 1, 1)), true, 'the same id replaces')
})

test('a shared Gestures instance survives destroy; a private one does not', () => {
  const r = build()
  r.grid.destroy()
  let hit = 0
  r.g.on('tap', () => { hit++; return true })
  r.g.pointerDown({ pointerId: 3, kind: 'mouse', button: 'left', x: 0, y: 0, mods: { shift: false, ctrl: false, alt: false, meta: false } })
  r.g.pointerUp({ pointerId: 3, x: 0, y: 0, mods: { shift: false, ctrl: false, alt: false, meta: false } })
  assert.equal(hit, 1)

  const own = createGrid({ limits: LIMITS, window: new FakeEl() as any })
  own.destroy()
  own.destroy()
})

test('with no gestures given the grid makes its own, whose drag threshold is config.dragPx', () => {
  const win: any = new FakeEl()
  const host = new FakeEl('div', { clientWidth: 344, clientHeight: 520 })
  host.rect = { left: 100, top: 50, width: 344, height: 520 }
  const grid = createGrid({ limits: LIMITS, tiles: [tile('A', 0, 0)], window: win, config: { ...DEFAULT_GRID, dragPx: 20 }, frame: () => () => undefined })
  const root = host.append(new FakeEl('div'))
  grid.mount({ id: 'A', root: root as any })
  const commits: unknown[] = []
  grid.on('commit', (c) => commits.push(c))
  const down = (x: number, y: number) => root.dispatch('pointerdown', { clientX: x, clientY: y })
  const move = (x: number, y: number) => win.dispatch('pointermove', { clientX: x, clientY: y })
  down(cx(0), cy(0)); move(cx(0) + 12, cy(0))
  assert.equal(grid.busy, false, '12 px < 20 px')
  move(cx(0) + 30, cy(0))
  assert.equal(grid.busy, true)
  win.dispatch('pointerup', { clientX: cx(1), clientY: cy(0) })
  assert.equal(commits.length, 1)
  grid.destroy()
})
