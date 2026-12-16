// Pings: a point of the shared view marked for a few seconds, seen by everyone in the session, gone with its author.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createPings, readPingPoint, readPingView, PING_LIMITS } from '../src/presence/pings.ts'
import type { PingOptions, Pings } from '../src/presence/pings.ts'
import { rig, screen, raw } from './presence-fixtures.ts'
import type { Rig, Screen } from './presence-fixtures.ts'

function pingsOf(s: Screen, opts: Partial<PingOptions> = {}) {
  const k = createPings({ presence: s.p, ...opts })
  const log: string[] = []
  k.on('ping', ({ ping }) => log.push(`+${ping.id}`))
  k.on('gone', ({ ping }) => log.push(`-${ping.id}`))
  return { k, log }
}
const points = (k: Pings) => k.list().map((p) => `${p.from}@${p.at.x},${p.at.y}${p.at.z === undefined ? '' : `,${p.at.z}`}${p.at.space ? `/${p.at.space}` : ''}`)
function two(opts: Partial<PingOptions> = {}): { r: Rig; a: Screen; b: Screen; ka: ReturnType<typeof pingsOf>; kb: ReturnType<typeof pingsOf> } {
  const r = rig()
  const a = screen(r, 'a'), b = screen(r, 'b')
  r.flush()
  return { r, a, b, ka: pingsOf(a, opts), kb: pingsOf(b, opts) }
}

test('pings: a ping at my cursor shows everywhere, mine included, with the same id, and goes after its hold', () => {
  const { r, a, ka, kb } = two()
  assert.equal(ka.k.ping(), null)                                // no cursor yet: nowhere to ping
  a.p.cursor({ x: 0.25, y: 0.5, z: 3, space: 'p:roue' })
  const p = ka.k.ping()
  assert.ok(p)
  assert.equal(p.from, 'a')
  assert.deepEqual(p.at, { x: 0.25, y: 0.5, z: 3, space: 'p:roue' })
  assert.deepEqual([p.time, p.until], [1000, 1000 + ka.k.holdMs])
  r.flush()
  assert.deepEqual(points(ka.k), ['a@0.25,0.5,3/p:roue'])
  assert.deepEqual(points(kb.k), ['a@0.25,0.5,3/p:roue'])
  assert.equal(kb.k.list()[0].id, p.id)
  assert.equal(kb.k.get(p.id)?.until, 1000 + 8000)
  r.clock.advance(7900); r.flush()
  assert.equal(kb.k.list().length, 1)
  r.clock.advance(200); r.flush()
  assert.deepEqual([ka.k.list().length, kb.k.list().length], [0, 0])
  assert.deepEqual(kb.log, [`+${p.id}`, `-${p.id}`])
})

test('pings: an explicit point; a ping too soon after my last one is not made; each author keeps at most perAuthor', () => {
  const { r, ka, kb } = two({ perAuthor: 2, gapMs: 300 })
  const p1 = ka.k.ping({ x: 1, y: 2 })
  assert.ok(p1)
  assert.equal(ka.k.ping({ x: 3, y: 4 }), null)                 // 0 ms later
  r.clock.advance(300)
  const p2 = ka.k.ping({ x: 3, y: 4 })
  r.clock.advance(300)
  const p3 = ka.k.ping({ x: 5, y: 6 })
  assert.ok(p2 && p3)
  assert.notEqual(p2.id, p3.id)
  r.flush()
  assert.deepEqual(points(ka.k), ['a@3,4', 'a@5,6'])            // the oldest went
  assert.deepEqual(points(kb.k), ['a@3,4', 'a@5,6'])
  assert.ok(kb.log.includes(`-${p1.id}`))
  assert.equal(ka.k.ping({ x: Number.NaN, y: 0 }), null)         // not a point
})

test('pings: the author removes a ping everywhere; nobody removes someone else\'s; destroy removes mine and stops', () => {
  const { r, ka, kb } = two()
  const p = ka.k.ping({ x: 0, y: 0 })!
  r.flush()
  assert.equal(kb.k.remove(p.id), false)
  assert.equal(kb.k.list().length, 1)
  assert.equal(ka.k.remove(p.id), true)
  r.flush()
  assert.deepEqual([ka.k.list().length, kb.k.list().length], [0, 0])
  assert.equal(ka.k.remove(p.id), false)

  r.clock.advance(1000)
  kb.k.ping({ x: 9, y: 9 }); r.flush()
  assert.deepEqual(points(ka.k), ['b@9,9'])
  kb.k.destroy(); r.flush()
  assert.deepEqual(ka.k.list(), [])
  assert.equal(kb.k.ping({ x: 1, y: 1 }), null)
  assert.deepEqual(kb.k.list(), [])
})

test('pings: a newcomer gets the live pings with what is left of their hold; a leaver takes theirs away', () => {
  const r = rig()
  const a = screen(r, 'a'); r.flush()
  const ka = pingsOf(a)
  ka.k.ping({ x: 0.1, y: 0.2 }); r.flush()
  r.clock.advance(3000)
  const b = screen(r, 'b'); const kb = pingsOf(b)
  r.flush()
  assert.deepEqual(points(kb.k), ['a@0.1,0.2'])
  assert.equal(kb.k.list()[0].until, 1000 + 8000)               // same end everywhere
  r.clock.advance(4900); r.flush()
  assert.equal(kb.k.list().length, 1)
  r.clock.advance(200); r.flush()
  assert.equal(kb.k.list().length, 0)

  r.clock.advance(1000)
  ka.k.ping({ x: 0.5, y: 0.5 }); r.flush()
  assert.equal(kb.k.list().length, 1)
  a.p.destroy(); r.flush()
  assert.equal(kb.k.list().length, 0)
  assert.equal(ka.k.ping({ x: 1, y: 1 }), null)                  // a destroyed presence stops the pings
})

test('pings: the receiver reads leniently and caps; malformed bodies are ignored; readPingPoint', () => {
  assert.deepEqual(readPingPoint({ x: 1, y: 2, z: Infinity, space: 'w' }), { x: 1, y: 2, space: 'w' })
  assert.deepEqual(readPingPoint({ x: 1, y: 2, s: 'bench' }), { x: 1, y: 2, space: 'bench' })
  assert.equal(readPingPoint({ x: 1 }), null)
  assert.equal(readPingPoint({ x: 1, y: 2e10 }), null)
  assert.equal(readPingPoint('x'), null)
  const { r, a, kb } = two()
  raw(a, 'x:ping', { n: 'k1', x: 1, y: 1 }); r.flush()            // no hold
  raw(a, 'x:ping', { n: 'bad id!', x: 1, y: 1, h: 1000 }); r.flush()
  raw(a, 'x:ping', { n: 'k2', x: 'one', y: 1, h: 1000 }); r.flush()
  raw(a, 'x:ping', 'nope'); r.flush()
  assert.equal(kb.k.list().length, 0)
  raw(a, 'x:ping', { n: 'k3', x: 1, y: 1, h: 10 * PING_LIMITS.hold }); r.flush()
  assert.equal(kb.k.list()[0].until, r.clock.now() + PING_LIMITS.hold)   // a hold is capped
  raw(a, 'x:ping', { n: 'k3', x: 2, y: 2, h: 1000 }); r.flush()  // the same name again: moved and held anew
  assert.deepEqual(points(kb.k), ['a@2,2'])
  r.clock.advance(1001); r.flush()
  assert.equal(kb.k.list().length, 0)
  for (let i = 0; i < PING_LIMITS.live + 5; i++) raw(a, 'x:ping', { n: `m${i}`, x: i, y: 0, h: 5000 })
  r.flush()
  assert.equal(kb.k.list().length, 3)                            // this screen's perAuthor
})

test('pings: canPing is checked for mine and for the received ones; a refused author may still take theirs away', () => {
  const r = rig()
  const a = screen(r, 'a', { owner: false }), b = screen(r, 'b')
  r.flush()
  assert.equal(a.p.self.role, 'observer')
  const onlyFull = (role: string) => role === 'full'
  const ka = pingsOf(a, { canPing: onlyFull }), kb = pingsOf(b, { canPing: onlyFull })
  assert.equal(ka.k.ping({ x: 0, y: 0 }), null)
  const loose = createPings({ presence: a.p })                    // a client that does not check
  const p = loose.ping({ x: 0, y: 0 })!
  const refused: string[] = []
  kb.k.on('refused', (e) => refused.push(e.from))
  r.flush()
  assert.equal(kb.k.list().length, 0)
  assert.deepEqual(refused, ['a'])
  const open = pingsOf(b)                                         // b lets everyone ping on this one
  r.clock.advance(1000)
  const q = loose.ping({ x: 1, y: 1 })!
  r.flush()
  assert.deepEqual(points(open.k), ['a@1,1'])
  loose.remove(q.id); r.flush()
  assert.equal(open.k.list().length, 0)
  assert.equal(loose.get(p.id)?.from, 'a')
})

test('pings: when my role may no longer ping my pings go everywhere', () => {
  const r = rig()
  const owner = screen(r, 'owner'), a = screen(r, 'a', { owner: false }), b = screen(r, 'b')
  r.flush()
  owner.p.setRole('a', 'full'); r.flush()
  const ka = pingsOf(a, { canPing: (role) => role !== 'observer' }), kb = pingsOf(b)
  ka.k.ping({ x: 4, y: 4 }); r.flush()
  assert.equal(kb.k.list().length, 1)
  owner.p.setRole('a', 'observer'); r.flush()
  assert.equal(ka.k.list().length, 0)
  assert.equal(kb.k.list().length, 0)
})

test('pings: the author\'s view rides with the ping (options.view, or given), to everyone and to a newcomer; a bad view is left out', () => {
  const r = rig()
  const a = screen(r, 'a'); r.flush()
  let pose: readonly number[] | null = [1, 2, 3, 0, 0, 0]
  const ka = pingsOf(a, { view: () => pose })
  const b = screen(r, 'b'); const kb = pingsOf(b); r.flush()
  const p = ka.k.ping({ x: 0, y: 0 })!
  assert.deepEqual(p.view, [1, 2, 3, 0, 0, 0])
  r.flush()
  assert.deepEqual(kb.k.get(p.id)?.view, [1, 2, 3, 0, 0, 0])
  pose = [9, 9, 9, 1, 1, 1]
  assert.deepEqual(kb.k.get(p.id)?.view, [1, 2, 3, 0, 0, 0])     // kept as it was when the ping was made
  r.clock.advance(1000)
  const q = ka.k.ping({ x: 1, y: 1 }, [4, 5])!                    // a view given wins over the option
  assert.deepEqual(q.view, [4, 5])
  r.clock.advance(1000)
  pose = null
  const n = ka.k.ping({ x: 2, y: 2 })!
  assert.equal(n.view, undefined)
  r.clock.advance(1000)
  assert.ok(ka.k.ping({ x: 3, y: 3 }, [Number.NaN]))              // a bad view: the ping without it
  r.flush()
  assert.deepEqual(kb.k.list().map((k) => k.view ?? null), [[4, 5], null, null])
  const c = screen(r, 'c'); const kc = pingsOf(c); r.flush()      // a newcomer gets the views too
  assert.deepEqual(kc.k.list().map((k) => k.view ?? null), [[4, 5], null, null])
  const boom = pingsOf(screen(r, 'd'), { view: () => { throw new Error('no camera') } })
  const err = console.error
  console.error = () => {}
  try { assert.equal(boom.k.ping({ x: 0, y: 0 })?.view, undefined) } finally { console.error = err }
})

test('pings: readPingView and a received view are read strictly', () => {
  assert.deepEqual(readPingView([0, -1.5, 2e3]), [0, -1.5, 2e3])
  assert.ok(Object.isFrozen(readPingView([1])))
  assert.equal(readPingView([]), undefined)
  assert.equal(readPingView(Array(PING_LIMITS.view + 1).fill(0)), undefined)
  assert.equal(readPingView([1, '2']), undefined)
  assert.equal(readPingView([1, 2e10]), undefined)
  assert.equal(readPingView({ 0: 1 }), undefined)
  const { r, a, kb } = two()
  raw(a, 'x:ping', { n: 'v1', x: 1, y: 1, h: 1000, v: [1, 2, 3] })
  raw(a, 'x:ping', { n: 'v2', x: 2, y: 2, h: 1000, v: ['x'] })    // the ping stays, without its view
  r.flush()
  assert.deepEqual(kb.k.list().map((k) => k.view ?? null), [[1, 2, 3], null])
})
