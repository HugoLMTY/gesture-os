import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHandoff, createHandoffSpatial, createMemoryHub, trackWindowPlacement, windowPlacement } from '../src/handoff/index.ts'
import { fakeView } from './handoff-fixtures.ts'

const WIN = { screenX: 96, screenY: 192, outerWidth: 960, outerHeight: 768, innerWidth: 940, innerHeight: 700 }

test('the rectangle in mm from a window: the content area, or the whole window', () => {
  // side frame 10 px, toolbars 58 px: content at (106, 192 + 68 - 10 = 250), 940 x 700
  assert.deepEqual(windowPlacement(WIN), { x: 28, y: 66, width: 249, height: 185 })
  assert.deepEqual(windowPlacement(WIN, { content: false }), { x: 25, y: 51, width: 254, height: 203 })
  assert.deepEqual(windowPlacement({ screenX: 96, screenY: 96, outerWidth: 192, outerHeight: 192 }), { x: 25, y: 25, width: 51, height: 51 })   // no inner size: the outer one
  assert.deepEqual(windowPlacement({ ...WIN, screenX: -96 }, { content: false })?.x, -25)          // a second monitor to the left
  assert.deepEqual(windowPlacement({ screenX: 0, screenY: 0, outerWidth: 192, outerHeight: 192 }, { ppi: 192 }), { x: 0, y: 0, width: 25, height: 25 })
})

test('unreadable or absurd windows give null and never throw', () => {
  for (const w of [{}, { screenX: NaN, screenY: 0, outerWidth: 1, outerHeight: 1 }, { screenX: 0, screenY: 0, outerWidth: 0, outerHeight: 10 }, { screenX: '1', screenY: 0, outerWidth: 5, outerHeight: 5 } as never, null as never, 5 as never]) assert.equal(windowPlacement(w), null)
  const hostile = new Proxy({}, { get() { throw new Error('no') } })
  assert.equal(windowPlacement(hostile), null)
  assert.equal(windowPlacement({ ...WIN, innerWidth: 99999 })?.width, 254)      // an inner size larger than the outer one is not believed
  assert.doesNotThrow(() => windowPlacement(undefined))
})

function manual() {
  let n = 0
  const timers = new Map<number, () => void>()
  return { setTimer: (fn: () => void) => { timers.set(++n, fn); return n }, clearTimer: (h: unknown) => { timers.delete(h as number) }, fire() { const f = [...timers.values()]; timers.clear(); f.forEach((x) => x()) }, get size() { return timers.size } }
}
const tick = () => new Promise<void>((r) => setImmediate(r))

function rig() {
  const hub = createMemoryHub()
  const join = (name: string, desktop?: string) => {
    const tr = hub.join({ id: `peer-${name}`, name })
    const h = createHandoff({ transport: tr })
    h.register({}, fakeView('doc', 1).view)
    return createHandoffSpatial({ handoff: h, transport: tr, device: `dev-${name}`, size: () => ({ width: 1000, height: 600 }), desktop })
  }
  return { join }
}

test('places this window once a window of the same desktop is online, and follows it', async () => {
  const { join } = rig()
  const t = manual()
  const win = { ...WIN }
  const A = join('A', 'desk-1')
  const stop = trackWindowPlacement(A, { win, setTimer: t.setTimer, clearTimer: t.clearTimer })
  assert.equal(A.arrangement().screens['dev-A'], undefined)               // alone: nothing to be next to
  const B = join('B', 'desk-1')
  await tick()
  assert.deepEqual(A.arrangement().screens['dev-A'], { x: 28, y: 66, width: 249, height: 185 })
  const first = A.arrangement()
  win.screenX += 2; t.fire()                                                // below the tolerance: the plan is not touched
  assert.equal(A.arrangement(), first)
  win.screenX = 96 + 960; win.outerWidth = 800; win.innerWidth = 780; t.fire()
  assert.deepEqual(A.arrangement().screens['dev-A'], windowPlacement(win))
  await tick()
  assert.deepEqual(B.arrangement().screens['dev-A'], windowPlacement(win))   // and the plan is shared as usual
  stop()
  assert.equal(t.size, 0)
  win.screenY += 500; t.fire()
  assert.notDeepEqual(A.arrangement().screens['dev-A'], windowPlacement(win))
})

test('another desktop, or none: never placed; other devices are never moved', async () => {
  const { join } = rig()
  const t = manual()
  const A = join('A', 'desk-1'), B = join('B', 'desk-2'), C = join('C')
  await tick()
  trackWindowPlacement(A, { win: WIN, setTimer: t.setTimer, clearTimer: t.clearTimer })
  t.fire()
  assert.deepEqual(A.arrangement().screens, {})
  const D = join('D', 'desk-1')
  void B; void C; void D
  await tick()
  assert.deepEqual(Object.keys(A.arrangement().screens), ['dev-A'])          // only itself, never B, C or D
  const none = join('N')
  trackWindowPlacement(none, { win: WIN, setTimer: t.setTimer, clearTimer: t.clearTimer })
  t.fire()
  assert.deepEqual(Object.keys(none.arrangement().screens), ['dev-A'])        // no desktop key at all: the shared plan it was given, never itself
})

test('stops on destroy; an unreadable window leaves the plan alone', async () => {
  const { join } = rig()
  const t = manual()
  const A = join('A', 'd'), B = join('B', 'd')
  await tick()
  void B
  trackWindowPlacement(A, { win: {}, setTimer: t.setTimer, clearTimer: t.clearTimer })
  t.fire()
  assert.deepEqual(A.arrangement().screens, {})
  A.destroy()
  assert.equal(t.size, 0)
})

test('the desktop key is announced to the others', async () => {
  const { join } = rig()
  const A = join('A', 'desk-1'), B = join('B', 'desk-1'), C = join('C', 'desk-2')
  await tick()
  assert.equal(A.desktop, 'desk-1')
  assert.deepEqual(A.screens().map((s) => [s.device, s.desktop]), [['dev-A', 'desk-1'], ['dev-B', 'desk-1'], ['dev-C', 'desk-2']])
  void B; void C
})
