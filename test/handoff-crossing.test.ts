import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  CHANNEL_CURSOR, createCursorCrossing, createMemoryHub,
  type CrossingGuest, type CrossingOptions, type CursorCrossing, type Edge, type Envelope, type GuestEvent, type SpatialNeighbour, type Transport,
} from '../src/handoff/index.ts'
import { isCssColor, peerColor } from '../src/presence/index.ts'

const SIZE = { width: 800, height: 600 }

/** A clock whose timers fire in order of their time as it advances. */
function clock() {
  let t = 1000, n = 0
  const timers = new Map<number, { at: number; fn: () => void }>()
  return {
    now: () => t,
    setTimer: (fn: () => void, ms: number) => { timers.set(++n, { at: t + ms, fn }); return n },
    clearTimer: (h: unknown) => { timers.delete(h as number) },
    tick(ms: number) {
      const end = t + ms
      for (;;) {
        const next = [...timers].filter(([, x]) => x.at <= end).sort((a, b) => a[1].at - b[1].at || a[0] - b[0])[0]
        if (!next) break
        timers.delete(next[0])
        t = next[1].at
        next[1].fn()
      }
      t = end
    },
    get size() { return timers.size },
  }
}

const n = (peer: string | null, edge: Edge, from = 0, to = 1, map = (p: number) => p): SpatialNeighbour =>
  ({ device: `dev-${peer}`, peer, name: `Screen ${peer}`, edge, from, to, map })

interface S {
  tr: Transport
  x: CursorCrossing
  neighbours: SpatialNeighbour[]
  spatial: { aim: unknown; neighbours(): SpatialNeighbour[] }
  size: { width: number; height: number }
  got: Envelope[]
  log: string[]
  guestEvents: GuestEvent[]
}

function rig(manual = false) {
  const clk = clock()
  const hub = createMemoryHub({ now: clk.now, manual })
  const join = (id: string, opts: Partial<CrossingOptions> = {}, account?: string): S => {
    const tr = hub.join({ id, name: `Screen ${id}`, account })
    const got: Envelope[] = []
    tr.on(CHANNEL_CURSOR, (e) => got.push(e))
    const s = { tr, neighbours: [] as SpatialNeighbour[], size: { ...SIZE }, got, log: [] as string[], guestEvents: [] as GuestEvent[] } as S
    s.spatial = { aim: null, neighbours: () => s.neighbours }
    s.x = createCursorCrossing({ transport: tr, spatial: s.spatial, size: () => s.size, now: clk.now, setTimer: clk.setTimer, clearTimer: clk.clearTimer, ...opts })
    s.x.on('state', (e) => s.log.push(`state:${e.state}`))
    s.x.on('ready', () => s.log.push('ready'))
    s.x.on('away', (a) => s.log.push(a ? `away:${a.peer}` : 'away:null'))
    s.x.on('end', (e) => s.log.push(`end:${e.reason}`))
    s.x.on('guest', (e) => { s.guestEvents.push(e); if (e.type !== 'move') s.log.push(`guest:${e.type}${e.type === 'leave' ? `:${e.reason}` : ''}`) })
    return s
  }
  return { clk, hub, join }
}

/** A on the left of B: A's right edge leads to B, B's left edge to A. */
function pair(a: Partial<CrossingOptions> = {}, b: Partial<CrossingOptions> = {}, manual = false) {
  const r = rig(manual)
  const A = r.join('A', a), B = r.join('B', b)
  A.neighbours = [n('B', 'right')]
  B.neighbours = [n('A', 'left')]
  return { ...r, A, B }
}
const AGAINST = { x: 799, y: 300 }
/** Against the right edge, the dwell, `start`: the cursor is on B. */
function cross(r: ReturnType<typeof pair>, at = AGAINST) {
  r.A.x.hover(at)
  r.clk.tick(150)
  assert.equal(r.A.x.state, 'ready')
  assert.equal(r.A.x.start(), true)
}
const guest = (s: S): CrossingGuest => { assert.equal(s.x.guests().length, 1); return s.x.guests()[0] }
const types = (s: S) => s.got.map((e) => e.type)

test('the edge zone, the spans and the offline neighbour', () => {
  const { A } = pair()
  const edges: unknown[] = []
  A.x.on('edge', (e) => edges.push(e))
  A.x.hover({ x: 700, y: 300 })
  assert.equal(A.x.state, 'idle')
  assert.equal(A.x.edge === null, true)
  A.x.hover({ x: 776, y: 300 })                                   // 24 px out, of a 48 px zone with a 2 px trigger
  assert.equal(A.x.state, 'near')
  assert.deepEqual(A.x.edge, { edge: 'right', pos: 0.5, progress: 24 / 46, against: false, dwelling: false, target: { device: 'dev-B', peer: 'B', name: 'Screen B' } })
  A.x.hover({ x: 776, y: 301 })                                   // under 0.01: nothing new
  assert.equal(edges.length, 1)
  A.x.hover({ x: 798, y: 300 })
  assert.equal(A.x.edge?.progress, 1)
  assert.equal(A.x.edge?.against, true)
  A.x.hover({ x: 1, y: 300 })                                     // no neighbour on the left
  assert.equal(A.x.state, 'idle')
  assert.equal(edges.at(-1), null)
  A.neighbours = [n('B', 'right', 0.5, 1)]
  A.x.hover({ x: 799, y: 100 })
  assert.equal(A.x.state, 'idle', 'outside the span')
  A.neighbours = [n(null, 'right'), n('B', 'bottom')]
  A.x.hover({ x: 799, y: 590 })                                   // the right edge is nearer but its screen is away
  assert.equal(A.x.edge?.edge, 'bottom')
})

test('it waits while a view is dragged, while the app is busy, when off and when it may not send', () => {
  const busy = { on: false }
  const { A, clk } = pair({ busy: () => busy.on })
  A.x.hover(AGAINST)
  A.spatial.aim = { edge: null }
  A.x.hover(AGAINST)
  assert.equal(A.x.state, 'idle')
  clk.tick(500)
  assert.equal(A.x.state, 'idle')
  A.spatial.aim = null
  A.x.hover(AGAINST)
  busy.on = true
  clk.tick(150)                                                   // busy when the dwell ends
  assert.equal(A.x.state, 'idle')
  busy.on = false
  A.x.enable(false)
  A.x.hover(AGAINST)
  assert.equal(A.x.state, 'idle')
  const quiet = pair({ send: false })
  quiet.A.x.hover(AGAINST)
  assert.equal(quiet.A.x.state, 'idle')
  assert.equal(quiet.A.x.start(), false)
})

test('the dwell: started once, kept while against, cancelled by leaving, a press or another target', () => {
  const { A, B, clk, join } = pair()
  A.x.hover(AGAINST)
  clk.tick(100)
  A.x.hover({ x: 798, y: 500 })                                   // still against: the same dwell
  clk.tick(50)
  assert.equal(A.x.state, 'ready')
  assert.equal(A.log.filter((l) => l === 'ready').length, 1)
  A.x.hover({ x: 799, y: 500 })
  assert.equal(A.x.state, 'ready')
  A.x.hover({ x: 790, y: 500 })
  assert.equal(A.x.state, 'near', 'left the strip')
  assert.equal(A.x.start(), false)
  A.x.hover(AGAINST)
  clk.tick(100)
  A.x.hover(AGAINST, { pressed: true })
  clk.tick(100)
  assert.equal(A.x.state, 'near', 'a press')
  A.x.hover(AGAINST)
  clk.tick(100)
  join('C')
  A.neighbours = [n('C', 'right')]
  A.x.hover(AGAINST)                                              // another target: a new dwell
  clk.tick(100)
  assert.equal(A.x.state, 'near')
  clk.tick(50)
  assert.equal(A.x.state, 'ready')
  assert.equal(A.x.edge?.target.peer, 'C')
  assert.equal(B.got.length, 0)
})

test('dwelling: from the contact, through ready and blocked', () => {
  const { A, clk } = pair()
  const edges: [boolean, boolean, string][] = []
  A.x.on('edge', (e) => { if (e) edges.push([e.against, e.dwelling, A.x.state]) })
  A.x.hover(AGAINST)
  assert.deepEqual(edges, [[true, true, 'near']], 'the event of the contact already says it')
  clk.tick(150)
  assert.equal(A.x.state, 'ready')
  assert.equal(A.x.edge?.dwelling, true)
  A.x.block()
  A.x.hover(AGAINST)
  assert.equal(A.x.state, 'blocked')
  assert.equal(A.x.edge?.dwelling, true)
  assert.equal(edges.length, 1, 'nothing changed in the edge')
})

test('dwelling: not with a button held; releasing it starts the dwell, pressing it says so', () => {
  const { A, clk } = pair()
  const edges: boolean[] = []
  A.x.on('edge', (e) => { if (e) edges.push(e.dwelling) })
  A.x.hover(AGAINST, { pressed: true })
  assert.deepEqual([A.x.edge?.against, A.x.edge?.dwelling], [true, false])
  clk.tick(500)
  assert.equal(A.x.state, 'near')
  A.x.hover(AGAINST)                                               // only `dwelling` changes
  A.x.hover(AGAINST, { pressed: true })
  clk.tick(500)
  assert.equal(A.x.state, 'near')
  assert.deepEqual(edges, [false, true, false])
  A.x.hover(AGAINST)
  clk.tick(150)
  assert.equal(A.x.state, 'ready')
})

test('dwelling: not after a return until the cursor has left the edge and come back', () => {
  for (const home of ['back()', 'a back message'] as const) {
    const r = pair()
    cross(r)
    const { A, B, clk } = r
    if (home === 'back()') A.x.back()
    else B.x.dismiss()
    A.x.hover(AGAINST)
    assert.deepEqual([A.x.edge?.against, A.x.edge?.dwelling], [true, false], home)
    A.x.hover({ x: 787, y: 300 })                                  // not farther than trigger + rearm
    A.x.hover(AGAINST)
    clk.tick(500)
    assert.deepEqual([A.x.state, A.x.edge?.dwelling], ['near', false], home)
    A.x.hover({ x: 785, y: 300 })
    A.x.hover(AGAINST)
    assert.equal(A.x.edge?.dwelling, true, home)
  }
})

test('ready, start, ok, away; the guest arrives at the mapped height', () => {
  const r = pair({ name: 'Ann', color: '#123456' })
  r.A.neighbours = [n('B', 'right', 0, 1, (p) => p / 2)]
  cross(r)
  const { A, B } = r
  assert.equal(A.x.state, 'away')
  assert.equal(A.x.edge, null)
  assert.deepEqual(A.log, ['state:near', 'state:ready', 'ready', 'state:asking', 'state:away', 'away:B'])
  assert.deepEqual({ ...A.x.away, id: '' }, { id: '', peer: 'B', name: 'Screen B', device: 'dev-B', edge: 'right', pos: 0.5 })
  const g = guest(B)
  assert.deepEqual(g, { id: A.x.away!.id, peer: 'A', name: 'Ann', color: '#123456', edge: 'left', x: 6, y: 150, down: false, button: null })
  assert.match(g.id, /^A-[0-9a-z]+-c0$/)
  assert.deepEqual(B.log, ['guest:enter'])
  assert.deepEqual(types(B), ['enter'])
})

test('start needs ready or blocked; block then start', () => {
  const { A, B, clk } = pair()
  assert.equal(A.x.block(), false)
  assert.equal(A.x.start(), false)
  A.x.hover(AGAINST)
  assert.equal(A.x.start(), false)
  clk.tick(150)
  assert.equal(A.x.block(), true)
  assert.equal(A.x.state, 'blocked')
  assert.equal(A.x.block(), false)
  A.x.hover(AGAINST)
  assert.equal(A.x.state, 'blocked', 'stays while against')
  A.x.hover({ x: 790, y: 300 })
  assert.equal(A.x.state, 'near')
  A.x.hover(AGAINST)
  clk.tick(150)
  A.x.block()
  assert.equal(A.x.start(), true)
  assert.equal(A.x.state, 'away')
  assert.equal(B.x.guests().length, 1)
})

test('refusals: accept false, accept throwing, a bridge, disabled, too many guests', () => {
  const refused = (b: Partial<CrossingOptions>, after?: (r: ReturnType<typeof pair>) => void) => {
    const r = pair({}, b)
    after?.(r)
    cross(r)
    assert.equal(r.A.x.state, 'idle')
    assert.equal(r.B.x.guests().length, 0)
    assert.deepEqual(r.A.log.slice(-2), ['state:idle', 'end:refused'])
    return r.A.got.find((e) => e.type === 'no')!.body as { reason: string }
  }
  assert.equal(refused({ accept: false }).reason, 'refused')
  const err = console.error
  console.error = () => {}
  try { assert.equal(refused({ accept: () => { throw new Error('x') } }).reason, 'refused') } finally { console.error = err }
  assert.equal(refused({ enabled: false }).reason, 'off')
  assert.equal(refused({ maxGuests: 0 }).reason, 'busy')

  const r = rig()
  const A = r.join('A', {}, 'one'), B = r.join('B', {}, 'two')
  r.hub.bridge('A', 'B')
  A.neighbours = [n('B', 'right')]
  A.x.hover(AGAINST)
  r.clk.tick(150)
  A.x.start()
  assert.equal(A.x.state, 'idle', 'a bridge peer is not accepted by default')
  assert.equal(B.x.guests().length, 0)
})

test('no answer: timeout, and a leave is sent anyway', () => {
  const r = pair({}, {}, true)
  cross(r)
  assert.equal(r.A.x.state, 'asking')
  r.clk.tick(1499)
  assert.equal(r.A.x.state, 'asking')
  r.clk.tick(1)
  assert.equal(r.A.x.state, 'idle')
  assert.equal(r.A.log.at(-1), 'end:timeout')
  r.hub.flush()
  assert.deepEqual(types(r.B), ['enter', 'leave'])
  assert.equal(r.B.x.guests().length, 0)
  assert.equal(r.A.x.away, null)
})

test('moves made while asking are delivered after ok', () => {
  const r = pair({}, {}, true)
  cross(r)
  r.A.x.move(10, 5)
  r.A.x.move(10, 5)
  r.A.x.down()                                                     // nothing is pressed on a screen not reached yet
  assert.equal(r.hub.pending, 1)
  r.hub.flush()
  assert.equal(r.A.x.state, 'away')
  assert.deepEqual(types(r.B), ['enter', 'move'])
  assert.deepEqual([guest(r.B).x, guest(r.B).y], [26, 310])
  assert.deepEqual(r.B.log, ['guest:enter'])
})

test('moves leave at hz, and keep their order around down, up and wheel', () => {
  const r = pair({ speed: 2, hz: 50 })
  cross(r)
  const { A, B, clk } = r
  B.got.length = 0
  A.x.move(1, 0)                                                   // the first at once
  A.x.move(1, 0)
  A.x.move(1, 1)
  assert.deepEqual(types(B), ['move'])
  clk.tick(19)
  assert.equal(B.got.length, 1)
  clk.tick(1)
  assert.deepEqual(B.got[1].body, { id: A.x.away!.id, dx: 4, dy: 2 })
  A.x.move(5, 0)
  A.x.down({ button: 'right', mods: { shift: true } })
  A.x.move(3, 0)
  A.x.up()
  A.x.move(2, 0)
  A.x.wheel(0, 40)
  assert.deepEqual(types(B), ['move', 'move', 'move', 'down', 'move', 'up', 'move', 'wheel'])
  assert.deepEqual(B.got[3].body, { id: A.x.away!.id, button: 'right', mods: [true, false, false, false] })
  const down = B.guestEvents.find((e) => e.type === 'down')!
  assert.deepEqual(down.type === 'down' && [down.button, down.mods, down.guest.down, down.guest.button], ['right', { shift: true, ctrl: false, alt: false, meta: false }, true, 'right'])
  assert.equal(guest(B).x, 6 + 2 + 4 + 10 + 6 + 4)
  assert.equal(guest(B).down, false)
})

test('the guest is clamped to the screen, and goes home by pushing back through its edge', () => {
  const r = pair({ hz: 1000 })
  r.B.neighbours = [n('A', 'left', 0, 1, (p) => p / 3)]
  cross(r)
  const { A, B, clk } = r
  const move = (dx: number, dy: number) => { clk.tick(5); A.x.move(dx, dy) }
  move(5000, -5000)
  assert.deepEqual([guest(B).x, guest(B).y], [799, 0])
  move(-793, 300)                                                  // back to x 6
  move(-26, 0)                                                     // 6 px to the edge, 20 pushed
  move(0, 50)                                                      // along the edge: the push is kept
  assert.equal(guest(B).x, 0)
  move(1, 0)                                                       // away: forgotten
  move(-20, 0)                                                     // 19 pushed
  assert.equal(B.x.guests().length, 1)
  move(-11, 0)
  assert.equal(B.x.guests().length, 0)
  assert.equal(A.x.state, 'idle')
  assert.deepEqual(B.log.slice(-1), ['guest:leave:returned'])
  assert.deepEqual(A.log.slice(-3), ['state:idle', 'away:null', 'end:returned'])
  const back = A.got.find((e) => e.type === 'back')!.body as { pos: number }
  assert.ok(Math.abs(back.pos - 350 / 600 / 3) < 1e-9, `mapped to the sender's edge: ${back.pos}`)
})

test('a guest that is pressed does not go home, and what it pushed then does not count after', () => {
  const r = pair({ hz: 1000 })
  cross(r)
  const { A, B, clk } = r
  const move = (dx: number, dy: number) => { clk.tick(5); A.x.move(dx, dy) }
  clk.tick(5)
  A.x.down()
  move(-500, 0)
  assert.equal(guest(B).down, true)
  A.x.up()
  move(0, 10)
  assert.equal(B.x.guests().length, 1)
  move(-29, 0)
  assert.equal(B.x.guests().length, 1)
  move(-1, 0)
  assert.equal(B.x.guests().length, 0)
})

test('back, dismiss and the re-arm rule', () => {
  const r = pair()
  cross(r)
  const { A, B, clk } = r
  A.x.back()
  assert.equal(A.x.state, 'idle')
  assert.equal(B.x.guests().length, 0)
  assert.deepEqual(B.log.slice(-1), ['guest:leave:left'])
  assert.deepEqual(A.log.slice(-3), ['state:idle', 'away:null', 'end:back'])
  A.x.hover(AGAINST)                                               // still where it left: not again
  clk.tick(500)
  assert.equal(A.x.state, 'near')
  A.x.hover({ x: 787, y: 300 })                                    // 13 px: not farther than trigger + rearm (14)
  A.x.hover(AGAINST)
  clk.tick(500)
  assert.equal(A.x.state, 'near')
  A.x.hover({ x: 785, y: 300 })
  A.x.hover(AGAINST)
  clk.tick(150)
  assert.equal(A.x.state, 'ready')
  A.x.start()
  B.x.dismiss('nobody')
  assert.equal(B.x.guests().length, 1)
  B.x.dismiss()
  assert.equal(B.x.guests().length, 0)
  assert.equal(A.x.state, 'idle')
  assert.equal(A.log.at(-1), 'end:returned')
  assert.deepEqual(B.log.slice(-1), ['guest:leave:dismissed'])
  A.x.hover(null)                                                  // leaving the page arms it too
  A.x.hover(AGAINST)
  clk.tick(150)
  assert.equal(A.x.state, 'ready')
})

test('a peer that leaves, on either side', () => {
  const r = pair()
  cross(r)
  r.B.tr.close()
  assert.equal(r.A.x.state, 'idle')
  assert.deepEqual(r.A.log.slice(-2), ['away:null', 'end:gone'])
  const s = pair()
  cross(s)
  s.A.tr.close()
  assert.equal(s.B.x.guests().length, 0)
  assert.deepEqual(s.B.log.slice(-1), ['guest:leave:gone'])
  const t = pair()
  t.A.x.hover(AGAINST)
  t.B.tr.close()
  assert.equal(t.A.x.state, 'idle', 'the edge of a screen that left goes dark')
  t.clk.tick(500)
  assert.equal(t.A.x.state, 'idle')
})

test('guestTtl: pings keep the guest, silence takes it away', () => {
  const lost = { on: false }
  const clk = clock()
  const hub = createMemoryHub({ now: clk.now, drop: () => lost.on })
  const a = hub.join({ id: 'A', name: 'A' }), b = hub.join({ id: 'B', name: 'B' })
  const opts = { size: () => SIZE, now: clk.now, setTimer: clk.setTimer, clearTimer: clk.clearTimer }
  const x = createCursorCrossing({ ...opts, transport: a, spatial: { neighbours: () => [n('B', 'right')] } })
  const y = createCursorCrossing({ ...opts, transport: b, spatial: { neighbours: () => [] } })
  const reasons: string[] = []
  y.on('guest', (e) => { if (e.type === 'leave') reasons.push(e.reason) })
  x.hover(AGAINST)
  clk.tick(150)
  x.start()
  clk.tick(60_000)
  assert.equal(y.guests().length, 1, 'a ping every 2 s')
  lost.on = true
  clk.tick(3999)
  assert.equal(y.guests().length, 1)
  clk.tick(2001)
  assert.equal(y.guests().length, 0)
  assert.deepEqual(reasons, ['timeout'])
  x.destroy(); y.destroy()
  assert.equal(clk.size, 0, 'no timer left')
})

test('only the peer that entered drives its guest; malformed bodies are ignored', () => {
  const r = pair()
  const C = r.join('C')
  cross(r)
  const { A, B } = r
  const id = A.x.away!.id
  const before = guest(B)
  const send = (tr: Transport, type: string, body: unknown) => tr.send({ channel: CHANNEL_CURSOR, type, to: 'B', body })
  for (const type of ['move', 'down', 'leave']) send(C.tr, type, { id, dx: 9, dy: 9, button: 'left', mods: [] })
  send(C.tr, 'enter', { id, edge: 'left', pos: 0.5 })              // somebody else's id
  assert.deepEqual(guest(B), before)
  assert.equal((C.got.at(-1)!.body as { reason: string }).reason, 'refused')
  for (const [type, body] of [
    ['move', null], ['move', { id }], ['move', { id, dx: '1', dy: 0 }], ['move', { id, dx: 1, dy: null }],
    ['down', { id, button: 'back' }], ['up', { id }], ['wheel', { id, dx: 1 }], ['enter', { id: 'x'.repeat(101), edge: 'left', pos: 0 }],
    ['enter', { id: 'z', edge: 'middle', pos: 0 }], ['enter', { id: 'z', edge: 'left', pos: 'a' }], ['nonsense', { id }],
  ] as const) send(A.tr, type, body)
  assert.deepEqual(guest(B), before)
  assert.deepEqual(B.log, ['guest:enter'])
  send(A.tr, 'move', { id, dx: 1e12, dy: -1e12 })
  assert.deepEqual([guest(B).x, guest(B).y], [799, 0])
  C.tr.send({ channel: CHANNEL_CURSOR, type: 'back', to: 'A', body: { id, pos: 0 } })
  C.tr.send({ channel: CHANNEL_CURSOR, type: 'no', to: 'A', body: { id } })
  assert.equal(A.x.state, 'away', 'answers count from the target only')
  send(A.tr, 'down', { id, button: 'left', mods: 'x' })
  send(A.tr, 'down', { id, button: 'right', mods: [] })
  assert.equal(B.log.filter((l) => l === 'guest:down').length, 1, 'down while down is ignored')
  send(C.tr, 'enter', { id: 'c1', edge: 'top', pos: 2, name: 'n'.repeat(200), color: 'url(javascript:1)!' })
  const c = B.x.guests()[1]
  assert.equal(c.name.length, 80)
  assert.equal(c.color, peerColor('C'))
  assert.ok(isCssColor(c.color))
  assert.deepEqual([c.x, c.y], [799, 6])
  send(C.tr, 'enter', { id: 'c2', edge: 'bottom', pos: 0 })        // the same screen again: replaced
  assert.equal(B.x.guests().length, 2)
  assert.deepEqual([B.x.guests()[1].name, B.x.guests()[1].y], ['Screen C', 593])
  assert.equal(B.log.at(-2), 'guest:leave:left')
})

test('enable(false) on either side, and destroy', () => {
  const r = pair()
  cross(r)
  r.A.x.enable(false)
  assert.equal(r.B.x.guests().length, 0)
  assert.deepEqual(r.A.log.slice(-1), ['end:off'])
  r.A.x.enable(true)
  r.A.x.hover(null)
  cross(r)
  r.B.x.enable(false)
  assert.equal(r.A.x.state, 'idle')
  assert.equal(r.A.log.at(-1), 'end:returned')
  assert.deepEqual(r.B.log.slice(-1), ['guest:leave:off'])

  const s = pair()
  cross(s)
  let destroyed = 0
  s.A.x.on('destroy', () => destroyed++)
  s.A.x.destroy()
  s.A.x.destroy()
  assert.equal(destroyed, 1)
  assert.equal(s.B.x.guests().length, 0)
  assert.equal(s.A.log.at(-1), 'end:off')
  s.A.x.hover(AGAINST)
  s.clk.tick(500)
  assert.equal(s.A.x.state, 'idle')
  assert.equal(s.clk.size, 0, 'no timer left')

  const t = pair()
  cross(t)
  t.B.x.destroy()
  assert.equal(t.A.x.state, 'idle')
})

test('a listener that throws does not stop the others', () => {
  const r = pair()
  const err = console.error
  let errors = 0
  console.error = () => { errors++ }
  try {
    r.A.x.on('state', () => { throw new Error('mine') })
    r.B.x.on('guest', () => { throw new Error('theirs') })
    cross(r)
    assert.equal(r.A.x.state, 'away')
    assert.ok(errors > 0)
  } finally { console.error = err }
})
