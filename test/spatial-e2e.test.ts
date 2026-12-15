// End to end: the spatial part of the handoff over a real relay on HTTP. Two or three screens of one account, each with
// its own handoff, spatial controller and arrangement store: placing, dragging to an edge, throwing, pairing.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHandoff } from '../src/handoff/core.ts'
import type { HandoffMode, Via } from '../src/handoff/core.ts'
import { createHandoffSpatial } from '../src/handoff/spatial.ts'
import type { Aim, DropEvent, Incoming, PairingEvent } from '../src/handoff/spatial.ts'
import type { Arrangement, PlacedScreen } from '../src/handoff/arrangement.ts'
import type { RelayTransport } from '../src/transport/relay.ts'
import { setup, teardown, until } from './relay-fixtures.ts'

const withCleanup = (name: string, fn: () => Promise<void>) => test(name, async () => { try { await fn() } finally { await teardown() } })

interface Doc { title: string }
const HOST = { width: 1000, height: 600 }
const R = (x: number, y: number, width = 300, height = 200): PlacedScreen => ({ x, y, width, height })

/** One screen of an app: a registered view, a handoff, a spatial controller and an in-memory arrangement store. */
function screen(transport: RelayTransport, letter: string, doc: Doc | null) {
  const state = { doc, closed: 0 }
  const saved: Arrangement[] = []
  const handoff = createHandoff({ transport })
  handoff.register({}, {
    kind: 'doc',
    serialize: () => state.doc,
    hydrate: (c) => { state.doc = c as Doc },
    close: () => { state.doc = null; state.closed++ },
  })
  const spatial = createHandoffSpatial({
    handoff, transport, device: `dev-${letter}`, size: () => HOST,
    store: { load: () => null, save: (a) => { saved.push(a) } },
  })
  const ev = {
    aim: [] as (Aim | null)[], incoming: [] as (Incoming | null)[], drop: [] as DropEvent[], pairing: [] as PairingEvent[],
    received: [] as { mode: HandoffMode; via?: Via }[],
  }
  spatial.on('aim', (e) => ev.aim.push(e))
  spatial.on('incoming', (e) => ev.incoming.push(e))
  spatial.on('drop', (e) => ev.drop.push(e))
  spatial.on('pairing', (e) => ev.pairing.push(e))
  handoff.on('received', (e) => ev.received.push({ mode: e.mode, via: e.via }))
  return { transport, letter, device: `dev-${letter}`, state, saved, handoff, spatial, ev }
}
type Screen = ReturnType<typeof screen>

const know = (...s: Screen[]) => s.every((x) => x.spatial.screens().filter((i) => !i.self && i.peer !== null).length === s.length - 1)
/** Screens "Screen A", "Screen B"... of account "alice", each one knowing the others by device. */
async function room(n: number, docOfA: Doc | null = { title: 'Bench' }) {
  const env = await setup()
  const screens = Array.from({ length: n }, (_, i) => {
    const letter = String.fromCharCode(65 + i)
    return screen(env.join('alice', `Screen ${letter}`), letter, i === 0 ? docOfA : null)
  })
  await until(() => know(...screens), 'screens know each other')
  return { ...env, screens }
}
const sameArrangement = (...s: Screen[]) => s.every((x) => JSON.stringify(x.spatial.arrangement()) === JSON.stringify(s[0].spatial.arrangement()))
const lastSaved = (s: Screen) => s.saved.at(-1)
/** A on the left, B at its right, touching. */
const sideBySide = async (a: Screen, b: Screen) => {
  a.spatial.place(R(0, 0), a.device)
  a.spatial.place(R(300, 0), b.device)
  await until(() => sameArrangement(a, b) && Object.keys(b.spatial.arrangement().screens).length === 2, 'plan shared')
}
/** Drags A's card from the middle of its view to `x`, `y` in a few steps. */
const dragTo = (s: Screen, x: number, y: number, mode?: HandoffMode) => {
  assert.equal(s.spatial.start({ x: 500, y: 300 }, mode ? { mode } : {}), true)
  s.spatial.move({ x: (500 + x) / 2, y: (300 + y) / 2 })
  s.spatial.move({ x, y })
}

withCleanup('spatial over the relay: a placement on one screen reaches the other and both stores', async () => {
  const { screens: [a, b] } = await room(2)
  assert.deepEqual(a.spatial.screens().map((i) => [i.name, i.placed]), [['Screen A', null], ['Screen B', null]])
  a.spatial.place(R(0, 0), a.device)
  a.spatial.place(R(300, 0), b.device)
  await until(() => Object.keys(b.spatial.arrangement().screens).length === 2, 'B has the plan')
  assert.deepEqual(b.spatial.arrangement().screens, { 'dev-A': R(0, 0), 'dev-B': R(300, 0) })
  assert.ok(sameArrangement(a, b))
  await until(() => lastSaved(a) !== undefined && lastSaved(b) !== undefined && Object.keys(lastSaved(b)!.screens).length === 2, 'stores')
  assert.deepEqual(lastSaved(a), a.spatial.arrangement())
  assert.deepEqual(lastSaved(b), b.spatial.arrangement())
  assert.deepEqual(b.spatial.neighbours().map((n) => [n.device, n.edge, n.name]), [['dev-A', 'left', 'Screen A']])
  assert.deepEqual(a.spatial.neighbours().map((n) => [n.device, n.edge, n.name]), [['dev-B', 'right', 'Screen B']])

  // The last change wins, from either screen; and an unplace goes the same way.
  b.spatial.place(R(300, 100), b.device)
  await until(() => a.spatial.arrangement().screens['dev-B']?.y === 100, 'B moved its own screen')
  a.spatial.unplace(b.device)
  await until(() => !('dev-B' in b.spatial.arrangement().screens), 'unplaced')
  assert.ok(sameArrangement(a, b))
  assert.deepEqual(lastSaved(b), b.spatial.arrangement())
})

withCleanup('spatial over the relay: a drag to the edge of a neighbour aims, previews, and a release moves the view there', async () => {
  const { screens: [a, b] } = await room(2)
  await sideBySide(a, b)

  assert.equal(a.spatial.start({ x: 500, y: 300 }), true)
  assert.equal(a.spatial.aim?.target, null)
  a.spatial.move({ x: 960, y: 300 })
  assert.deepEqual(a.spatial.aim?.target, { device: 'dev-B', peer: b.transport.self.id, name: 'Screen B' })
  assert.equal(a.spatial.aim?.edge, 'right')
  assert.equal(a.spatial.aim?.pos, 0.5)
  await until(() => b.ev.incoming.some((i) => i !== null && i.edge === 'left' && i.progress > 0 && i.progress < 0.9), 'incoming, early')
  a.spatial.move({ x: 998, y: 300 })
  await until(() => b.ev.incoming.some((i) => i !== null && i.progress > 0.9), 'incoming, progress moved on')
  const inc = b.ev.incoming.filter((i) => i !== null).at(-1)!
  assert.deepEqual([inc.from.name, inc.edge, inc.pos, inc.mode, inc.kind], ['Screen A', 'left', 0.5, 'move', 'doc'])
  const first = b.ev.incoming.find((i) => i !== null)!
  assert.ok(inc.progress > first.progress)

  const r = await a.spatial.end()
  assert.equal(r?.ok, true)
  assert.equal(r?.ok && r.mode, 'move')
  assert.deepEqual(b.state.doc, { title: 'Bench' })
  assert.equal(a.state.doc, null)                                         // a move: the source let go
  assert.equal(a.state.closed, 1)
  assert.deepEqual(b.ev.received, [{ mode: 'move', via: { edge: 'left', pos: 0.5 } }])
  assert.equal(a.spatial.aim, null)
  assert.equal(a.ev.aim.at(-1), null)
  assert.equal(a.ev.drop.length, 1)
  assert.equal(a.ev.drop[0].aim?.target?.device, 'dev-B')
  await until(() => b.ev.incoming.at(-1) === null, 'the incoming card is cleared')
})

withCleanup('spatial over the relay: a copy keeps the view on the source', async () => {
  const { screens: [a, b] } = await room(2)
  await sideBySide(a, b)
  dragTo(a, 998, 150, 'copy')
  assert.equal(a.spatial.aim?.mode, 'copy')
  const r = await a.spatial.end()
  assert.equal(r?.ok && r.mode, 'copy')
  assert.deepEqual(b.state.doc, { title: 'Bench' })
  assert.deepEqual(a.state.doc, { title: 'Bench' })
  assert.equal(a.state.closed, 0)
  assert.deepEqual(b.ev.received, [{ mode: 'copy', via: { edge: 'left', pos: 0.25 } }])   // 150 of 600 along the edge
})

withCleanup('spatial over the relay: throwTo sends to the neighbour across an edge without a drag', async () => {
  const { screens: [a, b] } = await room(2)
  await sideBySide(a, b)
  assert.equal(a.spatial.throwTo('left'), false)                          // nobody there
  assert.equal(a.spatial.throwTo('right', { pos: 0.25 }), true)
  await until(() => a.ev.drop.length === 1, 'drop')
  assert.equal(a.ev.drop[0].result?.ok, true)
  assert.deepEqual(b.state.doc, { title: 'Bench' })
  assert.equal(a.state.doc, null)
  assert.deepEqual(b.ev.received, [{ mode: 'move', via: { edge: 'left', pos: 0.25 } }])

  // And back, as a copy, from B: A sits at its left.
  assert.equal(b.spatial.throwTo('left', { mode: 'copy' }), true)
  await until(() => b.ev.drop.length === 1 && a.state.doc !== null, 'the copy came back')
  assert.deepEqual(a.state.doc, { title: 'Bench' })
  assert.deepEqual(b.state.doc, { title: 'Bench' })
  assert.equal(b.state.closed, 0)
})

withCleanup('spatial over the relay: a drag released where no screen is placed sends nothing', async () => {
  const { screens: [a, b] } = await room(2)
  await sideBySide(a, b)
  dragTo(a, 2, 300)                                                       // the left edge: nobody sits there
  assert.equal(a.spatial.aim?.target, null)
  const r = await a.spatial.end()
  assert.equal(r, null)
  assert.deepEqual(a.state.doc, { title: 'Bench' })
  assert.equal(b.state.doc, null)
  assert.equal(b.ev.received.length, 0)
  assert.equal(a.ev.drop.length, 1)
  assert.equal(a.ev.drop[0].result, null)

  // The middle of the view: not even aiming.
  dragTo(a, 500, 300)
  assert.equal(await a.spatial.end(), null)
  assert.equal(b.ev.received.length, 0)
  // A drag that is cancelled leaves no trace on the target.
  dragTo(a, 960, 300)
  await until(() => b.ev.incoming.some((i) => i !== null), 'a card is shown on B')
  a.spatial.cancel()
  await until(() => b.ev.incoming.at(-1) === null, 'the card is withdrawn')
  assert.equal(b.state.doc, null)
})

withCleanup('spatial over the relay: a screen of another account never sees the plan or the card', async () => {
  const { screens: [a, b], join } = await room(2)
  const stranger = screen(join('bob', 'Screen S'), 'S', null)
  await sideBySide(a, b)
  a.spatial.place(R(600, 0), stranger.device)                             // a name in the plan that is not online
  await until(() => Object.keys(b.spatial.arrangement().screens).length === 3, 'plan with three entries')
  assert.deepEqual(stranger.spatial.arrangement().screens, {})
  assert.equal(stranger.spatial.screens().length, 1)
  assert.equal(a.spatial.throwTo('right', { pos: 0.5 }), true)           // B is the neighbour on the right, not the stranger
  await until(() => b.state.doc !== null, 'B got it')
  assert.equal(stranger.state.doc, null)
})

withCleanup('spatial over the relay: the pairing gesture places two unplaced screens, and the answer is applied on both', async () => {
  const { screens: [a, b] } = await room(2)
  assert.deepEqual(a.spatial.arrangement().screens, {})
  dragTo(a, 996, 300)                                                     // leaves through the right edge: nobody there yet
  assert.equal(await a.spatial.end(), null)
  assert.equal(a.state.doc?.title, 'Bench')
  assert.equal(a.ev.pairing[0].phase, 'exit')
  assert.equal(a.ev.pairing[0].phase === 'exit' && a.ev.pairing[0].edge, 'right')

  // B's pointer comes in through its left edge, at the same height.
  await until(() => b.spatial.entered({ edge: 'left', pos: 0.5 }), 'B knows A left through an edge')
  await until(() => a.spatial.pairing !== null && b.spatial.pairing !== null, 'proposed on both')
  const pa = a.spatial.pairing!, pb = b.spatial.pairing!
  assert.equal(pa.id, pb.id)
  assert.deepEqual(pa.rects, pb.rects)
  assert.deepEqual([pa.from.device, pa.to.device, pa.edge, pa.entryEdge, pa.moves], ['dev-A', 'dev-B', 'right', 'left', null])
  assert.deepEqual([pb.from.name, pb.to.name], ['Screen A', 'Screen B'])
  assert.deepEqual(pa.rects['dev-A'], { x: 0, y: 0, width: 265, height: 159 })
  assert.deepEqual(pa.rects['dev-B'], { x: 265, y: 0, width: 265, height: 159 })
  assert.deepEqual(a.ev.pairing.map((e) => e.phase), ['exit', 'proposed'])
  assert.deepEqual(b.ev.pairing.map((e) => e.phase), ['proposed'])
  assert.deepEqual(a.spatial.arrangement().screens, {})                   // nothing changes before an answer

  assert.equal(b.spatial.acceptPairing(pb.id), true)
  await until(() => a.ev.pairing.at(-1)?.phase === 'accepted', 'A is told')
  assert.deepEqual(b.ev.pairing.map((e) => e.phase), ['proposed', 'accepted'])
  assert.equal(a.spatial.pairing, null)
  assert.equal(b.spatial.pairing, null)
  await until(() => sameArrangement(a, b) && Object.keys(a.spatial.arrangement().screens).length === 2, 'both plans')
  assert.deepEqual(a.spatial.arrangement().screens, pa.rects)
  await until(() => lastSaved(a) !== undefined && lastSaved(b) !== undefined, 'both stores')
  assert.deepEqual(lastSaved(a)?.screens, pa.rects)
  assert.deepEqual(lastSaved(b)?.screens, pa.rects)

  // Placed now: the same gesture is a real handoff.
  assert.equal(a.spatial.throwTo('right'), true)
  await until(() => b.state.doc !== null, 'the view crosses on the new plan')
})

withCleanup('spatial over the relay: accepting on the source screen applies the plan on both too', async () => {
  const { screens: [a, b] } = await room(2)
  dragTo(a, 996, 300)
  await a.spatial.end()
  await until(() => b.spatial.entered({ edge: 'left', pos: 0.5 }), 'entered')
  await until(() => a.spatial.pairing !== null && b.spatial.pairing !== null, 'proposed on both')
  assert.equal(a.spatial.acceptPairing(a.spatial.pairing!.id), true)
  await until(() => b.ev.pairing.at(-1)?.phase === 'accepted', 'B is told')
  await until(() => sameArrangement(a, b) && Object.keys(b.spatial.arrangement().screens).length === 2, 'plans')
  assert.deepEqual(lastSaved(a)?.screens, a.spatial.arrangement().screens)
  await until(() => lastSaved(b) !== undefined && Object.keys(lastSaved(b)!.screens).length === 2, 'store of B')
})

withCleanup('spatial over the relay: a declined pairing leaves the arrangements and the stores untouched', async () => {
  const { screens: [a, b] } = await room(2)
  dragTo(a, 996, 300)
  await a.spatial.end()
  await until(() => b.spatial.entered({ edge: 'left', pos: 0.5 }), 'entered')
  await until(() => a.spatial.pairing !== null && b.spatial.pairing !== null, 'proposed on both')
  assert.equal(b.spatial.declinePairing(b.spatial.pairing!.id), true)
  await until(() => a.ev.pairing.at(-1)?.phase === 'declined', 'A is told')
  assert.deepEqual(b.ev.pairing.map((e) => e.phase), ['proposed', 'declined'])
  assert.equal(a.spatial.pairing, null)
  assert.deepEqual(a.spatial.arrangement().screens, {})
  assert.deepEqual(b.spatial.arrangement().screens, {})
  assert.equal(a.saved.length + b.saved.length, 0)
  // A wrong id answers nothing.
  assert.equal(b.spatial.acceptPairing('nope'), false)
})

withCleanup('spatial over the relay: a pointer that enters without anyone having left proposes nothing', async () => {
  const { screens: [a, b] } = await room(2)
  assert.equal(b.spatial.entered({ edge: 'left', pos: 0.5 }), false)
  assert.equal(a.spatial.pairing, null)
  assert.equal(b.spatial.pairing, null)
})

withCleanup('spatial over the relay: a third screen that joins later receives the current arrangement', async () => {
  const { screens: [a, b], join } = await room(2)
  await sideBySide(a, b)
  const c = screen(join('alice', 'Screen C'), 'C', null)
  await until(() => Object.keys(c.spatial.arrangement().screens).length === 2, 'C has the plan')
  assert.deepEqual(c.spatial.arrangement().screens, { 'dev-A': R(0, 0), 'dev-B': R(300, 0) })
  assert.ok(sameArrangement(a, b, c))
  await until(() => know(a, b, c), 'everyone knows C')
  assert.deepEqual(c.spatial.screens().map((i) => [i.name, i.placed !== null]).sort(), [['Screen A', true], ['Screen B', true], ['Screen C', false]])
  assert.deepEqual(lastSaved(c)?.screens, c.spatial.arrangement().screens)

  // C is then placed from its own side, and the others follow.
  c.spatial.place(R(600, 0), c.device)
  await until(() => 'dev-C' in a.spatial.arrangement().screens && 'dev-C' in b.spatial.arrangement().screens, 'C placed everywhere')
  assert.ok(sameArrangement(a, b, c))
  // A view thrown from B to the right now reaches C, not A.
  b.state.doc = { title: 'From B' }
  assert.equal(b.spatial.throwTo('right'), true)
  await until(() => c.state.doc !== null, 'C got it')
  assert.equal(a.state.doc?.title, 'Bench')
})
