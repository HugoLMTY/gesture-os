// The shared document on the in-memory hub (manual delivery, fake clock and timers): the API, the merge rule, joining,
// repair, roles, limits and teardown. Convergence under any delivery is in shared-convergence.test.ts.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createShared, SHARED_LIMITS } from '../src/presence/shared.ts'
import type { Shared, SharedEvents, SharedOptions } from '../src/presence/shared.ts'
import { rig, screen, raw } from './presence-fixtures.ts'
import type { Rig, Screen } from './presence-fixtures.ts'
import type { Envelope } from '../src/transport/types.ts'

interface Doc { s: Shared; scr: Screen; id: string; events: { type: string; e: unknown }[]; changes: SharedEvents['change'][] }
function doc(r: Rig, id: string, extra: Partial<SharedOptions> = {}, scr = screen(r, id)): Doc {
  const s = createShared({ presence: scr.p, name: 'board:1', replica: id, ...extra })
  const d: Doc = { s, scr, id, events: [], changes: [] }
  for (const t of ['change', 'synced', 'refused'] as const) s.on(t, (e) => { d.events.push({ type: t, e }); if (t === 'change') d.changes.push(e as SharedEvents['change']) })
  return d
}
/** Screens first (so that everybody knows everybody), then the documents. */
function room(ids: string[], rigOpts: Parameters<typeof rig>[0] = {}, extra: Partial<SharedOptions> = {}) {
  const r = rig(rigOpts)
  const screens = ids.map((id) => screen(r, id))
  r.flush()
  const docs = screens.map((scr, i) => doc(r, ids[i], extra, scr))
  r.flush(); settle(r, 1000)                                     // fresh replicas find each other and are synced
  return { r, docs }
}
/** Moves time in steps, delivering after each. */
function settle(r: Rig, ms: number, step = 500) { for (let t = 0; t < ms; t += step) { r.clock.advance(step); r.flush() } }
const wire = (r: Rig, m?: string): Envelope[] => r.log.filter((e) => e.type === 'x:shared' && (m === undefined || (e.body as { m: string }).m === m))
const canon = (s: Shared) => JSON.stringify(s.snapshot())
const kinds = (r: Rig) => wire(r).map((e) => (e.body as { m: string }).m)

test('the basic API: set, get, has, keys, entries, size, delete', () => {
  const { docs: [a] } = room(['a'])
  assert.equal(a.s.synced, true)                                 // nobody else: nothing to wait for
  assert.equal(a.s.set('note/a1/text', 'hello'), true)
  assert.equal(a.s.set('note/a1/pos', { x: 1, y: [2, null] }), true)
  assert.equal(a.s.set('note/b2/text', null), true)              // null is a value
  assert.equal(a.s.set('title', 0), true)
  assert.equal(a.s.get('note/a1/text'), 'hello')
  assert.deepEqual(a.s.get('note/a1/pos'), { x: 1, y: [2, null] })
  assert.equal(a.s.get('note/b2/text'), null)
  assert.equal(a.s.has('note/b2/text'), true)
  assert.equal(a.s.has('nope'), false)
  assert.equal(a.s.get('nope'), undefined)
  assert.equal(a.s.size, 4)
  assert.deepEqual(a.s.keys(), ['note/a1/pos', 'note/a1/text', 'note/b2/text', 'title'])
  assert.deepEqual(a.s.keys('note/a1/'), ['note/a1/pos', 'note/a1/text'])
  assert.deepEqual(a.s.entries('note/b'), [['note/b2/text', null]])
  assert.equal(a.s.delete('note/a1/pos'), true)
  assert.equal(a.s.has('note/a1/pos'), false)
  assert.equal(a.s.size, 3)
  assert.equal(a.s.delete('never-there'), true)                  // nothing to delete: not an error, nothing sent
  assert.equal(a.s.snapshot().entries.length, 4)                 // the tombstone is kept
  const last = a.changes.at(-1)
  assert.deepEqual(last, { changes: [{ key: 'note/a1/pos', value: undefined, previous: { x: 1, y: [2, null] }, from: null }], local: true })
})

test('a value is stored as JSON: what is not JSON is refused, and later mutation of the source does not leak in', () => {
  const { docs: [a] } = room(['a'])
  const src = { list: [1] }
  assert.equal(a.s.set('k', src), true)
  src.list.push(2)
  assert.deepEqual(a.s.get('k'), { list: [1] })
  assert.equal(a.s.set('k', undefined), false)
  assert.equal(a.s.set('k', () => 1), false)
  const cyc: Record<string, unknown> = {}; cyc.self = cyc
  assert.equal(a.s.set('k', cyc), false)
  assert.equal(a.s.set('k', 10n), false)
  assert.deepEqual(a.s.get('k'), { list: [1] })
})

test('writes replicate both ways, with change events from the writer', () => {
  const { r, docs: [a, b] } = room(['a', 'b'])
  a.s.set('x', 1); b.s.set('y', 2)
  r.flush()
  for (const d of [a, b]) assert.deepEqual(d.s.entries(), [['x', 1], ['y', 2]])
  assert.deepEqual(b.changes.at(-1), { changes: [{ key: 'x', value: 1, previous: undefined, from: 'a' }], local: false })
  assert.equal(canon(a.s), canon(b.s))
})

test('last writer wins: the clock, then the counter, then the replica id', () => {
  const { r, docs: [a, b] } = room(['a', 'b'])
  // Same instant on both: the counters tie, the replica id decides ("b" > "a").
  a.s.set('k', 'from a'); b.s.set('k', 'from b')
  r.flush()
  assert.equal(a.s.get('k'), 'from b'); assert.equal(b.s.get('k'), 'from b')
  // A later write wins whoever makes it, even from the smaller id.
  r.clock.advance(5)
  a.s.set('k', 'later a')
  r.flush()
  assert.equal(b.s.get('k'), 'later a')
  // Two writes of one replica within the same millisecond: the counter orders them, in every delivery order.
  a.s.set('c', 1); a.s.set('c', 2)
  r.flush()
  assert.equal(b.s.get('c'), 2)
  const [first, second] = wire(r, 'w').slice(-2).map((e) => (e.body as { e: unknown[][] }).e[0])
  assert.deepEqual([first[2], second[2]], [1, 2])
  assert.equal(canon(a.s), canon(b.s))
})

test('the clock never goes backwards and jumps past every clock it sees', () => {
  const r = rig()
  const sa = screen(r, 'a'), sb = screen(r, 'b'); r.flush()
  let skew = 0
  const a = doc(r, 'a', {}, sa)
  const b = doc(r, 'b', { now: () => r.clock.now() + skew }, sb)
  r.flush()
  skew = 3000                                                    // b's clock is 3 s ahead
  b.s.set('k', 'b'); r.flush()
  assert.equal(a.s.get('k'), 'b')
  a.s.set('k', 'a')                                              // a's wall clock is behind what it has seen: still after it
  r.flush()
  assert.equal(b.s.get('k'), 'a')
  skew = -5000                                                   // b's clock goes back: its next write is still after its last
  b.s.set('k', 'b2'); r.flush()
  assert.equal(a.s.get('k'), 'b2')
  assert.equal(canon(a.s), canon(b.s))
})

test('clock tolerance: a write from too far in the future is dropped; one within it is accepted and cannot freeze the key', () => {
  const { r, docs: [a, b] } = room(['a', 'b'], {}, { maxDriftMs: 10_000 })
  const now = r.clock.now()
  raw(b.scr, 'x:shared', { d: 'board:1', m: 'w', e: [['k', now + 3_600_000, 0, 'zz', 'frozen?']] })
  r.flush()
  assert.equal(a.s.has('k'), false)
  assert.deepEqual(a.events.filter((e) => e.type === 'refused').map((e) => e.e), [{ from: 'b', reason: 'drift', key: 'k', count: 1 }])
  a.s.set('k', 'fine'); r.flush()                                // the key was never frozen
  assert.equal(b.s.get('k'), 'fine')
  raw(b.scr, 'x:shared', { d: 'board:1', m: 'w', e: [['j', now + 5000, 0, 'zz', 'ahead']] })
  r.flush()
  assert.equal(a.s.get('j'), 'ahead')                            // within the tolerance
  a.s.set('j', 'mine'); r.flush()                                // and my next write is after it
  assert.equal(a.s.get('j'), 'mine'); assert.equal(b.s.get('j'), 'mine')
  assert.equal(a.s.seed({ s: 1 }, now + 3_600_000), 0)          // a seed and a snapshot are held to it too
  assert.equal(a.s.load({ v: 1, entries: [['s', now + 3_600_000, 0, 'q', 1]] }), true)
  assert.equal(a.s.has('s'), false)
})

test('tombstones replicate, and a late older write does not bring the key back', () => {
  const { r, docs: [a, b] } = room(['a', 'b'])
  a.s.set('k', 'v'); r.flush()
  r.clock.advance(10)
  b.s.delete('k'); r.flush()
  assert.equal(a.s.has('k'), false)
  assert.deepEqual(a.changes.at(-1)?.changes, [{ key: 'k', value: undefined, previous: 'v', from: 'b' }])
  // A write older than the deletion arrives late (a delayed or duplicated message): nothing changes.
  raw(b.scr, 'x:shared', { d: 'board:1', m: 'w', e: [['k', r.clock.now() - 100, 0, 'a', 'old']] })
  r.flush()
  assert.equal(a.s.has('k'), false)
  assert.equal(canon(a.s), canon(b.s))
  r.clock.advance(10)
  a.s.set('k', 'again'); r.flush()                               // a newer write after the deletion does
  assert.equal(b.s.get('k'), 'again')
})

test('batch: one message, one change event, writes visible at once, and an error still sends what was done', () => {
  const { r, docs: [a, b] } = room(['a', 'b'])
  const before = wire(r, 'w').length
  const out = a.s.batch(() => {
    a.s.set('n/1', 'one'); a.s.set('n/2', 'two')
    assert.equal(a.s.get('n/1'), 'one')                          // visible inside
    a.s.batch(() => { a.s.set('n/3', 'three'); a.s.delete('n/1') })
    assert.equal(wire(r, 'w').length, before)                    // nothing sent yet
    return 7
  })
  assert.equal(out, 7)
  r.flush()
  assert.equal(wire(r, 'w').length - before, 1)                  // one message (to the only other screen)
  assert.deepEqual(b.s.entries(), [['n/2', 'two'], ['n/3', 'three']])
  assert.equal(a.changes.length, 1); assert.equal(b.changes.length, 1)
  assert.equal(a.changes[0].changes.length, 4)
  assert.equal((wire(r, 'w').at(-1)?.body as { e: unknown[] }).e.length, 4)
  assert.throws(() => a.s.batch(() => { a.s.set('z', 1); throw new Error('boom') }), /boom/)
  r.flush()
  assert.equal(b.s.get('z'), 1)
})

test('seed: the same saved copy on two replicas agrees, sends no state, and is idempotent', () => {
  const r = rig()
  const sa = screen(r, 'a'), sb = screen(r, 'b'); r.flush()
  const saved = { 'note/1': 'one', 'note/2': { t: 'two' } }
  const a = doc(r, 'a', {}, sa); const b = doc(r, 'b', {}, sb)
  r.flush(); settle(r, 1000)
  const start = wire(r).length
  assert.equal(a.s.seed(saved, 500), 2)
  assert.equal(b.s.seed(new Map(Object.entries(saved)), 500), 2)
  assert.equal(a.s.seed(Object.entries(saved), 500), 0)          // idempotent
  assert.equal(a.changes.at(-1)?.local, true)
  r.flush(); settle(r, 10_000)
  assert.equal(canon(a.s), canon(b.s))
  assert.deepEqual(wire(r).slice(start).filter((e) => ['w', 't', 'p'].includes((e.body as { m: string }).m)), [])   // no state moved
  assert.equal(a.s.get('note/1'), 'one')
})

test('seed: an older copy never undoes a live edit or a newer seed', () => {
  const { r, docs: [a, b] } = room(['a', 'b'])
  a.s.seed({ k: 'saved at 400', gone: 'x' }, 400)
  a.s.set('k', 'live'); a.s.delete('gone')                       // live edits at the clock's now (1000)
  assert.equal(a.s.seed({ k: 'saved at 200', gone: 'old', other: 'o' }, 200), 1)   // only the key nobody had
  assert.equal(a.s.get('k'), 'live'); assert.equal(a.s.has('gone'), false); assert.equal(a.s.get('other'), 'o')
  assert.equal(a.s.seed({ other: 'newer seed' }, 600), 1)
  assert.equal(a.s.seed({ other: 'older seed' }, 500), 0)
  assert.equal(a.s.get('other'), 'newer seed')
  r.flush(); settle(r, 10_000)
  assert.equal(canon(a.s), canon(b.s))                           // the repair carried the live edits and the seed to b
  assert.equal(b.s.get('k'), 'live')
  assert.equal(a.s.seed({ x: 1 }, Number.NaN), 0)
  assert.equal(a.s.seed(null as never, 500), 0)
})

test('snapshot and load: a plain JSON round trip, a merge that never replaces', () => {
  const { r, docs: [a, b] } = room(['a', 'b'])
  a.s.set('k1', { deep: [1, 2] }); a.s.set('k2', 'two'); a.s.delete('k2'); a.s.set('k3', null)
  r.flush()
  const snap = JSON.parse(JSON.stringify(a.s.snapshot()))
  assert.equal(snap.v, 1)
  assert.deepEqual(snap.entries.map((e: unknown[]) => e[0]), ['k1', 'k2', 'k3'])
  assert.equal(snap.entries[1].length, 4)                        // the tombstone has no value
  const r2 = rig()
  const c = doc(r2, 'c')
  assert.equal(c.s.load(snap), true)
  assert.equal(canon(c.s), canon(a.s))
  assert.deepEqual(c.changes[0].changes.map((x) => x.from), [null, null])
  assert.equal(c.s.load(snap), true)
  assert.equal(c.changes.length, 1)                              // nothing new the second time
  c.s.set('k1', 'newer here')
  c.s.load(snap)
  assert.equal(c.s.get('k1'), 'newer here')                      // merged, not replaced
  for (const bad of [null, 1, {}, { v: 2, entries: [] }, { v: 1 }, { v: 1, entries: 'x' }]) assert.equal(c.s.load(bad), false)
  assert.equal(c.s.load({ v: 1, entries: [['__proto__', 1, 0, 'x', 1], 5, ['ok', 1, 0, 'x', 1]] }), true)
  assert.equal(c.s.has('ok'), true); assert.equal(c.s.has('__proto__'), false)
  void b
})

test('limits and malformed input: refused on send, dropped on receive, nothing throws', () => {
  const { r, docs: [a, b] } = room(['a', 'b'])
  for (const key of ['', '__proto__', 'constructor', 'prototype', 'k'.repeat(SHARED_LIMITS.key + 1), 5 as never, null as never]) {
    assert.equal(a.s.set(key, 1), false, String(key))
    assert.equal(a.s.delete(key), false)
  }
  assert.equal(a.s.set('k'.repeat(SHARED_LIMITS.key), 1), true)
  assert.equal(a.s.set('big', 'x'.repeat(SHARED_LIMITS.value)), false)     // the JSON text is two quotes longer
  assert.equal(a.s.set('big', 'x'.repeat(SHARED_LIMITS.value - 2)), true)
  assert.equal(a.s.set('wide', 'é'.repeat(SHARED_LIMITS.value / 2)), false) // bytes, not characters
  r.flush()
  const sizeBefore = b.s.size
  const bad: unknown[] = [
    null, 1, 'x', [], {}, { d: 'board:1' }, { d: 'board:1', m: 'w' }, { d: 'board:1', m: 'w', e: 'x' },
    { d: 'board:1', m: 'w', e: [null, [], ['k'], ['k', 'x', 0, 'r', 1], ['k', 1, -1, 'r', 1], ['k', 1, 0, 5, 1], ['__proto__', 1, 0, 'r', 1], ['', 1, 0, 'r', 1], ['k', 1, 0, 'r', undefined, 'extra']] },
    { d: 'board:1', m: 'w', e: Array.from({ length: SHARED_LIMITS.entries + 1 }, (_, i) => [`k${i}`, 1, 0, 'r', i]) },
    { d: 'board:1', m: 'w', e: [['big', 1, 0, 'r', 'x'.repeat(SHARED_LIMITS.value)]] },
    { d: 'board:1', m: 'h', g: 'nope' }, { d: 'board:1', m: 'h', g: [1, 2] }, { d: 'board:1', m: 'q', id: 5 },
    { d: 'board:1', m: 't', e: [['t1', 1, 0, 'r', 1]], id: 'zz', i: 'x', n: -1 }, { d: 'board:1', m: '??' }, { d: 5, m: 'w' },
    { d: 'other', m: 'w', e: [['other-doc', 1, 0, 'r', 1]] },
  ]
  for (const body of bad) assert.doesNotThrow(() => { raw(a.scr, 'x:shared', body as never); r.flush() })
  assert.equal(b.s.has('other-doc'), false)
  assert.equal(b.s.size, sizeBefore + (b.s.has('t1') ? 1 : 0))    // a stray chunk's entries are merged (they are valid); nothing else
  for (const k of ['k', '__proto__', '']) assert.equal(b.s.get(k), k === 'k' ? undefined : undefined)
  assert.equal(({} as Record<string, unknown>).polluted, undefined)
})

test('the number of keys is limited, tombstones included', () => {
  const { docs: [a] } = room(['a'])
  const all: Record<string, number> = {}
  for (let i = 0; i < SHARED_LIMITS.keys; i++) all[`k${i}`] = i
  assert.equal(a.s.seed(all, 100), SHARED_LIMITS.keys)
  assert.equal(a.s.set('one more', 1), false)
  assert.equal(a.s.set('k5', 'replace is fine'), true)
  assert.equal(a.s.delete('k5'), true)
  assert.equal(a.s.set('one more', 1), false)                    // the tombstone still counts
  assert.equal(a.s.compact(a.s.snapshot().entries.length * 0 + 1e9), 1)
  assert.equal(a.s.set('one more', 1), true)
})

test('compact forgets old tombstones only', () => {
  const { r, docs: [a] } = room(['a'])
  a.s.set('x', 1); a.s.set('y', 2); a.s.delete('x')
  r.clock.advance(100)
  a.s.set('z', 3); a.s.delete('z')
  assert.equal(a.s.compact(r.clock.now() - 50), 1)               // x's tombstone (at 1000) goes, z's (at 1100) stays
  assert.deepEqual(a.s.snapshot().entries.map((e) => e[0]), ['y', 'z'])
  assert.equal(a.s.compact(Number.NaN), 0)
  // The digest follows: a replica that never had x agrees with it.
  const r2 = rig(); const c = doc(r2, 'c')
  c.s.load(a.s.snapshot())
  assert.equal(canon(c.s), canon(a.s))
})

test('late join: a newcomer asks ONE participant, gets the state in chunks, and is synced', () => {
  const { r, docs: [a, b] } = room(['a', 'b'], {}, { chunkBytes: 2048 })
  for (let i = 0; i < 300; i++) a.s.set(`note/${i}`, { text: 'x'.repeat(40), i })
  a.s.delete('note/7')
  r.flush()
  assert.equal(b.s.size, 299)
  const sc = screen(r, 'c'); r.flush()
  const start = wire(r).length
  const c = doc(r, 'c', { chunkBytes: 2048 }, sc)
  assert.equal(c.s.synced, false)
  r.flush()
  const sent = wire(r).slice(start)
  const asks = sent.filter((e) => (e.body as { m: string }).m === 'q')
  assert.equal(asks.length, 1)                                   // one source, not everybody
  const chunks = sent.filter((e) => (e.body as { m: string }).m === 't')
  assert.ok(chunks.length > 3, `chunks: ${chunks.length}`)
  assert.ok(new Set(chunks.map((e) => e.from)).size === 1 && chunks[0].from === asks[0].to)
  for (const e of chunks) assert.ok(JSON.stringify(e).length < 4096 + 1024)
  assert.equal(c.s.synced, true)
  assert.equal(c.events.filter((e) => e.type === 'synced').length, 1)
  assert.equal(canon(c.s), canon(a.s))
  assert.equal(c.s.has('note/7'), false)
  assert.ok(c.changes.every((x) => x.changes.every((y) => y.from === (asks[0].to as string))))
})

test('late join: a synced source is preferred to one that is still syncing', () => {
  const { r, docs: [a] } = room(['a'])
  a.s.set('k', 1)
  // b is created and left unsynced (its first messages are not delivered yet), then c arrives.
  const sb = screen(r, 'b'); r.flush()
  const b = doc(r, 'b', {}, sb)
  const sc = screen(r, 'c'); r.flush()
  const c = doc(r, 'c', {}, sc)
  r.flush(); settle(r, 3000)
  assert.equal(b.s.synced && c.s.synced, true)
  assert.equal(c.s.get('k'), 1)
  const asks = wire(r, 'q')
  assert.ok(asks.every((e) => e.to === 'a' || e.from === 'c' || e.from === 'b'))
  assert.equal(asks.filter((e) => e.from === 'c').length, 1)
})

test('writes that arrive while syncing are not lost, and neither are local ones', () => {
  const { r, docs: [a] } = room(['a'])
  a.s.set('old', 1)
  const sb = screen(r, 'b'); r.flush()
  const b = doc(r, 'b', {}, sb)
  b.s.set('mine', 'local while syncing')
  a.s.set('during', 2)                                           // reaches b before or after the chunks, in either order
  r.flush(); settle(r, 3000)
  assert.equal(b.s.synced, true)
  for (const d of [a, b]) assert.deepEqual(d.s.entries(), [['during', 2], ['mine', 'local while syncing'], ['old', 1]])
})

test('the source leaves before it answers: the next one is asked', () => {
  let mute = false
  const { r, docs: [a, b] } = room(['a', 'b'], { drop: (env) => mute && env.type === 'x:shared' && (env.body as { m: string }).m === 't' })
  a.s.set('k', 'v'); r.flush()
  const sc = screen(r, 'c'); r.flush()
  mute = true                                                    // the answers are lost on the way: the source is gone before it was heard
  const c = doc(r, 'c', {}, sc)
  r.flush()
  const first = wire(r, 'q').at(-1)?.to as string
  assert.ok(first === 'a' || first === 'b')
  assert.equal(c.s.synced, false)
  mute = false
  const gone = first === 'a' ? a : b, other = first === 'a' ? 'b' : 'a'
  gone.scr.p.destroy(); gone.scr.t.close()
  r.flush()
  assert.equal(wire(r, 'q').at(-1)?.to, other)                   // no waiting for the timeout
  assert.equal(c.s.synced, true)
  assert.equal(c.s.get('k'), 'v')
})

test('a source that does not answer: after the timeout the next one is asked', () => {
  let mute = false
  const { r, docs: [a, b] } = room(['a', 'b'], { drop: (env, to) => mute && env.type === 'x:shared' && (env.body as { m: string }).m === 'q' && to === 'a' })
  b.s.set('k', 'v'); r.flush()
  const sc = screen(r, 'c'); r.flush()
  mute = true
  const c = doc(r, 'c', {}, sc)
  r.flush()
  assert.equal(c.s.synced, false)
  settle(r, 3500)
  assert.equal(wire(r, 'q').filter((e) => e.from === 'c').map((e) => e.to).join(), 'a,b')
  assert.equal(c.s.synced, true)
  assert.equal(c.s.get('k'), 'v')
  void a
})

test('everybody else leaves while syncing: the newcomer ends up synced (nobody else is there)', () => {
  const { r, docs: [a] } = room(['a'])
  a.s.set('k', 1)
  const sb = screen(r, 'b'); r.flush()
  const b = doc(r, 'b', {}, sb)
  a.scr.p.destroy(); a.scr.t.close()
  r.flush(); settle(r, 4000)
  assert.equal(b.s.synced, true)
})

test('repair: a dropped write is brought back by the digests, and nothing else is sent when replicas agree', () => {
  let dropNext = false
  const { r, docs: [a, b, c] } = room(['a', 'b', 'c'], { drop: (env, to) => { const m = env.type === 'x:shared' && (env.body as { m: string }).m; if (dropNext && m === 'w' && to === 'c') { dropNext = false; return true } return false } })
  a.s.set('k', 'first'); r.flush()
  dropNext = true
  a.s.set('k', 'second'); a.s.set('j', 1)                        // the message to c with the first of these is lost
  r.flush()
  assert.notEqual(canon(c.s), canon(a.s))
  settle(r, 3000)
  assert.equal(canon(c.s), canon(a.s))
  assert.equal(canon(b.s), canon(a.s))
  settle(r, 20_000)
  const quiet = wire(r).length
  settle(r, 20_000)
  assert.equal(wire(r).length, quiet)                            // idle: no timers left sending anything
})

test('repair: a dropped delete, and a replica that lacks a key the others hold', () => {
  let drop = false
  const { r, docs: [a, b] } = room(['a', 'b'], { drop: (env) => drop && env.type === 'x:shared' && (env.body as { m: string }).m === 'w' })
  a.s.set('k', 1); r.flush()
  drop = true
  a.s.delete('k'); b.s.set('only-b', 1)
  r.flush()
  drop = false
  settle(r, 5000)
  assert.equal(canon(a.s), canon(b.s))
  assert.equal(a.s.has('k'), false); assert.equal(a.s.get('only-b'), 1)
})

test('repair: a loss that lasts longer than the two looks of a burst still heals, then the replicas fall silent', () => {
  let dropping = false
  const { r, docs: [a, b, c] } = room(['a', 'b', 'c'], { drop: (env, to) => dropping && env.type === 'x:shared' && (to === 'c' || env.from === 'c') })
  a.s.set('k', 1); r.flush()
  dropping = true                                                // c hears nothing and nobody hears c, for a while
  a.s.set('k', 2); b.s.set('j', 'b'); c.s.set('only-c', true)
  r.flush()
  settle(r, 10_000)                                              // both looks of the burst (2 s, then 6 s later) are lost too
  assert.notEqual(canon(c.s), canon(a.s))
  dropping = false
  settle(r, 60_000)                                              // the later looks find the difference
  assert.equal(canon(c.s), canon(a.s)); assert.equal(canon(b.s), canon(a.s))
  assert.equal(a.s.get('only-c'), true); assert.equal(c.s.get('k'), 2); assert.equal(c.s.get('j'), 'b')
  settle(r, 600_000)
  const quiet = wire(r).length
  settle(r, 600_000)
  assert.equal(wire(r).length, quiet)                            // bounded: nothing is sent for ever
})

test('repair: the digest rate is bounded while there is activity', () => {
  const { r, docs: [a] } = room(['a', 'b'])
  const start = wire(r, 'h').length
  for (let i = 0; i < 200; i++) { a.s.set(`k${i}`, i); r.clock.advance(5) }
  r.flush()
  settle(r, 2000)
  assert.ok(wire(r, 'h').length - start <= 6, `digests: ${wire(r, 'h').length - start}`)
})

test('roles: the receivers enforce the sender\'s role; comment writes comment: keys only; observer nothing', () => {
  const { r, docs: [a, b] } = room(['a', 'b'])
  const owner = a, guest = b
  assert.equal(owner.scr.p.setRole('b', 'comment'), true); r.flush()
  assert.equal(guest.s.set('note/1', 'x'), false)                // the sender checks its own role
  assert.equal(guest.s.set('comment:1', 'nice'), true)
  assert.equal(guest.s.delete('comment:1'), true)
  guest.s.set('comment:2', 'kept')
  // A modified client skips its own check: the receiver decides.
  raw(guest.scr, 'x:shared', { d: 'board:1', m: 'w', e: [['note/1', r.clock.now() + 1, 0, 'b', 'sneaky'], ['comment:3', r.clock.now() + 1, 0, 'b', 'ok']] })
  r.flush()
  assert.equal(owner.s.has('note/1'), false)
  assert.equal(owner.s.get('comment:3'), 'ok'); assert.equal(owner.s.get('comment:2'), 'kept')
  assert.deepEqual(owner.events.filter((e) => e.type === 'refused').map((e) => e.e), [{ from: 'b', reason: 'role', key: 'note/1', count: 1 }])

  owner.scr.p.setRole('b', 'observer'); r.flush()
  assert.equal(guest.s.set('comment:4', 1), false)
  raw(guest.scr, 'x:shared', { d: 'board:1', m: 'w', e: [['comment:4', r.clock.now() + 1, 0, 'b', 'no']] })
  r.flush()
  assert.equal(owner.s.has('comment:4'), false)
  assert.equal(owner.events.filter((e) => e.type === 'refused').length, 2)
  assert.equal(guest.s.get('comment:2'), 'kept')                 // an observer still reads everything
  owner.s.set('after', 1); r.flush()
  assert.equal(guest.s.get('after'), 1)

  owner.scr.p.setRole('b', 'full'); r.flush()                    // the owner changes it: it applies from now on
  assert.equal(guest.s.set('note/1', 'allowed now'), true); r.flush()
  assert.equal(owner.s.get('note/1'), 'allowed now')
})

test('roles: canWrite replaces the default rule, on both sides', () => {
  const rule: SharedOptions['canWrite'] = (role, key) => role !== 'observer' && key.startsWith(role === 'full' ? '' : 'mine/')
  const { r, docs: [a, b] } = room(['a', 'b'], {}, { canWrite: rule })
  a.scr.p.setRole('b', 'comment'); r.flush()
  assert.equal(b.s.set('comment:1', 1), false)                   // the default rule would have allowed it
  assert.equal(b.s.set('mine/1', 1), true); r.flush()
  assert.equal(a.s.get('mine/1'), 1)
  raw(b.scr, 'x:shared', { d: 'board:1', m: 'w', e: [['comment:1', r.clock.now() + 1, 0, 'b', 1]] })
  r.flush()
  assert.equal(a.s.has('comment:1'), false)
  const bad = doc(r, 'z', { canWrite: () => { throw new Error('x') } }, screen(r, 'z'))
  const log = console.error; console.error = () => {}
  try { assert.equal(bad.s.set('k', 1), false) } finally { console.error = log }
})

test('roles: state transfer is accepted per key from a sender who may write it, never from one who may not', () => {
  const { r, docs: [a, b] } = room(['a', 'b'])
  a.scr.p.setRole('b', 'comment'); r.flush()
  const t = r.clock.now() + 1
  // A pushed state and a sync chunk from a comment-role participant: the comment: entries pass, the others are refused.
  raw(b.scr, 'x:shared', { d: 'board:1', m: 'p', e: [['comment:1', t, 0, 'x', 'c'], ['secret', t, 0, 'x', 's']] })
  raw(b.scr, 'x:shared', { d: 'board:1', m: 't', id: 'nobody', i: 0, n: 1, e: [['comment:2', t, 0, 'x', 'c2'], ['other', t, 0, 'x', 'o']] })
  r.flush()
  assert.deepEqual(a.s.keys(), ['comment:1', 'comment:2'])
  assert.deepEqual(a.events.filter((e) => e.type === 'refused').map((e) => (e.e as { key: string }).key), ['secret', 'other'])
  // An observer's state is refused whole; and an honest observer offers nothing (it may not write anything).
  a.scr.p.setRole('b', 'observer'); r.flush()
  raw(b.scr, 'x:shared', { d: 'board:1', m: 'p', e: [['comment:9', t, 0, 'x', 'c']] })
  r.flush()
  assert.equal(a.s.has('comment:9'), false)
  b.s.load({ v: 1, entries: [['local-only', 1, 0, 'x', 1]] })
  const before = wire(r, 'p').filter((e) => e.from === 'b').length    // the raw ones above
  b.s.set('x', 1)                                                // refused (observer): a digest round of b only says what it holds
  settle(r, 20_000)
  assert.equal(wire(r, 'p').filter((e) => e.from === 'b').length, before)   // b has a key a lacks but may not offer it
  assert.equal(a.s.has('local-only'), false)
})

test('a newcomer takes its state from a participant who may write, not from an observer', () => {
  const { r, docs: [a, b] } = room(['a', 'b'])
  a.s.set('k', 'v'); r.flush()
  a.scr.p.setRole('a', 'observer')                               // (the owner can give a role to anybody, itself included: the others see "a" as an observer)
  r.flush()
  const sc = screen(r, 'c'); r.flush()
  assert.equal(sc.p.get('a')?.role, 'observer')
  const c = doc(r, 'c', {}, sc)
  r.flush(); settle(r, 1000)
  assert.equal(wire(r, 'q').at(-1)?.to, 'b')                     // b is a writer in c's eyes
  assert.equal(c.s.get('k'), 'v')
  void b
})

test('two documents on one presence do not see each other, and both follow the presence', () => {
  const r = rig()
  const sa = screen(r, 'a'), sb = screen(r, 'b'); r.flush()
  const a1 = createShared({ presence: sa.p, name: 'board:1', replica: 'a' }), a2 = createShared({ presence: sa.p, name: 'board:2', replica: 'a' })
  const b1 = createShared({ presence: sb.p, name: 'board:1', replica: 'b' }), b2 = createShared({ presence: sb.p, name: 'board:2', replica: 'b' })
  r.flush()
  a1.set('k', 'one'); a2.set('k', 'two'); r.flush()
  assert.equal(b1.get('k'), 'one'); assert.equal(b2.get('k'), 'two')
  b2.delete('k'); r.flush()
  assert.equal(a1.get('k'), 'one'); assert.equal(a2.has('k'), false)
  a1.destroy()
  a2.set('k2', 1); r.flush()
  assert.equal(b2.get('k2'), 1)                                  // destroying one leaves the other
  sa.p.destroy()
  assert.equal(a2.set('k3', 1), false)                           // a destroyed presence takes its documents down
  assert.equal(a2.get('k2'), 1)                                  // still readable
})

test('destroy: nothing is sent or scheduled afterwards, and a destroyed presence takes its documents down', () => {
  const { r, docs: [a, b] } = room(['a', 'b'])
  a.s.set('k', 1); r.flush()
  const timersBefore = r.clock.size
  assert.ok(timersBefore >= 1)                                   // a repair round is waiting
  a.s.destroy(); a.s.destroy()
  const n = wire(r).length
  assert.equal(a.s.set('x', 1), false)
  assert.equal(a.s.delete('k'), false)
  assert.equal(a.s.seed({ y: 1 }, 5), 0)
  assert.equal(a.s.get('k'), 1)                                  // still readable
  b.s.set('from b', 1); r.flush(); settle(r, 20_000)
  assert.equal(a.s.has('from b'), false)                         // no longer subscribed
  assert.equal(wire(r).filter((e) => e.from === 'a').length, wire(r).slice(0, n).filter((e) => e.from === 'a').length)
  b.scr.p.destroy()                                              // the presence ends: the document's timers go
  assert.equal(r.clock.size, 0)
  assert.equal(b.s.set('z', 1), false)
})

test('events: a listener that throws does not stop the others; unsubscribe works', () => {
  const { r, docs: [a, b] } = room(['a', 'b'])
  const log = console.error; console.error = () => {}
  let seen = 0
  try {
    b.s.on('change', () => { throw new Error('listener') })
    const off = b.s.on('change', () => { seen++ })
    a.s.set('k', 1); r.flush()
    off()
    a.s.set('k', 2); r.flush()
  } finally { console.error = log }
  assert.equal(seen, 1)
  assert.equal(b.s.get('k'), 2)
})

test('a participant that is not in this document (another name) is not asked and does not block synced', () => {
  const r = rig()
  const sa = screen(r, 'a'), sb = screen(r, 'b'); r.flush()
  createShared({ presence: sa.p, name: 'other-doc', replica: 'a' })
  const b = createShared({ presence: sb.p, name: 'board:1', replica: 'b' })
  assert.equal(b.synced, false)                                  // somebody is there; wait for an answer
  r.flush(); settle(r, 3500)
  assert.equal(b.synced, true)                                   // nobody holds this one
})
