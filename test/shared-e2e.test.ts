// End to end over the real HTTP relay: a shared document edited from several screens. Concurrent edits converge, a late
// joiner gets the state, a guest of another account over a bridge is held to its role, a stream that is cut and resumes
// loses nothing, and a screen that comes back after the grace period re-syncs. No sleeps as synchronisation: `until`.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createPresence } from '../src/presence/core.ts'
import type { Presence, PresenceOptions } from '../src/presence/core.ts'
import { createShared } from '../src/presence/shared.ts'
import type { Shared, SharedEvents } from '../src/presence/shared.ts'
import type { EventSourceLike, RelayTransport } from '../src/transport/relay.ts'
import { TestEventSource, setup, teardown, until } from './relay-fixtures.ts'

const withCleanup = (name: string, fn: () => Promise<void>) => test(name, async () => { try { await fn() } finally { await teardown() } })

/** A stream we can cut, and keep down (the same idea as in relay-resume-e2e.test.ts). */
function flaky() {
  let held = false
  let inner: TestEventSource | undefined
  const waiting: (() => void)[] = []
  class Source implements EventSourceLike {
    onerror: ((ev: unknown) => void) | null = null
    private fns: [string, (ev: { data?: string }) => void][] = []
    private done = false
    constructor(url: string) {
      const go = () => {
        if (this.done) return
        const es = new TestEventSource(url)
        inner = es
        for (const [t, fn] of this.fns) es.addEventListener(t, fn)
        es.onerror = (ev) => this.onerror?.(ev)
      }
      if (held) waiting.push(go); else go()
    }
    addEventListener(type: string, fn: (ev: { data?: string }) => void): void { this.fns.push([type, fn]); inner?.addEventListener(type, fn) }
    close(): void { this.done = true; inner?.close() }
  }
  return { Source, cut() { held = true; inner?.drop() }, release() { held = false; for (const go of waiting.splice(0)) go() } }
}

function screen(transport: RelayTransport, extra: Partial<PresenceOptions> = {}) {
  const presence: Presence = createPresence({ transport, cursorHz: 1000, ...extra })
  // Short timers keep the test fast; their values are covered by the unit tests.
  const shared: Shared = createShared({ presence, name: 'board:42', repairMs: 40, syncTimeoutMs: 500 })
  const log: SharedEvents['synced'][] = [], refused: SharedEvents['refused'][] = []
  shared.on('synced', (e) => log.push(e)); shared.on('refused', (e) => refused.push(e))
  return { transport, presence, shared, synced: log, refused }
}
type Screen = ReturnType<typeof screen>
const canon = (s: Screen) => JSON.stringify(s.shared.snapshot())
const same = (list: Screen[]) => list.every((s) => canon(s) === canon(list[0]))
const sees = (list: Screen[], n: number) => list.every((s) => s.presence.participants().length === n)
const idOf = (s: Screen) => s.transport.self.id

withCleanup('shared over the relay: three screens edit at once and converge; a late joiner gets the state', async () => {
  const env = await setup()
  const [a, b, c] = ['A', 'B', 'C'].map((n) => screen(env.join('alice', `Screen ${n}`)))
  await until(() => sees([a, b, c], 3), 'participants')
  await until(() => [a, b, c].every((s) => s.shared.synced), 'synced')
  // Everybody writes, the same keys included, without waiting for anybody.
  for (let i = 0; i < 30; i++) {
    a.shared.set(`note/${i}/text`, `a${i}`)
    b.shared.set(`note/${i}/text`, `b${i}`)
    c.shared.set(`note/${i % 10}/pos`, { x: i, y: i })
  }
  await until(() => same([a, b, c]) && a.shared.size === 40, 'converged')
  b.shared.batch(() => { for (let i = 0; i < 5; i++) b.shared.delete(`note/${i}/pos`) })
  await until(() => same([a, b, c]) && a.shared.size === 35, 'settled')
  const first = a.shared.get('note/3/text')
  assert.ok(first === 'a3' || first === 'b3')                    // one of the concurrent writes won, the same everywhere
  assert.equal(b.shared.get('note/3/text'), first); assert.equal(c.shared.get('note/3/text'), first)
  assert.equal(a.shared.has('note/2/pos'), false)

  a.shared.delete('note/29/text')
  const d = screen(env.join('alice', 'Screen D'))
  await until(() => d.shared.synced && d.shared.size > 0, 'late joiner synced')
  await until(() => same([a, b, c, d]), 'late joiner equal')
  assert.equal(d.shared.has('note/29/text'), false)
  // And it can write: everybody gets it.
  d.shared.set('from-d', 1)
  await until(() => [a, b, c].every((s) => s.shared.get('from-d') === 1), 'd writes')
  for (const s of [a, b, c, d]) s.presence.destroy()
})

withCleanup('shared over a bridge: an observer guest reads everything and is refused; once the owner raises its role, its writes arrive', async () => {
  const env = await setup()
  const owner = screen(env.join('alice', 'Owner Mac'), { guestRole: 'observer', audience: (p) => p.kind === 'own' || p.name === 'Guest Phone' })
  owner.shared.set('note/1', 'secret plan'); owner.shared.set('comment:1', 'first')
  const guestT = env.join('bob', 'Guest Phone')
  await until(() => owner.transport.status === 'open' && guestT.status === 'open', 'open')
  const guest = screen(guestT, { owner: false, trust: (p) => p.kind === 'own' || p.name === 'Owner Mac', audience: (p) => p.kind === 'own' || p.name === 'Owner Mac' })
  const offer = await owner.transport.bridge.offer()
  assert.ok(offer.ok)
  await guestT.bridge.join(offer.ok ? offer.code : '')
  await until(() => owner.transport.bridge.requests().length === 1, 'request')
  await owner.transport.bridge.accept(owner.transport.bridge.requests()[0].id)
  await until(() => sees([owner, guest], 2), 'they see each other')
  assert.equal(guest.presence.self.role, 'observer')
  assert.equal(guest.presence.get(idOf(owner))?.role, 'full')    // the guest trusts the owner's claim

  await until(() => guest.shared.synced && guest.shared.size === 2, 'the guest reads everything')
  assert.equal(guest.shared.get('note/1'), 'secret plan')
  owner.shared.set('note/2', 'live')
  await until(() => guest.shared.get('note/2') === 'live', 'and live edits')

  assert.equal(guest.shared.set('note/3', 'mine'), false)        // refused here
  // A modified guest skips its own check: the owner's side refuses.
  guestT.send({ channel: 'presence', type: 'x:shared', body: { d: 'board:42', m: 'w', e: [['note/3', Date.now(), 0, 'rogue', 'mine']] } })
  await until(() => owner.refused.length === 1, 'refused at the owner')
  assert.deepEqual(owner.refused[0], { from: idOf(guest), reason: 'role', key: 'note/3', count: 1 })
  assert.equal(owner.shared.has('note/3'), false)

  assert.equal(owner.presence.setRole(idOf(guest), 'comment'), true)
  await until(() => guest.presence.self.role === 'comment', 'comment role')
  assert.equal(guest.shared.set('note/3', 'still no'), false)
  assert.equal(guest.shared.set('comment:2', 'a comment'), true)
  await until(() => owner.shared.get('comment:2') === 'a comment', 'a comment arrives')

  assert.equal(owner.presence.setRole(idOf(guest), 'full'), true)
  await until(() => guest.presence.self.role === 'full', 'full role')
  assert.equal(guest.shared.set('note/3', 'now yes'), true)
  await until(() => owner.shared.get('note/3') === 'now yes', 'the write arrives')
  await until(() => same([owner, guest]), 'equal')
  for (const s of [owner, guest]) s.presence.destroy()
})

withCleanup('shared over the relay: a screen whose stream is cut and resumes loses nothing', async () => {
  const env = await setup()
  const net = flaky()
  const a = screen(env.join('alice', 'A'))
  const b = screen(env.join('alice', 'B', { EventSource: net.Source }))
  await until(() => sees([a, b], 2) && a.shared.synced && b.shared.synced, 'ready')
  a.shared.set('before', 1)
  await until(() => b.shared.get('before') === 1, 'before')
  const bId = idOf(b), syncs = b.synced.length
  net.cut()
  await until(() => env.relay.core.stats().detached === 1, 'detached')
  for (let i = 0; i < 20; i++) a.shared.set(`gap/${i}`, i)
  a.shared.delete('before')
  net.release()
  await until(() => b.transport.status === 'open' && b.shared.size === 20 && !b.shared.has('before'), 'everything from the gap arrived')
  assert.equal(idOf(b), bId)                                     // the same screen: nothing was re-synced
  assert.equal(b.synced.length, syncs)
  b.shared.set('after', 2)
  await until(() => a.shared.get('after') === 2 && same([a, b]), 'and it writes again')
  for (const s of [a, b]) s.presence.destroy()
})

withCleanup('shared over the relay: a screen that comes back after the grace period is a new screen and re-syncs', async () => {
  const env = await setup({ resumeMs: 150, heartbeatMs: 0 })
  const net = flaky()
  const a = screen(env.join('alice', 'A', { EventSource: net.Source }))
  const b = screen(env.join('alice', 'B'))
  await until(() => sees([a, b], 2) && a.shared.synced && b.shared.synced, 'ready')
  a.shared.set('shared-before', 1)
  await until(() => b.shared.get('shared-before') === 1, 'before')
  const aId = idOf(a), syncs = a.synced.length
  net.cut()
  await until(() => env.relay.core.stats().detached === 1, 'detached')
  await until(() => env.relay.core.stats().detached === 0 && b.presence.participants().length === 1, 'grace over, B is alone')
  b.shared.set('while-away', 'b wrote')                          // nobody to tell
  a.shared.set('offline-edit', 'a wrote')                        // A is cut off too: kept here only
  net.release()
  await until(() => a.transport.status === 'open' && idOf(a) !== aId && sees([a, b], 2), 'back as a new screen')
  await until(() => a.synced.length === syncs + 1, 'synced again')
  await until(() => same([a, b]) && a.shared.get('while-away') === 'b wrote' && b.shared.get('offline-edit') === 'a wrote', 'both ways')
  assert.equal(a.shared.synced, true)
  for (const s of [a, b]) s.presence.destroy()
})
