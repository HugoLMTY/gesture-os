import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createDragCore, dragScrollDelta, ghostOrigin, type DragCoreEvent } from '../src/drag/core.ts'

// A clock whose timers fire when moved by hand.
function clock() {
  let now = 0, id = 0
  const timers = new Map<number, { at: number; fn: () => void }>()
  return {
    setTimer: (fn: () => void, ms: number) => { const i = ++id; timers.set(i, { at: now + ms, fn }); return i },
    clearTimer: (h: unknown) => { timers.delete(h as number) },
    advance(ms: number) {
      now += ms
      for (const [i, t] of [...timers]) if (t.at <= now) { timers.delete(i); t.fn() }
    },
    pending: () => timers.size,
  }
}
type S = { id: string; parent: string | null }
type T = { id: string }
// Folders: a tree where a folder cannot go into itself, a descendant or where it already is.
const make = (accept?: (s: S, t: T) => boolean, openDelayMs?: number | null) => {
  const c = clock()
  const core = createDragCore<S, T>({ ...(accept ? { accept } : {}), ...(openDelayMs !== undefined ? { openDelayMs } : {}), setTimer: c.setTimer, clearTimer: c.clearTimer })
  const log: DragCoreEvent<S, T>[] = []
  core.on((e) => { log.push(e) })
  return { core, c, log, types: () => log.map((e) => e.type) }
}
const card: S = { id: 'rose', parent: 'g1' }
const g1: T = { id: 'g1' }, g2: T = { id: 'g2' }, root: T = { id: 'root' }
const notHere = (s: S, t: T) => s.parent !== t.id

test('press then lift: pending, then dragging; nothing else moves it', () => {
  const { core, types } = make()
  assert.equal(core.state.phase, 'idle')
  assert.equal(core.lift([g1]), false, 'a lift needs a press')
  assert.equal(core.press(card), true)
  assert.equal(core.press(card), false, 'one at a time')
  assert.deepEqual({ ...core.state }, { phase: 'pending', source: card, sources: [card], over: null, accepted: false })
  assert.equal(core.lift([g1]), true)
  assert.equal(core.state.phase, 'dragging')
  assert.deepEqual(types(), ['start'])
})

test('release: a press that never lifted ends silently', () => {
  const { core, log } = make()
  core.press(card)
  core.release()
  assert.equal(core.state.phase, 'idle')
  assert.deepEqual(log, [])
  core.cancel('api')
  assert.deepEqual(log, [], 'cancel of an idle core does nothing')
})

test('accept is evaluated once per target at the lift, for all of them', () => {
  const seen: string[] = []
  const { core } = make((s, t) => { seen.push(t.id); return notHere(s, t) })
  core.press(card)
  core.lift([g1, g2, root])
  assert.deepEqual(seen, ['g1', 'g2', 'root'])
  assert.equal(core.accepts(g1), false)
  assert.equal(core.accepts(g2), true)
  core.hover(g2); core.hover(g1); core.hover(g2)
  assert.deepEqual(seen, ['g1', 'g2', 'root'], 'the verdict is kept')
})

test('a target that appears is validated on sync; one that leaves is forgotten', () => {
  const seen: string[] = []
  const { core } = make((s, t) => { seen.push(t.id); return notHere(s, t) })
  core.press(card)
  core.lift([g1])
  const r = core.sync([g1, g2])
  assert.deepEqual({ added: r.added.map((t) => t.id), removed: r.removed.map((t) => t.id) }, { added: ['g2'], removed: [] })
  assert.equal(core.accepts(g2), true)
  const r2 = core.sync([g2])
  assert.deepEqual(r2.removed.map((t) => t.id), ['g1'])
  assert.deepEqual(seen, ['g1', 'g2'])
  // a target never synced is still validated the first time it is asked
  assert.equal(core.accepts(root), true)
})

test('accept that throws or says false refuses; undefined accepts everything', () => {
  const quiet = console.error
  console.error = () => {}
  try {
    const { core } = make(() => { throw new Error('boom') })
    core.press(card); core.lift([g1])
    assert.equal(core.accepts(g1), false)
  } finally { console.error = quiet }
  const free = make()
  free.core.press(card); free.core.lift([g1])
  assert.equal(free.core.accepts(g1), true)
})

test('hover reports each change once, with the verdict; hovering nothing is a change', () => {
  const { core, log } = make(notHere)
  core.press(card); core.lift([g1, g2])
  core.hover(g2); core.hover(g2)
  core.hover(g1)
  core.hover(null)
  const overs = log.filter((e) => e.type === 'over') as Extract<DragCoreEvent<S, T>, { type: 'over' }>[]
  assert.deepEqual(overs.map((e) => [e.target?.id ?? null, e.accepted]), [['g2', true], ['g1', false], [null, false]])
  assert.deepEqual({ ...core.state }, { phase: 'dragging', source: card, sources: [card], over: null, accepted: false })
})

test('drop over an accepting target', () => {
  const { core, log } = make(notHere)
  core.press(card); core.lift([g1, g2]); core.hover(g2)
  const e = core.end()
  assert.deepEqual(e, { type: 'drop', source: card, target: g2 })
  assert.equal(log.at(-1), e)
  assert.equal(core.state.phase, 'idle')
})

test('release over a refusing target cancels with reason refused, over nothing with reason outside', () => {
  const a = make(notHere)
  a.core.press(card); a.core.lift([g1, g2]); a.core.hover(g1)
  assert.deepEqual(a.core.end(), { type: 'cancel', source: card, reason: 'refused' })
  const b = make(notHere)
  b.core.press(card); b.core.lift([g1]); b.core.hover(g1); b.core.hover(null)
  assert.deepEqual(b.core.end(), { type: 'cancel', source: card, reason: 'outside' })
})

test('cancel: any reason while dragging; nothing is emitted for a pending press', () => {
  const a = make()
  a.core.press(card); a.core.cancel('escape')
  assert.deepEqual(a.log, [])
  assert.equal(a.core.state.phase, 'idle')
  const b = make()
  b.core.press(card); b.core.lift([g1]); b.core.hover(g1)
  b.core.cancel('escape')
  assert.deepEqual(b.log.at(-1), { type: 'cancel', source: card, reason: 'escape' })
  assert.equal(b.core.state.over, null)
  assert.equal(b.core.press(card), true, 'ready for the next drag')
})

test('open: hovering an accepting target for openDelayMs fires once; leaving first fires nothing', () => {
  const { core, c, types } = make(notHere)
  core.press(card); core.lift([g1, g2])
  core.hover(g2)
  c.advance(799)
  assert.equal(types().includes('open'), false)
  c.advance(1)
  assert.equal(types().filter((t) => t === 'open').length, 1)
  c.advance(5000)
  assert.equal(types().filter((t) => t === 'open').length, 1, 'once per hover')
  core.hover(null); core.hover(g2); c.advance(400); core.hover(null); c.advance(1000)
  assert.equal(types().filter((t) => t === 'open').length, 1, 'a hover cut short never opens')
  assert.equal(c.pending(), 0)
})

test('open: never over a refusing target, never after the drop, can be turned off or changed', () => {
  const a = make(notHere)
  a.core.press(card); a.core.lift([g1]); a.core.hover(g1)
  assert.equal(a.c.pending(), 0, 'g1 refuses: no timer')
  const b = make(notHere)
  b.core.press(card); b.core.lift([g2]); b.core.hover(g2); b.core.end()
  assert.equal(b.c.pending(), 0, 'the timer dies with the drag')
  const off = make(notHere, null)
  off.core.press(card); off.core.lift([g2]); off.core.hover(g2)
  assert.equal(off.c.pending(), 0)
  const fast = make(notHere, 100)
  fast.core.press(card); fast.core.lift([g2]); fast.core.hover(g2); fast.c.advance(100)
  assert.equal(fast.types().includes('open'), true)
})

test('dragScrollDelta: still in the middle, grows towards each edge, both axes', () => {
  const band = { left: 0, top: 0, right: 400, bottom: 600 }
  assert.deepEqual(dragScrollDelta(200, 300, band), { x: 0, y: 0 })
  assert.deepEqual(dragScrollDelta(200, 0, band), { x: 0, y: -18 })
  assert.deepEqual(dragScrollDelta(200, 30, band), { x: 0, y: -9 })
  assert.deepEqual(dragScrollDelta(200, 600, band), { x: 0, y: 18 })
  assert.deepEqual(dragScrollDelta(390, 570, band, 60, 10), { x: 10 * (390 - 340) / 60, y: 5 })
  assert.deepEqual(dragScrollDelta(0, 300, band), { x: -18, y: 0 })
  assert.deepEqual(dragScrollDelta(200, 0, band, 0), { x: 0, y: 0 }, 'zone 0: off')
})

test('dragScrollDelta: a band as x, y, width, height answers like the old edges', () => {
  const old = { left: 100, top: 50, right: 500, bottom: 450 }
  const rect = { x: 100, y: 50, width: 400, height: 400 }
  for (const [x, y] of [[300, 250], [100, 50], [500, 450], [130, 420], [0, 600]]) {
    assert.deepEqual(dragScrollDelta(x, y, rect), dragScrollDelta(x, y, old))
  }
})

test('ghostOrigin keeps the grab point under the pointer once scaled', () => {
  assert.deepEqual(ghostOrigin({ x: 100, y: 100 }, { x: 50, y: 20 }, 0.6), { x: 70, y: 88 })
  assert.deepEqual(ghostOrigin({ x: 10, y: 10 }, { x: 5, y: 5 }, 1), { x: 5, y: 5 })
})

test('add and remove: a target accepts only if it accepts every source; a pair is asked once', () => {
  const asked: string[] = []
  const other: S = { id: 'zebra', parent: 'g2' }
  const { core, log, types } = make((s, t) => { asked.push(`${s.id}>${t.id}`); return notHere(s, t) })
  assert.equal(core.add(other), false, 'not dragging')
  core.press(card)
  assert.equal(core.add(other), false, 'pending')
  core.lift([g1, g2])
  core.hover(g2)
  assert.equal(core.add(card), false, 'already there')
  assert.equal(core.add(other), true)
  assert.deepEqual(core.state.sources, [card, other])
  assert.equal(core.accepts(g2), false, 'zebra is already in g2')
  assert.equal(core.state.accepted, false)
  assert.deepEqual(log.at(-1), { type: 'over', source: card, target: g2, accepted: false })
  assert.equal(core.remove(card), false, 'the held one stays')
  assert.equal(core.remove(other), true)
  assert.equal(core.remove(other), false)
  assert.equal(core.state.accepted, true)
  core.add(other)
  assert.deepEqual(asked.sort(), ['rose>g1', 'rose>g2', 'zebra>g2'], 'g1 is refused by the held one already')
  assert.deepEqual(types(), ['start', 'over', 'over', 'over', 'over'], 'one over per change of mind')
  assert.deepEqual(core.end(), { type: 'cancel', source: card, reason: 'refused' })
  assert.deepEqual(core.state.sources, [])
})

test('add and remove: the open timer follows the verdict and keeps running when it does not change', () => {
  const other: S = { id: 'zebra', parent: 'g2' }, free: S = { id: 'abc', parent: null }
  const { core, c, types } = make(notHere)
  core.press(card); core.lift([g2]); core.hover(g2)
  c.advance(500)
  core.add(free)
  c.advance(300)
  assert.equal(types().filter((t) => t === 'open').length, 1, 'not restarted')
  core.add(other)
  assert.equal(c.pending(), 0)
  core.remove(other)
  assert.equal(c.pending(), 1, 'armed again')
  core.add(other)
  c.advance(5000)
  assert.equal(types().filter((t) => t === 'open').length, 1)
})
