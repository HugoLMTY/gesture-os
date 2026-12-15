import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHandoff, createHandoffSpatial, createMemoryHub, type Arrangement, type Handoff, type HandoffSpatial, type HandoffView, type Incoming, type Transport } from '../src/handoff/index.ts'
import { fakeView } from './handoff-fixtures.ts'

function clock() {
  let t = 1000
  let n = 0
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
    get timers() { return timers.size },
  }
}

const tick = () => new Promise<void>((r) => setImmediate(r))
const R = (x: number, y: number, width = 300, height = 200) => ({ x, y, width, height })
// A is in the middle of a plus; B right, D left, F top, C bottom.
const PLUS = { A: R(300, 200), B: R(600, 200), D: R(0, 200), F: R(300, 0), C: R(300, 400) }
const SIZE = { width: 1000, height: 600 }

interface Rig {
  clk: ReturnType<typeof clock>
  hub: ReturnType<typeof createMemoryHub>
  settle(): Promise<void>
  join(name: string, o?: { account?: string; view?: Partial<HandoffView>; store?: Parameters<typeof createHandoffSpatial>[0]['store']; previewHz?: number; edgeZone?: number; flingSpeed?: number; view2?: boolean; neighbours?: Parameters<typeof createHandoffSpatial>[0]['neighbours']; passMs?: number }): S
}
interface S { name: string; tr: Transport; h: Handoff; sp: HandoffSpatial; key: object; log: string[]; seen: { type: string; body: any; from: string }[]; incoming: (Incoming | null)[]; received: any[] }

function rig(): Rig {
  const clk = clock()
  const hub = createMemoryHub({ manual: true, now: clk.now })
  const settle = async () => { for (let i = 0; i < 40; i++) { await tick(); if (hub.flush() === 0 && i > 2) { await tick(); if (hub.pending === 0) return } } }
  const join: Rig['join'] = (name, o = {}) => {
    const tr = hub.join({ id: `peer-${name}`, name: `Screen ${name}`, account: o.account })
    const h = createHandoff({ transport: tr, now: clk.now, setTimer: clk.setTimer, clearTimer: clk.clearTimer })
    const key = {}
    const log: string[] = []
    h.register(key, fakeView('doc', { from: name }, log, o.view).view)
    const sp = createHandoffSpatial({
      handoff: h, transport: tr, device: `dev-${name}`, size: () => SIZE, store: o.store,
      now: clk.now, setTimer: clk.setTimer, clearTimer: clk.clearTimer, previewHz: o.previewHz ?? 10, edgeZone: o.edgeZone, flingSpeed: o.flingSpeed, neighbours: o.neighbours, passMs: o.passMs,
    })
    const s: S = { name, tr, h, sp, key, log, seen: [], incoming: [], received: [] }
    tr.on('handoff', (e) => s.seen.push({ type: e.type, body: e.body, from: e.from }))
    sp.on('incoming', (i) => s.incoming.push(i))
    h.on('received', (e) => s.received.push(e))
    return s
  }
  return { clk, hub, settle, join }
}
const plus = (s: S, clk: ReturnType<typeof clock>) => s.sp.setArrangement({ v: 1, t: clk.now(), screens: Object.fromEntries(Object.entries(PLUS).map(([k, v]) => [`dev-${k}`, v])) })
const previews = (s: S) => s.seen.filter((m) => m.type === 'preview')
const lastIncoming = (s: S) => s.incoming[s.incoming.length - 1]

async function plusRig(extra: Parameters<Rig['join']>[1] = {}) {
  const r = rig()
  const A = r.join('A', extra), B = r.join('B'), C = r.join('C'), D = r.join('D'), F = r.join('F')
  await r.settle()
  plus(A, r.clk)
  await r.settle()
  return { ...r, A, B, C, D, F }
}

test('the device map follows the peers', async () => {
  const r = rig()
  const A = r.join('A'), B = r.join('B')
  await r.settle()
  const sc = A.sp.screens()
  assert.deepEqual(sc.map((s) => [s.device, s.peer, s.self, s.placed]), [['dev-A', null, true, null], ['dev-B', 'peer-B', false, null]])
  assert.equal(sc[1].name, 'Screen B')
  assert.equal(B.sp.screens()[1].peer, 'peer-A')
  const seen: number[] = []
  A.sp.on('screens', (l) => seen.push(l.length))
  const C = r.join('C')
  await r.settle()
  assert.equal(A.sp.screens().length, 3)
  C.tr.close()
  await r.settle()
  assert.deepEqual(A.sp.screens().map((s) => s.device), ['dev-A', 'dev-B'])
  assert.ok(seen.includes(3) && seen.at(-1) === 2)
})

test('the plan converges both ways and reaches a late joiner; last change wins', async () => {
  const r = rig()
  const A = r.join('A'), B = r.join('B')
  await r.settle()
  const got: Arrangement[] = []
  B.sp.on('arrangement', (a) => got.push(a))
  r.clk.advance(10)
  A.sp.place(R(0, 0), 'dev-A'); A.sp.place(R(300, 0), 'dev-B')
  await r.settle()
  assert.deepEqual(B.sp.arrangement(), A.sp.arrangement())
  assert.equal(got.length, 2)
  r.clk.advance(10)
  B.sp.place(R(300, 200), 'dev-C')
  await r.settle()
  assert.deepEqual(A.sp.arrangement(), B.sp.arrangement())
  assert.ok('dev-C' in A.sp.arrangement().screens)
  const C = r.join('C')                                      // late joiner
  await r.settle()
  assert.deepEqual(C.sp.arrangement(), A.sp.arrangement())
  // an older plan never wins, a tie converges on the larger text
  A.sp.setArrangement({ v: 1, t: 5, screens: {} })           // t is moved forward: a local change wins locally
  assert.ok(A.sp.arrangement().t > 5)
  await r.settle()
  assert.deepEqual(B.sp.arrangement(), A.sp.arrangement())
  A.sp.unplace('dev-C'); await r.settle()
  assert.ok(!('dev-C' in B.sp.arrangement().screens))
})

test('a tie on the time converges', async () => {
  const r = rig()
  const A = r.join('A'), B = r.join('B')
  await r.settle()
  const t = r.clk.now()
  // both change at the same millisecond, each before hearing the other
  A.sp.setArrangement({ v: 1, t, screens: { 'dev-A': R(0, 0) } })
  B.sp.setArrangement({ v: 1, t, screens: { 'dev-B': R(5, 5) } })
  await r.settle()
  assert.deepEqual(A.sp.arrangement(), B.sp.arrangement())
})

test('the plan never goes through, nor comes from, a bridge peer', async () => {
  const r = rig()
  const A = r.join('A'), B = r.join('B')
  const E = r.join('E', { account: 'other' })
  r.hub.bridge('peer-A', 'peer-E')
  await r.settle()
  assert.equal(A.tr.peers().find((p) => p.id === 'peer-E')?.kind, 'bridge')
  r.clk.advance(5)
  A.sp.place(R(0, 0), 'dev-A')
  E.sp.place(R(7, 7), 'dev-E')
  await r.settle()
  assert.ok(!E.seen.some((m) => m.type === 'arrange' || m.type === 'device'))   // nothing was sent to it
  assert.ok(!('dev-E' in A.sp.arrangement().screens))
  assert.ok(!A.sp.screens().some((s) => s.device === 'dev-E'))
  assert.deepEqual(Object.keys(B.sp.arrangement().screens), ['dev-A'])
  // a forged message from the bridge peer is ignored
  E.tr.send({ channel: 'handoff', type: 'arrange', to: 'peer-A', body: { arrangement: { v: 1, t: 9e12, screens: { evil: R(0, 0) } } } })
  E.tr.send({ channel: 'handoff', type: 'device', to: 'peer-A', body: { device: 'dev-X' } })
  await r.settle()
  assert.ok(!('evil' in A.sp.arrangement().screens))
  assert.ok(!A.sp.screens().some((s) => s.device === 'dev-X'))
})

test('the store is loaded at start (async allowed) and saved on every accepted change', async () => {
  const r = rig()
  const saved: Arrangement[] = []
  const stored: Arrangement = { v: 1, t: 500, screens: { 'dev-A': R(0, 0), 'dev-B': R(300, 0) } }
  const A = r.join('A', { store: { load: async () => stored, save: (a) => { saved.push(a) } } })
  const B = r.join('B')
  await r.settle()
  assert.deepEqual(A.sp.arrangement(), stored)
  assert.deepEqual(B.sp.arrangement(), stored)                 // and told to the others
  assert.equal(saved.length, 0)                                // what was loaded is not saved again
  A.sp.place(R(0, 300), 'dev-C')
  assert.equal(saved.length, 1)
  B.sp.unplace('dev-C')
  await r.settle()
  assert.equal(saved.length, 2)                                // an accepted remote change is saved too
  assert.ok(!('dev-C' in saved[1].screens))
  // a sync store, a store that throws, garbage from the store
  const S1 = r.join('S1', { store: { load: () => stored, save: () => { throw new Error('quota') } } })
  assert.deepEqual(S1.sp.arrangement(), stored)
  const realError = console.error; console.error = () => {}
  try {
    S1.sp.place(R(1, 1), 'dev-Z')
    const S2 = r.join('S2', { store: { load: () => { throw new Error('x') }, save: () => {} } })
    const S3 = r.join('S3', { store: { load: () => ({ v: 9 }) as never, save: () => {} } })
    assert.equal(S2.sp.arrangement().t, 0); assert.equal(S3.sp.arrangement().t, 0)
  } finally { console.error = realError }
})

test('neighbours() of the plus: peer ids, names, offline ones have no peer', async () => {
  const { A } = await plusRig()
  const n = A.sp.neighbours()
  assert.deepEqual(n.map((x) => [x.edge, x.device, x.peer, x.name]), [
    ['left', 'dev-D', 'peer-D', 'Screen D'], ['right', 'dev-B', 'peer-B', 'Screen B'], ['top', 'dev-F', 'peer-F', 'Screen F'], ['bottom', 'dev-C', 'peer-C', 'Screen C'],
  ])
  assert.equal(n[0].map(0.3), 0.3)
  const sc = A.sp.screens()
  assert.equal(sc.find((s) => s.device === 'dev-B')?.placed?.x, 600)
})

test('aim and progress along each edge', async () => {
  const { A } = await plusRig()
  const aimAt = (x: number, y: number) => { assert.ok(A.sp.start({ x, y })); const a = A.sp.aim!; A.sp.cancel(); return a }
  const right = aimAt(940, 300)
  assert.equal(right.edge, 'right'); assert.equal(right.target?.peer, 'peer-B'); assert.equal(right.target?.device, 'dev-B'); assert.equal(right.target?.name, 'Screen B')
  assert.equal(right.pos, 0.5); assert.ok(Math.abs(right.progress - (1 - 60 / 72)) < 1e-9)
  assert.equal(aimAt(1000, 300).progress, 1)
  assert.equal(aimAt(1100, 300).progress, 1)                   // beyond the edge
  const left = aimAt(30, 150)
  assert.equal(left.edge, 'left'); assert.equal(left.target?.peer, 'peer-D'); assert.equal(left.pos, 0.25); assert.ok(Math.abs(left.progress - (1 - 30 / 72)) < 1e-9)
  const top = aimAt(250, 10)
  assert.equal(top.edge, 'top'); assert.equal(top.target?.peer, 'peer-F'); assert.equal(top.pos, 0.25)
  const bottom = aimAt(750, 590)
  assert.equal(bottom.edge, 'bottom'); assert.equal(bottom.target?.peer, 'peer-C'); assert.equal(bottom.pos, 0.75)
  const mid = aimAt(500, 300)
  assert.equal(mid.edge, null); assert.equal(mid.progress, 0); assert.equal(mid.target, null)
  assert.equal(aimAt(927, 300).edge, null)                      // 73 px from the edge: outside the zone
  assert.equal(aimAt(928, 300).edge, 'right')
  assert.equal(A.sp.aim, null)
})

test('a corner aims at the nearest edge that has a neighbour there', async () => {
  const r = rig()
  const A = r.join('A'), B = r.join('B')
  await r.settle()
  A.sp.setArrangement({ v: 1, t: r.clk.now(), screens: { 'dev-A': R(0, 0), 'dev-B': R(300, 0) } })   // only a right neighbour
  A.sp.start({ x: 990, y: 595 })                                // closer to the bottom edge, which has nobody
  assert.equal(A.sp.aim?.edge, 'right')
  A.sp.cancel()
  // a neighbour that covers only part of the edge
  A.sp.setArrangement({ v: 1, t: r.clk.now() + 1, screens: { 'dev-A': R(0, 0), 'dev-B': R(300, 100, 300, 200) } })
  A.sp.start({ x: 990, y: 100 }); assert.equal(A.sp.aim?.edge, null); A.sp.move({ x: 990, y: 450 })
  assert.equal(A.sp.aim?.edge, 'right'); assert.equal(A.sp.aim?.pos, 0.75)
  A.sp.cancel(); void B
})

test('neighbours { reach: direction }: a screen that does not touch is aimed at and receives the view', async () => {
  const r = rig()
  const A = r.join('A', { neighbours: { reach: 'direction' } }), B = r.join('B'), T = r.join('T')
  await r.settle()
  // B stands 400 mm to the right and lower, T is another window of mine that overlaps me (touch would find neither)
  const screens = { 'dev-A': R(0, 0), 'dev-B': R(700, 100), 'dev-T': R(-150, 40) }
  A.sp.setArrangement({ v: 1, t: r.clk.now(), screens })
  await r.settle()
  assert.deepEqual(A.sp.neighbours().map((n) => [n.edge, n.device, n.peer, n.from, n.to]), [['left', 'dev-T', 'peer-T', 0, 1], ['right', 'dev-B', 'peer-B', 0, 1]])
  assert.deepEqual(B.sp.neighbours(), [])                        // B kept the default: nothing touches it
  A.sp.start({ x: 500, y: 300 }); A.sp.move({ x: 990, y: 60 })    // the top of my right edge, which B does not face
  assert.equal(A.sp.aim?.edge, 'right'); assert.equal(A.sp.aim?.target?.peer, 'peer-B')
  await r.settle()
  assert.equal(lastIncoming(B)?.edge, 'left'); assert.equal(lastIncoming(B)?.pos, 0)
  const done = A.sp.end()
  await r.settle()
  assert.equal((await done)?.ok, true)
  assert.equal(B.received.length, 1)
  assert.deepEqual(B.received[0].via, { edge: 'left', pos: 0 })
  assert.equal(T.received.length, 0)
  // a throw by command follows the same neighbours
  assert.equal(A.sp.throwTo('left'), true)
  await r.settle()
  assert.equal(T.received.length, 1)
  assert.equal(A.sp.throwTo('top'), false)
})

test('neighbours { reach: direction }: an offline screen does not hide the one behind it', async () => {
  const r = rig()
  const A = r.join('A', { neighbours: { reach: 'direction' } }), B = r.join('B'), C = r.join('C')
  await r.settle()
  A.sp.setArrangement({ v: 1, t: r.clk.now(), screens: { 'dev-A': R(0, 0), 'dev-B': R(350, 0), 'dev-C': R(700, 0), 'dev-G': R(-350, 0) } })   // G never connected
  await r.settle()
  // in a row, the middle screen takes the edge: the far one is behind it
  assert.deepEqual(A.sp.neighbours().map((n) => [n.edge, n.device, n.peer]), [['right', 'dev-B', 'peer-B']])
  assert.equal(A.sp.screens().find((s) => s.device === 'dev-G')?.placed?.x, -350)            // still on the plan
  B.tr.close(); await r.settle()
  assert.deepEqual(A.sp.neighbours().map((n) => [n.edge, n.device, n.peer]), [['right', 'dev-C', 'peer-C']])
  A.sp.start({ x: 500, y: 300 }); A.sp.move({ x: 990, y: 300 })
  assert.equal(A.sp.aim?.target?.peer, 'peer-C')
  const done = A.sp.end()
  await r.settle()
  assert.equal((await done)?.ok, true)
  assert.equal(C.received.length, 1)
})

test('passMs: staying at the edge moves on to the screen behind, then back to the nearest', async () => {
  const r = rig()
  const A = r.join('A', { neighbours: { reach: 'direction' } }), B = r.join('B'), C = r.join('C')
  await r.settle()
  A.sp.setArrangement({ v: 1, t: r.clk.now(), screens: { 'dev-A': R(0, 0), 'dev-B': R(300, 0), 'dev-C': R(600, 100) } })
  await r.settle()
  const aims: (string | undefined)[] = []
  A.sp.on('aim', (a) => { aims.push(a?.target?.peer) })
  A.sp.start({ x: 500, y: 300 })
  A.sp.move({ x: 950, y: 450 })                                   // in the zone, not half way: nothing counts yet
  assert.deepEqual([A.sp.aim?.target?.peer, A.sp.aim?.passed, A.sp.aim?.behind], ['peer-B', 0, 1])
  r.clk.advance(5000); await r.settle()
  assert.equal(A.sp.aim?.passed, 0)
  A.sp.move({ x: 990, y: 450 })                                   // half way and more: 800 ms there pass over B
  r.clk.advance(799); await r.settle()
  assert.equal(A.sp.aim?.target?.peer, 'peer-B'); assert.equal(lastIncoming(B)?.edge, 'left')
  const before = aims.length
  r.clk.advance(1); await r.settle()
  assert.deepEqual([A.sp.aim?.target?.peer, A.sp.aim?.passed, A.sp.aim?.behind], ['peer-C', 1, 1])
  assert.equal(aims.length, before + 1); assert.equal(aims[aims.length - 1], 'peer-C')   // told without a move
  assert.equal(lastIncoming(B), null)                              // B sees the card leave, C sees it come at the facing height
  assert.equal(lastIncoming(C)?.edge, 'left'); assert.equal(lastIncoming(C)?.pos, 0.25)
  A.sp.move({ x: 992, y: 450 })                                   // moving along the same span keeps it
  assert.equal(A.sp.aim?.target?.peer, 'peer-C')
  r.clk.advance(800); await r.settle()
  assert.deepEqual([A.sp.aim?.target?.peer, A.sp.aim?.passed], ['peer-B', 0])            // after the last one, the nearest again
  r.clk.advance(800); await r.settle()
  assert.equal(A.sp.aim?.target?.peer, 'peer-C')
  const done = A.sp.end()
  await r.settle()
  assert.equal((await done)?.ok, true)
  assert.equal(B.received.length, 0); assert.equal(C.received.length, 1)
  assert.deepEqual(C.received[0].via, { edge: 'left', pos: 0.25 })
  const idle = r.clk.timers
  r.clk.advance(5000); await r.settle()
  assert.equal(r.clk.timers <= idle, true)                         // nothing left running
})

test('passMs: aiming elsewhere starts again from the nearest; a cancel, 0 and touch never pass', async () => {
  const screens = { 'dev-A': R(0, 0), 'dev-B': R(300, 0), 'dev-C': R(600, 0), 'dev-D': R(0, 200) }
  const r = rig()
  const A = r.join('A', { neighbours: { reach: 'direction' } }), B = r.join('B'), C = r.join('C'), D = r.join('D')
  await r.settle()
  A.sp.setArrangement({ v: 1, t: r.clk.now(), screens })
  await r.settle()
  A.sp.start({ x: 500, y: 300 }); A.sp.move({ x: 990, y: 300 })
  r.clk.advance(800)
  assert.equal(A.sp.aim?.target?.peer, 'peer-C')
  A.sp.move({ x: 500, y: 595 })                                   // the bottom edge: D, nothing behind it
  assert.deepEqual([A.sp.aim?.target?.peer, A.sp.aim?.passed, A.sp.aim?.behind], ['peer-D', 0, 0])
  r.clk.advance(3000)
  assert.equal(A.sp.aim?.target?.peer, 'peer-D')
  A.sp.move({ x: 990, y: 300 })                                   // back to the right edge: from B again
  assert.deepEqual([A.sp.aim?.target?.peer, A.sp.aim?.passed], ['peer-B', 0])
  r.clk.advance(400); A.sp.move({ x: 940, y: 300 })               // backing off under half way stops the count...
  r.clk.advance(3000)
  assert.equal(A.sp.aim?.target?.peer, 'peer-B')
  A.sp.move({ x: 990, y: 300 }); r.clk.advance(799)               // ...which starts again in full
  assert.equal(A.sp.aim?.target?.peer, 'peer-B')
  r.clk.advance(1)
  assert.equal(A.sp.aim?.target?.peer, 'peer-C')
  // the screen aimed at goes away: the next one that is still there
  C.tr.close(); await r.settle()
  assert.deepEqual([A.sp.aim?.target?.peer, A.sp.aim?.behind], ['peer-B', 0])
  const timers = r.clk.timers
  A.sp.cancel()
  assert.equal(r.clk.timers <= timers, true)
  r.clk.advance(3000); await r.settle()
  assert.equal(A.sp.aim, null)
  void B; void D

  // passMs: 0 turns it off; `touch` has nothing behind
  for (const o of [{ neighbours: { reach: 'direction' as const }, passMs: 0 }, {}]) {
    const q = rig()
    const E = q.join('E', o); q.join('B'); q.join('C')
    await q.settle()
    E.sp.setArrangement({ v: 1, t: q.clk.now(), screens: { 'dev-E': R(0, 0), 'dev-B': R(300, 0), 'dev-C': R(600, 0) } })
    await q.settle()
    E.sp.start({ x: 500, y: 300 }); E.sp.move({ x: 990, y: 300 })
    q.clk.advance(5000)
    assert.deepEqual([E.sp.aim?.target?.peer, E.sp.aim?.passed], ['peer-B', 0])
    E.sp.cancel()
  }
})

test('an offline neighbour is not a target', async () => {
  const r = rig()
  const A = r.join('A'), B = r.join('B')
  await r.settle()
  A.sp.setArrangement({ v: 1, t: r.clk.now(), screens: { 'dev-A': R(300, 200), 'dev-B': R(600, 200), 'dev-G': R(0, 200) } })   // G is placed but never connected
  assert.equal(A.sp.neighbours().find((n) => n.device === 'dev-G')?.peer, null)
  assert.equal(A.sp.screens().find((s) => s.device === 'dev-G')?.peer, null)
  assert.equal(A.sp.screens().find((s) => s.device === 'dev-G')?.placed?.x, 0)
  A.sp.start({ x: 20, y: 300 }); assert.equal(A.sp.aim?.edge, null); assert.equal(A.sp.aim?.progress, 0)
  A.sp.move({ x: 980, y: 300 }); assert.equal(A.sp.aim?.target?.peer, 'peer-B')
  // B goes away mid-drag: it stops being a target
  B.tr.close(); await r.settle()
  assert.equal(A.sp.aim?.edge, null)
  assert.equal(await A.sp.end({ x: 990, y: 300 }), null)
})

test('the preview is throttled, latest wins, and ends with the reason', async () => {
  const { A, B, D, clk, settle } = await plusRig()             // previewHz 10: one every 100 ms
  assert.ok(A.sp.start({ x: 940, y: 300 }))
  A.sp.move({ x: 950, y: 300 }); A.sp.move({ x: 960, y: 300 }); A.sp.move({ x: 970, y: 300 })
  await settle()
  assert.equal(previews(B).length, 1)                        // the first goes at once
  const first = previews(B)[0].body
  assert.deepEqual([first.edge, first.pos, first.mode, first.kind], ['left', 0.5, 'move', 'doc'])
  assert.ok(Math.abs(first.progress - (1 - 60 / 72)) < 1e-9 && typeof first.id === 'string')
  clk.advance(99); await settle()
  assert.equal(previews(B).length, 1)
  clk.advance(1); await settle()
  assert.equal(previews(B).length, 2)
  assert.ok(Math.abs(previews(B)[1].body.progress - (1 - 30 / 72)) < 1e-9)   // the latest position
  assert.equal(previews(B)[1].body.id, first.id)
  clk.advance(500); await settle()
  assert.equal(previews(B).length, 2)                        // nothing moved: nothing sent
  // aim leaves the target
  A.sp.move({ x: 500, y: 300 }); await settle()
  assert.deepEqual(B.seen.filter((m) => m.type === 'preview-end').map((m) => m.body), [{ id: first.id, reason: 'left' }])
  assert.equal(lastIncoming(B), null)
  // ... and goes to another target: the old one is ended, the new one gets a preview at once
  A.sp.move({ x: 20, y: 300 }); await settle()
  assert.equal(previews(D).length, 1)
  A.sp.move({ x: 990, y: 300 }); await settle()
  assert.equal(B.seen.filter((m) => m.type === 'preview-end').length, 1)
  assert.equal(previews(B).length, 3)
  // cancel
  A.sp.cancel(); await settle()
  assert.deepEqual(B.seen.filter((m) => m.type === 'preview-end').at(-1)!.body.reason, 'cancel')
  assert.equal(lastIncoming(B), null)
  assert.equal(A.sp.aim, null)
})

test('incoming on the target: the opposite edge, the mapped position, expiry after 2 s, preview-end', async () => {
  const r = rig()
  const A = r.join('A'), B = r.join('B')
  await r.settle()
  A.sp.setArrangement({ v: 1, t: r.clk.now(), screens: { 'dev-A': R(0, 0), 'dev-B': R(300, 100, 300, 200) } })   // B starts 100 mm lower
  await r.settle()
  A.sp.start({ x: 940, y: 450 })                             // pos 0.75 -> B's 0.25
  await r.settle()
  const inc = lastIncoming(B)!
  assert.equal(inc.edge, 'left'); assert.equal(inc.pos, 0.25); assert.equal(inc.mode, 'move'); assert.equal(inc.kind, 'doc')
  assert.deepEqual(inc.from, { peer: 'peer-A', name: 'Screen A' })
  assert.ok(Math.abs(inc.progress - (1 - 60 / 72)) < 1e-9)
  assert.equal(inc.image, null)
  A.sp.move({ x: 990, y: 450 }, { mode: 'copy' }); r.clk.advance(100); await r.settle()
  assert.equal(lastIncoming(B)!.mode, 'copy'); assert.ok(lastIncoming(B)!.progress > 0.8)
  // 2 s without a preview: it goes away
  const n = B.incoming.length
  r.clk.advance(1999); assert.equal(B.incoming.length, n)
  r.clk.advance(1); assert.equal(lastIncoming(B), null)
  // a preview keeps it alive
  A.sp.move({ x: 980, y: 450 }); r.clk.advance(100); await r.settle()
  assert.ok(lastIncoming(B))
  r.clk.advance(1500); A.sp.move({ x: 985, y: 450 }); r.clk.advance(100); await r.settle()
  r.clk.advance(1500); assert.ok(lastIncoming(B))
  // the sender disappears
  A.tr.close(); await r.settle()
  assert.equal(lastIncoming(B), null)
})

test('previews: validated, bounded, and accepted from a bridge peer too', async () => {
  const r = rig()
  const A = r.join('A'), E = r.join('E', { account: 'other' })
  r.hub.bridge('peer-A', 'peer-E')
  await r.settle()
  const send = (body: unknown) => { E.tr.send({ channel: 'handoff', type: 'preview', to: 'peer-A', body }); return r.settle() }
  const good = { id: 'x1', edge: 'left', pos: 7, progress: -3, mode: 'copy', kind: 'doc', image: 'data:image/png;base64,AAAA' }
  await send(good)
  assert.deepEqual(A.incoming.at(-1), { id: 'x1', from: { peer: 'peer-E', name: 'Screen E' }, edge: 'left', pos: 1, progress: 0, mode: 'copy', kind: 'doc', image: 'data:image/png;base64,AAAA' })
  const n = A.incoming.length
  for (const bad of [null, 'x', { ...good, edge: 'up' }, { ...good, id: '' }, { ...good, pos: 'a' }, { ...good, progress: NaN }, { ...good, mode: 'x' }, { ...good, kind: 5 }, { ...good, id: 'y'.repeat(200) }]) await send(bad)
  assert.equal(A.incoming.length, n)
  await send({ ...good, id: 'x2', image: 'javascript:alert(1)' }); assert.equal(A.incoming.at(-1)!.image, null)
  await send({ ...good, id: 'x3', image: 'https://tracker.example/x.png' }); assert.equal(A.incoming.at(-1)!.image, null)
  await send({ ...good, id: 'x4', image: 'data:image/png;base64,' + 'A'.repeat(70000) }); assert.equal(A.incoming.at(-1)!.image, null)
  await send({ ...good, id: 'x4', image: undefined }); assert.equal(A.incoming.at(-1)!.image, null)   // same card, no image: keeps what it had (none)
  // an end from somebody else, or for another id, does not clear it
  E.tr.send({ channel: 'handoff', type: 'preview-end', to: 'peer-A', body: { id: 'other', reason: 'drop' } }); await r.settle()
  assert.ok(A.incoming.at(-1))
  E.tr.send({ channel: 'handoff', type: 'preview-end', to: 'peer-A', body: { id: 'x4', reason: 'drop' } }); await r.settle()
  assert.equal(A.incoming.at(-1), null)
  // unknown message types are ignored by both the controller and the core
  E.tr.send({ channel: 'handoff', type: 'something-new', to: 'peer-A', body: { a: 1 } }); await r.settle()
  assert.deepEqual(A.h.targets().map((t) => t.id), ['peer-E'])
})

test('drop by progress sends the view with the edge it comes through; the received event carries via and the preview id', async () => {
  const { A, B, settle } = await plusRig()
  const drops: any[] = []
  A.sp.on('drop', (e) => drops.push(e))
  const targetEvents: any[] = []
  B.h.on('transfer', (e) => targetEvents.push(e))
  A.sp.start({ x: 800, y: 300 }); A.sp.move({ x: 985, y: 150 })
  await settle()
  const previewId = lastIncoming(B)!.id
  const done = A.sp.end()
  await settle()
  const result = await done
  assert.equal(result?.ok, true)
  assert.equal(B.received.length, 1)
  assert.deepEqual(B.received[0].via, { edge: 'left', pos: 0.25 })
  assert.equal(B.received[0].id, previewId); assert.equal(B.received[0].id, (result as any).id)
  assert.ok(targetEvents.some((e) => e.phase === 'done' && e.via?.edge === 'left'))
  assert.deepEqual(B.seen.filter((m) => m.type === 'preview-end').at(-1)!.body, { id: previewId, reason: 'drop' })
  assert.equal(lastIncoming(B), null)
  assert.equal(drops.length, 1); assert.equal(drops[0].result.ok, true); assert.equal(drops[0].aim.edge, 'right'); assert.equal(A.sp.aim, null)
  assert.equal(A.log.filter((l) => l === 'close').length, 1)                 // a move: closed on the source
})

test('a copy drag copies', async () => {
  const { A, B, settle } = await plusRig()
  A.sp.start({ x: 800, y: 300 }, { mode: 'copy' }); A.sp.move({ x: 995, y: 300 })
  const p = A.sp.end(); await settle()
  assert.equal((await p)?.ok, true)
  assert.equal(B.received[0].mode, 'copy'); assert.equal(A.log.includes('close'), false)
})

test('drop below half way and slow: nothing is sent, the drop is still announced', async () => {
  const { A, B, settle, clk } = await plusRig()
  const drops: any[] = []
  A.sp.on('drop', (e) => drops.push(e))
  A.sp.start({ x: 800, y: 300 })
  clk.advance(200); A.sp.move({ x: 930, y: 300 })            // progress 0.03, slow
  await settle()
  assert.equal(await A.sp.end(), null)
  await settle()
  assert.equal(B.received.length, 0)
  assert.equal(drops.length, 1); assert.equal(drops[0].result, null)
  assert.equal(drops[0].aim.edge, 'right')
  assert.deepEqual(B.seen.filter((m) => m.type === 'preview-end').at(-1)!.body.reason, 'drop')
  assert.equal(await A.sp.end(), null); assert.equal(drops.length, 1)        // nothing is dragged any more
})

test('a throw: fast towards an edge with a neighbour, inside the zone or from far away', async () => {
  const { A, B, settle, clk } = await plusRig()
  // inside the zone, below half way, but fast
  A.sp.start({ x: 700, y: 300 })
  for (let x = 740; x <= 920; x += 36) { clk.advance(16); A.sp.move({ x, y: 300 }) }
  assert.ok(A.sp.aim!.progress < 0.5 && A.sp.aim!.velocity.x >= 1.2, `v=${A.sp.aim!.velocity.x}`)
  let p = A.sp.end(); await settle()
  assert.equal((await p)?.ok, true); assert.equal(B.received.length, 1)
  // from far outside the zone: nothing was previewed; the projected position picks the neighbour
  const before = previews(B).length
  A.sp.start({ x: 100, y: 300 })
  for (let x = 140; x <= 500; x += 40) { clk.advance(16); A.sp.move({ x, y: 300 }) }
  assert.equal(A.sp.aim!.edge, null)
  p = A.sp.end(); await settle()
  assert.equal((await p)?.ok, true)
  assert.equal(previews(B).length, before)
  assert.deepEqual(B.received[1].via, { edge: 'left', pos: 0.5 })
})

test('a throw upwards uses the projected position along the edge, and needs a neighbour there', async () => {
  const r = rig()
  const A = r.join('A'), B = r.join('B')
  await r.settle()
  A.sp.setArrangement({ v: 1, t: r.clk.now(), screens: { 'dev-A': R(0, 200), 'dev-B': R(0, 0, 150, 200) } })   // B above the left half only
  await r.settle()
  const fling = async (from: { x: number; y: number }, step: { x: number; y: number }, n: number) => {
    A.sp.start(from)
    for (let i = 1; i <= n; i++) { r.clk.advance(16); A.sp.move({ x: from.x + step.x * i, y: from.y + step.y * i }) }
    const p = A.sp.end(); await r.settle(); return p
  }
  assert.equal(await fling({ x: 800, y: 500 }, { x: 0, y: -40 }, 6), null)             // lands at x = 800 -> pos 0.8: nobody there
  const p = await fling({ x: 200, y: 500 }, { x: 0, y: -40 }, 6)                       // lands at x = 200 -> pos 0.2
  assert.equal(p?.ok, true)
  assert.deepEqual(B.received[0].via, { edge: 'bottom', pos: 0.2 / 0.5 })
  // aiming at an edge nobody is at, fast: no drop. Towards the left, where there is nothing
  assert.equal(await fling({ x: 600, y: 300 }, { x: -50, y: 0 }, 6), null)
})

test('a pointer that rested before the release is not throwing', async () => {
  const { A, B, settle, clk } = await plusRig()
  A.sp.start({ x: 700, y: 300 })
  for (let x = 740; x <= 860; x += 40) { clk.advance(16); A.sp.move({ x, y: 300 }) }
  clk.advance(400)
  assert.equal(await A.sp.end(), null); await settle()
  assert.equal(B.received.length, 0)
})

test('cancel: no send, no drop, the target is told', async () => {
  const { A, B, settle } = await plusRig()
  const drops: unknown[] = []; const aims: unknown[] = []
  A.sp.on('drop', (e) => drops.push(e)); A.sp.on('aim', (a) => aims.push(a))
  A.sp.start({ x: 990, y: 300 }); await settle()
  assert.ok(lastIncoming(B))
  A.sp.cancel(); await settle()
  assert.equal(lastIncoming(B), null)
  assert.equal(drops.length, 0); assert.equal(aims.at(-1), null)
  assert.equal(B.received.length, 0); assert.equal(A.sp.aim, null)
  assert.equal(await A.sp.end(), null)
  A.sp.move({ x: 1, y: 1 })                                   // nothing is dragged: ignored
  assert.equal(A.sp.aim, null)
})

test('start refuses without a view, twice, or bad input; the key picks the view', async () => {
  const r = rig()
  const tr = r.hub.join({ id: 'peer-Z', name: 'Z' })
  const h = createHandoff({ transport: tr, now: r.clk.now, setTimer: r.clk.setTimer, clearTimer: r.clk.clearTimer })
  const sp = createHandoffSpatial({ handoff: h, transport: tr, device: 'dev-Z', size: () => SIZE, now: r.clk.now, setTimer: r.clk.setTimer, clearTimer: r.clk.clearTimer })
  assert.equal(sp.start({ x: 1, y: 1 }), false)               // no view registered
  const k1 = {}, k2 = {}
  h.register(k1, fakeView('doc', 1).view); h.register(k2, fakeView('doc', 2).view)
  assert.equal(sp.start({ x: 1, y: 1 }), false)               // several: say which
  assert.equal(sp.start({ x: NaN, y: 1 }, { view: k1 }), false)
  assert.equal(sp.start({ x: 1, y: 1 }, { view: k1 }), true)
  assert.equal(sp.start({ x: 1, y: 1 }, { view: k2 }), false) // one drag at a time
  sp.destroy()
  assert.equal(sp.aim, null)
})

test('the image is asked once, never blocks the drag, and goes once per target, capped at 64 KB', async () => {
  let calls = 0
  let release!: (s: string) => void
  const { A, B, clk, settle } = await plusRig({ view: { preview: () => { calls++; return new Promise<string>((r) => { release = r }) } } })
  assert.equal(A.sp.start({ x: 950, y: 300 }), true)         // returns at once, the image is not there yet
  await settle()
  assert.equal(previews(B)[0].body.image, undefined)
  release('data:image/png;base64,QUJD')
  await tick()
  for (let i = 0; i < 5; i++) { clk.advance(100); A.sp.move({ x: 951 + i, y: 300 }); await settle() }
  assert.equal(calls, 1)
  assert.equal(previews(B).filter((m) => m.body.image !== undefined).length, 1)
  assert.equal(previews(B).findIndex((m) => m.body.image !== undefined), 1)
  assert.equal(lastIncoming(B)!.image, 'data:image/png;base64,QUJD')
  A.sp.cancel()
  // too big, not a string, throwing, rejecting
  for (const preview of [() => 'data:image/png;base64,' + 'A'.repeat(64 * 1024), () => null, () => 5 as never, () => { throw new Error('x') }, () => Promise.reject(new Error('y'))]) {
    const g = await plusRig({ view: { preview } })
    const realError = console.error; console.error = () => {}
    try { g.A.sp.start({ x: 990, y: 300 }); await tick(); await g.settle(); g.clk.advance(100); g.A.sp.move({ x: 995, y: 300 }); await g.settle() } finally { console.error = realError }
    assert.ok(previews(g.B).length >= 2)
    assert.ok(previews(g.B).every((m) => m.body.image === undefined))
    g.A.sp.cancel()
  }
  // exactly 64 KB is fine
  const ok = 'data:image/png;base64,' + 'A'.repeat(64 * 1024 - 22)
  const g = await plusRig({ view: { preview: () => ok } })
  g.A.sp.start({ x: 990, y: 300 }); await tick(); g.clk.advance(100); g.A.sp.move({ x: 995, y: 300 }); await g.settle()
  assert.equal(previews(g.B).at(-1)!.body.image, ok)
})

test('destroy stops everything', async () => {
  const { A, B, settle } = await plusRig()
  A.sp.start({ x: 990, y: 300 }); await settle()
  A.sp.destroy(); await settle()
  assert.equal(lastIncoming(B), null)
  assert.equal(A.sp.start({ x: 1, y: 1 }), false)
  A.sp.setArrangement({ v: 1, t: 9e9, screens: {} })
  assert.ok(Object.keys(A.sp.arrangement().screens).length > 0)
  B.sp.place(R(5, 5), 'dev-Q'); await settle()
  assert.ok(!('dev-Q' in A.sp.arrangement().screens))
})

test('core: via is validated on receipt, clamped, and absent from an offer without one', async () => {
  const { A, B, settle } = await plusRig()
  const p1 = A.h.send('peer-B', { via: { edge: 'left', pos: 4 } }); await settle(); await p1
  const p2 = A.h.send('peer-B', { via: { edge: 'nope', pos: 0.5 } as never }); await settle(); await p2
  const p3 = A.h.send('peer-B'); await settle(); await p3
  assert.deepEqual(B.received.map((e) => e.via), [{ edge: 'left', pos: 1 }, undefined, undefined])
  assert.ok(!('via' in B.received[2]))
  const p4 = A.h.send('peer-B', { id: 'my-id' }); await settle()
  assert.equal((await p4).ok && (await p4).id, 'my-id')
})
