// Convergence as a property: replicas on a network that reorders, duplicates and (for a while) drops messages, doing
// random set / delete / batch / seed / load, end with identical documents, clocks and tombstones included. The network and
// the presence are fakes with a seeded generator, so a failing seed replays exactly.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createShared } from '../src/presence/shared.ts'
import type { Shared } from '../src/presence/shared.ts'
import type { ExtensionMessage, Participant, Presence } from '../src/presence/core.ts'
import { fakeClock } from './presence-fixtures.ts'

/** mulberry32 */
function prng(seed: number) {
  let a = seed >>> 0
  const next = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
  return { next, int: (n: number) => Math.floor(next() * n), pick: <T>(xs: readonly T[]): T => xs[Math.floor(next() * xs.length)] }
}

interface Item { to: string; from: string; body: Record<string, unknown> }
function network(rnd: ReturnType<typeof prng>) {
  const queue: Item[] = []
  const handlers = new Map<string, (m: ExtensionMessage) => void>()
  const ids: string[] = []
  const faults = { drop: 0, dup: 0 }
  const stats = { sent: 0, dropped: 0 }
  const clock = fakeClock(10_000)
  const presenceOf = (id: string): Presence => {
    const part = (pid: string): Participant => ({ id: pid, name: pid, color: '#000', role: 'full', owner: true, self: pid === id, cursor: null, following: null, kind: 'own' })
    const p = {
      get self() { return part(id) },
      participants: () => [part(id), ...ids.filter((x) => x !== id).map(part)],
      get: (pid: string) => (ids.includes(pid) ? part(pid) : undefined),
      on: () => () => {},
      extend(_type: string, fn: (m: ExtensionMessage) => void) {
        handlers.set(id, fn)
        return {
          send(body: Record<string, unknown>, to?: string) {
            for (const dest of to === undefined ? ids.filter((x) => x !== id) : [to]) {
              stats.sent++
              if (rnd.next() < faults.drop) { stats.dropped++; continue }
              const item = { to: dest, from: id, body: JSON.parse(JSON.stringify(body)) as Record<string, unknown> }
              queue.push(item)
              if (rnd.next() < faults.dup) queue.push({ ...item, body: JSON.parse(JSON.stringify(body)) as Record<string, unknown> })
            }
            return true
          },
          off: () => { handlers.delete(id) },
          now: clock.now, setTimer: clock.setTimer, clearTimer: clock.clearTimer,
        }
      },
    }
    return p as unknown as Presence
  }
  /** Delivers `n` messages in random order (all of them when n is Infinity). */
  const deliver = (n: number) => {
    for (let i = 0; i < n && queue.length > 0; i++) {
      const [item] = queue.splice(rnd.int(queue.length), 1)
      handlers.get(item.to)?.({ from: item.from, role: 'full', body: item.body })
    }
  }
  return { ids, presenceOf, deliver, faults, clock, stats, queue }
}

const canon = (s: Shared) => JSON.stringify(s.snapshot())
const KEYS = ['a', 'b', 'c/1', 'c/2', 'd', 'comment:1']

function scenario(seed: number, { drops }: { drops: boolean }) {
  const rnd = prng(seed)
  const net = network(rnd)
  const n = 2 + rnd.int(3)
  for (let i = 0; i < n; i++) net.ids.push(`p${i}`)
  const skews = net.ids.map(() => rnd.int(40))
  const docs = net.ids.map((id, i) => createShared({ presence: net.presenceOf(id), name: 'doc', replica: `r${i}`, now: () => net.clock.now() + skews[i], setTimer: net.clock.setTimer, clearTimer: net.clock.clearTimer }))
  // Everybody finds everybody, over a reliable network.
  for (let t = 0; t < 12; t++) { net.deliver(Infinity); net.clock.advance(100) }
  net.faults.dup = 0.2
  if (drops) net.faults.drop = 0.25
  const value = () => rnd.pick([rnd.int(5), `s${rnd.int(5)}`, null, { x: rnd.int(3) }, [rnd.int(2)], true])
  const oneOp = (d: Shared) => {
    const r = rnd.next()
    if (r < 0.6) d.set(rnd.pick(KEYS), value())
    else if (r < 0.85) d.delete(rnd.pick(KEYS))
    else if (r < 0.95) d.seed({ [rnd.pick(KEYS)]: value() }, net.clock.now() - 500 + rnd.int(200))
    else d.load({ v: 1, entries: [[rnd.pick(KEYS), net.clock.now() - 300, rnd.int(3), 'saved', value()]] })
  }
  const steps = 30 + rnd.int(50)
  for (let i = 0; i < steps; i++) {
    const d = rnd.pick(docs)
    if (rnd.next() < 0.2) d.batch(() => { for (let k = 0; k < 2 + rnd.int(3); k++) oneOp(d) })
    else oneOp(d)
    net.deliver(rnd.int(4))
    net.clock.advance(rnd.int(4))                                 // short: the repair timers (seconds) have not fired yet
  }
  net.faults.drop = 0
  net.deliver(Infinity)
  const settled = docs.every((d) => canon(d) === canon(docs[0]))
  // Whatever was lost is repaired by the digests, with duplication and reordering still on.
  for (let t = 0; t < 40; t++) { net.clock.advance(1000); net.deliver(Infinity) }
  return { docs, net, settled }
}

test('convergence: random writes, reordered and duplicated delivery, no loss: equal at once, nothing to repair', () => {
  for (let seed = 1; seed <= 150; seed++) {
    const { docs } = scenario(seed, { drops: false })
    const [first, ...rest] = docs
    for (const d of rest) assert.equal(canon(d), canon(first), `seed ${seed}`)
  }
})

test('convergence: with dropped messages, the digests repair every replica', () => {
  let unsettled = 0
  for (let seed = 1; seed <= 300; seed++) {
    const { docs, net, settled } = scenario(seed, { drops: true })
    if (!settled) unsettled++
    const [first, ...rest] = docs
    for (const d of rest) assert.equal(canon(d), canon(first), `seed ${seed}`)
    assert.equal(first.size, first.snapshot().entries.filter((e) => e.length === 5).length, `seed ${seed}`)
    assert.equal(net.queue.length, 0)
  }
  assert.ok(unsettled > 30, `the drops did diverge the replicas before the repair (${unsettled} of 300)`)   // the test would be vacuous otherwise
})

test('convergence: the same seed replays the same run', () => {
  const run = () => canon(scenario(42, { drops: true }).docs[0])
  assert.equal(run(), run())
})

test('convergence: after the repair, an idle network stays idle (no timer keeps talking)', () => {
  const { net } = scenario(7, { drops: true })
  const sent = net.stats.sent
  for (let t = 0; t < 30; t++) { net.clock.advance(5000); net.deliver(Infinity) }
  assert.equal(net.stats.sent, sent)
  assert.equal(net.clock.size, 0)
})
