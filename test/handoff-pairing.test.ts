import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createCommands } from '../src/commands.ts'
import {
  createHandoff, createHandoffSpatial, createMemoryHub, pairPlacement, type Arrangement, type Edge, type Handoff, type HandoffSpatial, type PairingEvent, type PairingProposal, type Transport,
} from '../src/handoff/index.ts'
import { fakeView } from './handoff-fixtures.ts'

const R = (x: number, y: number, width = 300, height = 200) => ({ x, y, width, height })
const MM = { width: 300, height: 200 }
const side = (device: string, edge: Edge, pos: number, mm = MM) => ({ device, edge, pos, mm })
const empty: Arrangement = { v: 1, t: 0, screens: {} }

// ---- geometry ----
test('neither placed: the source at the origin, the other across the exit edge, the two positions facing each other', () => {
  const at = (edge: Edge, fp: number, tp: number) => pairPlacement(empty, { from: side('a', edge, fp), to: side('b', edge, tp, { width: 100, height: 400 }) }).rects
  assert.deepEqual(at('right', 0.5, 0.5), { a: R(0, 0), b: { x: 300, y: -100, width: 100, height: 400 } })
  assert.deepEqual(at('left', 0.5, 0.5), { a: R(0, 0), b: { x: -100, y: -100, width: 100, height: 400 } })
  assert.deepEqual(at('bottom', 0.5, 0.5), { a: R(0, 0), b: { x: 100, y: 200, width: 100, height: 400 } })
  assert.deepEqual(at('top', 0.5, 0.5), { a: R(0, 0), b: { x: 100, y: -400, width: 100, height: 400 } })
  // the exit at a quarter faces the entry at three quarters
  const r = at('right', 0.25, 0.75)
  assert.equal(r.a.y + 0.25 * 200, r.b.y + 0.75 * 400)
  const t = at('bottom', 0.25, 0.75)
  assert.equal(t.a.x + 0.25 * 300, t.b.x + 0.75 * 100)
})

test('the placement makes them neighbours, also with offsets', async () => {
  const { neighbours } = await import('../src/handoff/index.ts')
  for (const edge of ['left', 'right', 'top', 'bottom'] as Edge[]) {
    const rects = pairPlacement(empty, { from: side('a', edge, 0.25), to: side('b', edge, 0.75) }).rects
    const n = neighbours({ v: 1, t: 1, screens: rects }, 'a').find((m) => m.device === 'b')
    assert.equal(n?.edge, edge)
    assert.ok(n && 0.25 >= n.from && 0.25 <= n.to)
  }
})

test('one placed: the other goes next to it; the placed one keeps its size and place', () => {
  const a: Arrangement = { v: 1, t: 1, screens: { a: R(1000, 500, 400, 300) } }
  const r = pairPlacement(a, { from: side('a', 'right', 0.5), to: side('b', 'left', 0.5, { width: 100, height: 100 }) })
  assert.deepEqual(r.rects, { a: R(1000, 500, 400, 300), b: { x: 1400, y: 600, width: 100, height: 100 } })
  assert.equal(r.moves, null)
  // only the entering one is placed: the source goes next to it, across the exit edge
  const b: Arrangement = { v: 1, t: 1, screens: { b: R(0, 0, 100, 100) } }
  const r2 = pairPlacement(b, { from: side('a', 'right', 0.5), to: side('b', 'left', 0.5) })
  assert.deepEqual(r2.rects, { a: { x: -300, y: -50, width: 300, height: 200 }, b: R(0, 0, 100, 100) })
  assert.equal(r2.moves, null)
})

test('both placed: the entering one moves, and says so; nothing to move when it is already there', () => {
  const a: Arrangement = { v: 1, t: 1, screens: { a: R(0, 0), b: R(900, 900) } }
  const r = pairPlacement(a, { from: side('a', 'bottom', 0.5), to: side('b', 'top', 0.5) })
  assert.deepEqual(r.rects, { a: R(0, 0), b: R(0, 200) })
  assert.equal(r.moves, 'b')
  const again = pairPlacement({ v: 1, t: 1, screens: r.rects }, { from: side('a', 'bottom', 0.5), to: side('b', 'top', 0.5) })
  assert.equal(again.moves, null)
})

test('a rotated entry edge still pairs across the exit edge; bad input gives nothing', () => {
  const r = pairPlacement(empty, { from: side('a', 'right', 0.5), to: side('b', 'top', 0.5) })
  assert.deepEqual(r.rects.b, { x: 300, y: 0, width: 300, height: 200 })
  for (const bad of [{ width: 0, height: 5 }, { width: 1e9, height: 5 }, { width: NaN, height: 5 }]) assert.deepEqual(pairPlacement(empty, { from: side('a', 'right', 0.5), to: side('b', 'left', 0.5, bad) }).rects, {})
  assert.deepEqual(pairPlacement(empty, { from: side('a', 'right', 0.5), to: side('a', 'left', 0.5) }).rects, {})
  assert.deepEqual(pairPlacement(empty, { from: side('a', 'right', NaN), to: side('b', 'left', 0.5) }).rects, {})
})

// ---- the flow ----
function clock() {
  let t = 1000, n = 0
  const timers = new Map<number, { at: number; fn: () => void }>()
  return {
    now: () => t,
    setTimer: (fn: () => void, ms: number) => { timers.set(++n, { at: t + ms, fn }); return n },
    clearTimer: (h: unknown) => { timers.delete(h as number) },
    advance(ms: number) {
      const end = t + ms
      for (;;) {
        const next = [...timers.entries()].filter(([, v]) => v.at <= end).sort((a, b) => a[1].at - b[1].at)[0]
        if (!next) break
        timers.delete(next[0]); t = Math.max(t, next[1].at); next[1].fn()
      }
      t = end
    },
  }
}
const tick = () => new Promise<void>((r) => setImmediate(r))
const SIZE = { width: 1000, height: 600 }
interface S { tr: Transport; h: Handoff; sp: HandoffSpatial; ev: PairingEvent[]; seen: { type: string; body: any }[]; saved: Arrangement[]; os: ReturnType<typeof createCommands>; received: any[]; log: string[] }

function rig(manual = true) {
  const clk = clock()
  const hub = createMemoryHub({ manual, now: clk.now })
  const settle = async () => { for (let i = 0; i < 40; i++) { await tick(); if (hub.flush() === 0 && i > 2) { await tick(); if (hub.pending === 0) return } } }
  const join = (name: string, o: { account?: string; skew?: number; autoAccept?: boolean; size?: { width: number; height: number }; sizeMm?: () => { width: number; height: number } } = {}): S => {
    const tr = hub.join({ id: `peer-${name}`, name: `Screen ${name}`, account: o.account })
    const os = createCommands()
    const now = () => clk.now() + (o.skew ?? 0)
    const h = createHandoff({ transport: tr, now: clk.now, setTimer: clk.setTimer, clearTimer: clk.clearTimer, os })
    const log: string[] = []
    h.register({}, fakeView('doc', { from: name }, log).view)
    const saved: Arrangement[] = []
    const sp = createHandoffSpatial({
      handoff: h, transport: tr, device: `dev-${name}`, size: () => o.size ?? SIZE, sizeMm: o.sizeMm, now, setTimer: clk.setTimer, clearTimer: clk.clearTimer,
      store: { load: () => null, save: (a) => { saved.push(a) } }, autoAccept: o.autoAccept, os,
    })
    const s: S = { tr, h, sp, ev: [], seen: [], saved, os, received: [], log }
    sp.on('pairing', (e) => s.ev.push(e))
    tr.on('handoff', (e) => s.seen.push({ type: e.type, body: e.body }))
    h.on('received', (e) => s.received.push(e))
    return s
  }
  return { clk, hub, settle, join }
}
/** A drag released at (x, y) of a 1000x600 view, after a pause so that it is not a throw. */
async function drop(s: S, x: number, y: number, from = { x: 500, y }) {
  assert.ok(s.sp.start(from))
  s.sp.move({ x, y })
  return s.sp.end({ x, y })
}
const phases = (s: S) => s.ev.map((e) => e.phase)
const types = (s: S, t: string) => s.seen.filter((m) => m.type === t)

test('the full flow: exit, entry, the same proposal on both, accepted from either side, saved and synced', async () => {
  for (const acceptOn of ['A', 'B'] as const) {
    const r = rig()
    const A = r.join('A'), B = r.join('B'), C = r.join('C')
    await r.settle()
    assert.equal(await drop(A, 995, 150), null)                          // nobody is placed: no transfer
    await r.settle()
    assert.equal(A.ev[0].phase, 'exit')
    assert.equal(types(B, 'exit').length, 1)
    assert.deepEqual(types(B, 'exit')[0].body.size, SIZE)
    assert.deepEqual(types(B, 'exit')[0].body.mm, { width: 265, height: 159 })
    r.clk.advance(800)
    assert.equal(B.sp.entered({ edge: 'left', pos: 0.75 }), true)
    await r.settle()
    const pa = A.ev.find((e) => e.phase === 'proposed') as PairingProposal | undefined, pb = B.ev.find((e) => e.phase === 'proposed') as PairingProposal | undefined
    assert.ok(pa && pb)
    assert.deepEqual(pa, pb)                                             // both show the same thing
    assert.deepEqual([pa.from.device, pa.to.device, pa.edge, pa.entryEdge, pa.moves], ['dev-A', 'dev-B', 'right', 'left', null])
    assert.deepEqual(pa.from, { device: 'dev-A', peer: 'peer-A', name: 'Screen A' })
    assert.deepEqual(pa.to, { device: 'dev-B', peer: 'peer-B', name: 'Screen B' })
    assert.ok(pa.rects['dev-A'].x === 0 && pa.rects['dev-B'].x === 265)
    assert.equal(C.ev.length, 0)                                         // a third screen is not told
    assert.equal(A.sp.pairing?.id, B.sp.pairing?.id)
    assert.deepEqual(A.sp.arrangement().screens, {})                     // a proposal changes nothing
    const [acc, other] = acceptOn === 'A' ? [A, B] : [B, A]
    assert.equal(acc.sp.acceptPairing('nope'), false)
    assert.equal(acc.sp.acceptPairing(pa.id), true)
    await r.settle()
    for (const s of [A, B, C]) assert.deepEqual(Object.keys(s.sp.arrangement().screens).sort(), ['dev-A', 'dev-B'])
    assert.deepEqual(B.sp.arrangement(), A.sp.arrangement())
    assert.ok(acc.saved.length >= 1 && other.saved.length >= 1)           // the plan is saved by both
    assert.equal(acc.ev.at(-1)?.phase, 'accepted'); assert.equal(other.ev.at(-1)?.phase, 'accepted')
    assert.equal(A.sp.pairing, null); assert.equal(B.sp.pairing, null)
    assert.equal(other.sp.acceptPairing(pa.id), false)                   // done
    // and it is a real neighbour now: a drag out of A through that edge is a transfer
    assert.equal(A.sp.neighbours()[0].peer, 'peer-B')
    assert.ok(A.sp.start({ x: 500, y: 150 })); A.sp.move({ x: 990, y: 150 })
    const pend = A.sp.end({ x: 990, y: 150 })
    await r.settle()
    assert.equal((await pend)?.ok, true)
    assert.equal(types(B, 'exit').length, 1)                             // that was not an exit
  }
})

test('decline, expiry, and a newer proposal replaces the old one', async () => {
  const r = rig()
  const A = r.join('A'), B = r.join('B')
  await r.settle()
  await drop(A, 995, 300); await r.settle(); B.sp.entered({ edge: 'left', pos: 0.5 }); await r.settle()
  const id = A.sp.pairing!.id
  assert.equal(B.sp.declinePairing(id), true)
  await r.settle()
  assert.equal(A.ev.at(-1)?.phase, 'declined'); assert.equal(B.ev.at(-1)?.phase, 'declined')
  assert.deepEqual(A.sp.arrangement().screens, {})
  assert.equal(A.sp.pairing, null)
  // expiry: both sides, after 15 s
  r.clk.advance(100)
  await drop(A, 995, 300); await r.settle(); B.sp.entered({ edge: 'left', pos: 0.5 }); await r.settle()
  assert.ok(A.sp.pairing && B.sp.pairing)
  r.clk.advance(14999); assert.ok(A.sp.pairing && B.sp.pairing)
  r.clk.advance(2)
  assert.equal(A.sp.pairing, null); assert.equal(B.sp.pairing, null)
  assert.equal(A.ev.at(-1)?.phase, 'expired'); assert.equal(B.ev.at(-1)?.phase, 'expired')
  assert.equal(A.sp.acceptPairing(id), false)
  assert.deepEqual(A.sp.arrangement().screens, {})
})

test('the pairing events come in the same order on a hub that delivers at once as on one that waits', async () => {
  const run = async (manual: boolean, acceptOn: 'A' | 'B', how: 'call' | 'listener' | 'auto') => {
    const r = rig(manual)
    const A = r.join('A', { autoAccept: how === 'auto' && acceptOn === 'A' })
    const B = r.join('B', { autoAccept: how === 'auto' && acceptOn === 'B' })
    await r.settle()
    const order: string[] = []
    for (const [name, s] of [['A', A], ['B', B]] as const) {
      s.sp.on('pairing', (e) => {
        order.push(`${name} ${e.phase}`)
        if (how === 'listener' && name === acceptOn && e.phase === 'proposed') s.sp.acceptPairing(e.id)
      })
    }
    await drop(A, 995, 300); await r.settle(); B.sp.entered({ edge: 'left', pos: 0.5 }); await r.settle()
    if (how === 'call') { const s = acceptOn === 'A' ? A : B; s.sp.acceptPairing(s.sp.pairing!.id); await r.settle() }
    assert.equal(A.sp.pairing, null); assert.equal(B.sp.pairing, null)
    assert.deepEqual(A.sp.arrangement(), B.sp.arrangement())
    return order
  }
  for (const acceptOn of ['A', 'B'] as const) {
    for (const how of ['call', 'listener', 'auto'] as const) {
      assert.deepEqual(await run(false, acceptOn, how), await run(true, acceptOn, how), `${how} on ${acceptOn}`)
    }
  }
})

test('autoAccept applies at once, on either side', async () => {
  for (const auto of ['A', 'B']) {
    const r = rig()
    const A = r.join('A', { autoAccept: auto === 'A' }), B = r.join('B', { autoAccept: auto === 'B' })
    await r.settle()
    await drop(A, 995, 300); await r.settle(); B.sp.entered({ edge: 'left', pos: 0.5 }); await r.settle()
    assert.deepEqual(Object.keys(B.sp.arrangement().screens).sort(), ['dev-A', 'dev-B'])
    assert.deepEqual(A.sp.arrangement(), B.sp.arrangement())
    assert.deepEqual(phases(A), ['exit', 'proposed', 'accepted']); assert.deepEqual(phases(B), ['proposed', 'accepted'])
  }
})

test('placed and mm: one placed, both placed (moves), sizes from sizeMm', async () => {
  const r = rig()
  const A = r.join('A'), B = r.join('B', { sizeMm: () => ({ width: 70, height: 150 }) })
  await r.settle()
  A.sp.place({ x: 500, y: 100, width: 265, height: 159 }, 'dev-A')
  await r.settle()
  await drop(A, 995, 300); await r.settle(); B.sp.entered({ edge: 'left', pos: 0.5 }); await r.settle()
  const p = A.sp.pairing!
  assert.deepEqual(p.rects['dev-B'], { x: 765, y: 100 + 80 - 75, width: 70, height: 150 })     // the entry size comes from B's sizeMm
  assert.equal(p.moves, null)
  A.sp.acceptPairing(p.id); await r.settle()
  // both placed, B elsewhere: it moves
  A.sp.place(R(2000, 2000, 70, 150), 'dev-B'); r.clk.advance(10); await r.settle()
  r.clk.advance(3000)
  await drop(A, 995, 300); await r.settle(); B.sp.entered({ edge: 'left', pos: 0.5 }); await r.settle()
  // A is placed and now B is a placed neighbour only if adjacent: here it is not, so this is an exit again
  assert.equal(A.sp.pairing?.moves, 'dev-B')
  assert.deepEqual(A.sp.pairing?.rects['dev-B'], { x: 765, y: 105, width: 70, height: 150 })
  assert.deepEqual(B.sp.pairing, A.sp.pairing)
})

test('a rotated entry says so in the proposal', async () => {
  const r = rig()
  const A = r.join('A'), B = r.join('B')
  await r.settle()
  await drop(A, 995, 300); await r.settle(); B.sp.entered({ edge: 'top', pos: 0.5 }); await r.settle()
  assert.equal(B.sp.pairing?.edge, 'right'); assert.equal(B.sp.pairing?.entryEdge, 'top')
  assert.equal(B.sp.pairing?.rects['dev-B'].x, 265)
})

test('a throw out of the screen is an exit too', async () => {
  const r = rig()
  const A = r.join('A'), B = r.join('B')
  await r.settle()
  assert.ok(A.sp.start({ x: 700, y: 300 }))
  r.clk.advance(10); A.sp.move({ x: 760, y: 300 })
  r.clk.advance(10); A.sp.move({ x: 820, y: 300 })
  assert.equal(await A.sp.end(), null)
  await r.settle()
  assert.equal(types(B, 'exit').length, 1); assert.equal(types(B, 'exit')[0].body.edge, 'right')
  // a drag that ends in the middle is nothing
  assert.ok(A.sp.start({ x: 500, y: 300 })); A.sp.move({ x: 510, y: 300 }); await A.sp.end({ x: 510, y: 300 }); await r.settle()
  assert.equal(types(B, 'exit').length, 1)
})

test('an exit through an edge that has a neighbour is a normal transfer: no exit; also when it is offline', async () => {
  const r = rig()
  const A = r.join('A'), B = r.join('B')
  await r.settle()
  A.sp.setArrangement({ v: 1, t: r.clk.now(), screens: { 'dev-A': R(0, 0), 'dev-B': R(300, 0), 'dev-X': R(0, 200) } })
  await r.settle()
  assert.ok(A.sp.start({ x: 500, y: 100 })); A.sp.move({ x: 995, y: 100 })
  const pend = A.sp.end({ x: 995, y: 100 })
  await r.settle()
  assert.equal((await pend)?.ok, true)
  // an offline neighbour: nothing is sent, nothing to pair
  assert.equal(await drop(A, 5, 300), null) // left: nobody -> exit
  await drop(A, 500, 595, { x: 500, y: 300 })                           // bottom: dev-X is placed (offline) below
  await r.settle()
  assert.deepEqual(types(B, 'exit').map((m) => m.body.edge), ['left'])
})

test('too late, no exit, a second entry, a stale entry: ignored', async () => {
  const r = rig()
  const A = r.join('A'), B = r.join('B'), C = r.join('C')
  await r.settle()
  assert.equal(B.sp.entered({ edge: 'left', pos: 0.5 }), false)          // no exit at all
  await drop(A, 995, 300); await r.settle()
  r.clk.advance(2600)
  assert.equal(B.sp.entered({ edge: 'left', pos: 0.5 }), false)          // too late
  assert.equal(types(A, 'entry').length, 0)
  r.clk.advance(100)
  await drop(A, 995, 300); await r.settle()
  r.clk.advance(500)
  assert.equal(B.sp.entered({ edge: 'left', pos: 0.4 }), true)
  assert.equal(C.sp.entered({ edge: 'left', pos: 0.6 }), true)            // C still thinks it is possible: the source decides
  assert.equal(B.sp.entered({ edge: 'left', pos: 0.4 }), false)           // the exit is claimed on B
  await r.settle()
  assert.equal(types(A, 'entry').length, 2)
  assert.equal(A.sp.pairing?.to.device, 'dev-B')                          // the first valid entry won
  assert.equal(C.ev.length, 0); assert.equal(C.sp.pairing, null)
  // a late entry for a finished exit is dropped too
  A.sp.declinePairing(A.sp.pairing!.id); await r.settle()
  assert.equal(A.sp.pairing, null)
})

test('clocks far apart still pair', async () => {
  const r = rig()
  const A = r.join('A', { skew: 3_600_000 }), B = r.join('B', { skew: -86_400_000 })
  await r.settle()
  await drop(A, 995, 300); await r.settle()
  r.clk.advance(1000)
  assert.equal(B.sp.entered({ edge: 'left', pos: 0.5 }), true)
  await r.settle()
  assert.ok(A.sp.pairing && B.sp.pairing)
})

test('never with a bridge peer', async () => {
  const r = rig()
  const A = r.join('A'), B = r.join('B')
  const E = r.join('E', { account: 'other' })
  r.hub.bridge('peer-A', 'peer-E')
  await r.settle()
  await drop(A, 995, 300); await r.settle()
  assert.equal(types(E, 'exit').length, 0)                               // nothing was sent to it
  assert.equal(E.sp.entered({ edge: 'left', pos: 0.5 }), false)
  // forged messages from the bridge are ignored
  const body = { id: 'x', edge: 'right', pos: 0.5, t: 1, size: SIZE }
  E.tr.send({ channel: 'handoff', type: 'exit', to: 'peer-B', body })
  E.tr.send({ channel: 'handoff', type: 'exit', to: 'peer-A', body })
  await r.settle()
  assert.equal(B.sp.entered({ edge: 'left', pos: 0.5 }), true)           // A's real exit, not E's
  await r.settle()
  assert.equal(types(E, 'entry').length, 0)
  E.tr.send({ channel: 'handoff', type: 'pair', to: 'peer-B', body: { id: 'y', from: { device: 'dev-E', peer: 'peer-E' }, to: { device: 'dev-B', peer: 'peer-B' }, edge: 'right', entryEdge: 'left', rects: { 'dev-E': R(0, 0), 'dev-B': R(300, 0) } } })
  await r.settle()
  assert.equal(B.sp.pairing?.id === 'y', false)
})

test('malformed and oversized messages are ignored', async () => {
  const r = rig()
  const A = r.join('A'), B = r.join('B')
  await r.settle()
  const send = (type: string, body: unknown) => A.tr.send({ channel: 'handoff', type, to: 'peer-B', body })
  const ok = { id: 'e1', edge: 'right', pos: 0.5, t: 1, size: SIZE, mm: { width: 265, height: 159 } }
  const bad: unknown[] = [
    null, 'x', [], {}, { ...ok, id: '' }, { ...ok, id: 'x'.repeat(129) }, { ...ok, id: 5 }, { ...ok, edge: 'up' }, { ...ok, pos: 'a' }, { ...ok, pos: NaN },
    { ...ok, size: null }, { ...ok, size: { width: 0, height: 5 } }, { ...ok, size: { width: 1e9, height: 5 } }, { ...ok, size: { width: '5', height: 5 } },
  ]
  for (const b of bad) send('exit', b)
  await r.settle()
  assert.equal(B.sp.entered({ edge: 'left', pos: 0.5 }), false)
  // an exit with a bad mm still pairs (the size is derived)
  send('exit', { ...ok, mm: { width: -1, height: 1e9 } }); await r.settle()
  assert.equal(B.sp.entered({ edge: 'left', pos: 0.5 }), true); await r.settle()
  assert.equal(A.sp.pairing, null)                                       // A never sent that exit: the entry is dropped
  // pairs and answers
  const pair = { id: 'p', from: { device: 'dev-A', peer: 'peer-A', name: 'A' }, to: { device: 'dev-B', peer: 'peer-B', name: 'B' }, edge: 'right', entryEdge: 'left', rects: { 'dev-A': R(0, 0), 'dev-B': R(300, 0) }, moves: null }
  const badPairs: unknown[] = [
    { ...pair, id: '' }, { ...pair, edge: 'x' }, { ...pair, entryEdge: 1 }, { ...pair, rects: {} }, { ...pair, rects: { 'dev-A': R(0, 0) } },
    { ...pair, rects: { 'dev-A': R(0, 0), 'dev-B': R(0, 0, -1, 5), } }, { ...pair, rects: { 'dev-A': R(0, 0), 'dev-B': R(0, 0), 'dev-Z': R(0, 0) } },
    { ...pair, to: { ...pair.to, device: 'dev-other' } }, { ...pair, to: { ...pair.to, peer: 'peer-C' } }, { ...pair, from: { ...pair.from, peer: 'peer-C' } },
    { ...pair, from: { ...pair.from, device: 'dev-Z' }, rects: { 'dev-Z': R(0, 0), 'dev-B': R(300, 0) } }, { ...pair, moves: 'dev-Q' }, { ...pair, moves: 5 }, null, 'x',
  ]
  const pb = B.sp.pairing
  for (const b of badPairs) send('pair', b)
  await r.settle()
  assert.equal(B.sp.pairing?.id === 'p', false); assert.equal(B.sp.pairing, pb)
  send('pair', pair); await r.settle()
  assert.equal(B.sp.pairing?.id, 'p')
  send('pair-answer', { id: 'other', answer: 'accepted' }); send('pair-answer', { id: 'p', answer: 'maybe' }); send('pair-answer', null); await r.settle()
  assert.equal(B.sp.pairing?.id, 'p')
  send('entry', { id: 'nope', edge: 'left', pos: 0.5, size: SIZE }); await r.settle()          // an entry for no exit
  send('pair-answer', { id: 'p', answer: 'declined' }); await r.settle()
  assert.equal(B.sp.pairing, null)
  assert.deepEqual(B.sp.arrangement().screens, {})
})

test('the exits kept are bounded: one per peer, the latest', async () => {
  const r = rig()
  const A = r.join('A'), B = r.join('B')
  await r.settle()
  for (let i = 0; i < 50; i++) A.tr.send({ channel: 'handoff', type: 'exit', to: 'peer-B', body: { id: `e${i}`, edge: 'right', pos: 0.5, t: i, size: SIZE } })
  await r.settle()
  B.sp.entered({ edge: 'left', pos: 0.5 }); await r.settle()
  assert.deepEqual(types(A, 'entry').map((m) => m.body.id), ['e49'])
})

test('the desktop key travels in the device message and shows in screens()', async () => {
  const r = rig()
  const A = r.join('A'), B = r.join('B')
  await r.settle()
  assert.equal(A.sp.desktop, null)
  assert.deepEqual(A.sp.screens().map((s) => s.desktop), [null, null])
  assert.deepEqual(types(B, 'device')[0].body, { device: 'dev-A' })     // old peers see the same message as before
})

// ---- the commands ----
test('handoff.throw: to the neighbour across the edge, with via; false without one; copy', async () => {
  const r = rig()
  const A = r.join('A'), B = r.join('B')
  await r.settle()
  A.sp.setArrangement({ v: 1, t: r.clk.now(), screens: { 'dev-A': R(0, 0), 'dev-B': R(300, 100), 'dev-X': R(0, 200) } })
  await r.settle()
  const aims: unknown[] = [], drops: any[] = []
  A.sp.on('aim', (a) => aims.push(a)); A.sp.on('drop', (d) => drops.push(d))
  assert.equal(A.os.run('handoff.throw', { edge: 'left' }), false)       // nobody there
  assert.equal(A.os.run('handoff.throw', { edge: 'bottom' }), false)     // placed but offline
  assert.equal(A.os.run('handoff.throw'), false)                         // no edge
  assert.equal(A.os.run('handoff.throw', { edge: 'right', pos: 0.1 }), false)   // no neighbour at that height (B starts at y=100 of 200)
  assert.equal(aims.length, 0)
  assert.equal(A.os.run('handoff.throw', { edge: 'right', pos: 0.75 }), true)
  assert.equal((aims[0] as any).edge, 'right'); assert.equal((aims[0] as any).target.device, 'dev-B')
  await r.settle()
  assert.equal(drops.length, 1); assert.equal(drops[0].result.ok, true); assert.equal(aims.at(-1), null)
  assert.deepEqual(B.received[0].via, { edge: 'left', pos: 0.25 })
  assert.equal(B.received[0].mode, 'move')
  assert.equal(A.log.includes('close'), true)
  // copy keeps the view; the alias per edge; direction (what a hand flick reports) stands for the edge
  A.log.length = 0
  assert.equal(A.os.run('handoff.throwCopy', { edge: 'right', pos: 0.75 }), true)
  await r.settle()
  assert.equal(B.received.at(-1).mode, 'copy'); assert.equal(A.log.includes('close'), false)
  assert.equal(A.os.run('handoff.throw', { direction: 'right', pos: 0.75, mode: 'copy' }), true)
  await r.settle()
  assert.equal(B.received.at(-1).mode, 'copy')
  assert.equal(A.os.run('handoff.throwRight', { pos: 0.75 }), true); await r.settle()
  assert.equal(B.received.at(-1).mode, 'move')
  assert.equal(A.os.run('handoff.throwCopyRight', { pos: 0.75 }), true); await r.settle()
  assert.equal(B.received.at(-1).mode, 'copy')
  assert.equal(A.os.run('handoff.throwLeft'), false)
})

test('throwTo is false, and nothing is announced, when the send is refused at once', async () => {
  const r = rig()
  const A = r.join('A'), B = r.join('B')
  await r.settle()
  r.clk.advance(10)
  A.sp.place({ x: 0, y: 0, width: 300, height: 200 }, 'dev-A'); A.sp.place({ x: 300, y: 0, width: 300, height: 200 }, 'dev-B')
  await r.settle()
  const aims: unknown[] = [], drops: unknown[] = []
  A.sp.on('aim', (a) => aims.push(a)); A.sp.on('drop', (d) => drops.push(d))
  const board = {}
  A.h.register(board, { ...fakeView('board', 1).view, implicit: false })
  await r.settle()
  assert.equal(A.sp.throwTo('right', { view: board }), false)          // B takes no board
  assert.equal(A.os.run('handoff.throwRight', { view: board }), false)
  await r.settle()
  assert.deepEqual([aims, drops], [[], []])
  assert.equal(A.sp.throwTo('right'), true)
  assert.equal(aims.length, 1)
  assert.equal(A.sp.throwTo('right'), false)                           // this view is already on its way
  await r.settle()
  assert.equal(drops.length, 1)
  assert.equal(B.received.length, 1)
})

test('handoff.throw is false with no view, during a drag, or from a binding with another trigger', async () => {
  const r = rig()
  const A = r.join('A'), B = r.join('B')
  await r.settle()
  A.sp.setArrangement({ v: 1, t: r.clk.now(), screens: { 'dev-A': R(0, 0), 'dev-B': R(300, 0) } })
  await r.settle()
  assert.ok(A.sp.start({ x: 10, y: 10 }))
  assert.equal(A.os.run('handoff.throw', { edge: 'right' }), false)
  A.sp.cancel()
  assert.equal(A.sp.throwTo('right', { view: {} }), false)               // an unregistered view key
  assert.equal(A.sp.throwTo('sideways' as Edge), false)
  assert.equal(A.sp.throwTo('right'), true)
  await r.settle()
  assert.equal(B.received.length, 1)
})
