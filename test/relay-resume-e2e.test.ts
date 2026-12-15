// End to end over the real HTTP relay: a screen whose stream drops for a moment comes back as the same screen.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHandoff } from '../src/handoff/core.ts'
import { createPresence } from '../src/presence/core.ts'
import type { Presence } from '../src/presence/core.ts'
import type { EventSourceLike } from '../src/transport/relay.ts'
import { TestEventSource, setup, teardown, until } from './relay-fixtures.ts'

const withCleanup = (name: string, fn: () => Promise<void>) => test(name, async () => { try { await fn() } finally { await teardown() } })

/**
 * A stream we can cut, and keep down: while `hold()` is on, a new connection of this screen waits (the network is gone),
 * so the gap lasts as long as the test needs it. `release()` lets the waiting attempt through.
 */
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
  return {
    Source,
    /** The network goes: the stream is cut and nothing connects until `release()`. */
    cut() { held = true; inner?.drop() },
    release() { held = false; for (const go of waiting.splice(0)) go() },
  }
}

const ids = (xs: readonly { id: string }[]) => xs.map((p) => p.id).sort()

withCleanup('resume e2e: a bridge between two accounts survives a dropped stream, and what was sent in the gap arrives', async () => {
  const { join, relay } = await setup()
  const net = flaky()
  const a = join('u1', 'A', { EventSource: net.Source })
  const b = join('u2', 'B')
  await until(() => a.status === 'open' && b.status === 'open', 'open')
  const offer = await a.bridge.offer()
  assert.ok(offer.ok)
  await b.bridge.join(offer.ok ? offer.code : '')
  await until(() => a.bridge.requests().length === 1, 'request')
  await a.bridge.accept(a.bridge.requests()[0].id)
  await until(() => a.bridge.open().length === 1 && b.bridge.open().length === 1, 'bridged')
  const aId = a.self.id
  const events: string[] = []
  for (const [who, t] of [['a', a], ['b', b]] as const) for (const ty of ['opened', 'closed', 'expired', 'declined', 'request'] as const) t.bridge.on(ty, (e) => events.push(`${who}:${e.type}`))
  const bPeers: string[][] = []
  b.onPeers((p) => bPeers.push(ids(p)))
  const aStatus: string[] = []
  a.onStatus((s) => aStatus.push(s))

  net.cut()
  await until(() => relay.core.stats().detached === 1, 'detached')
  assert.equal(a.status, 'connecting')
  assert.equal(a.bridge.open().length, 1)                              // a keeps its view too
  assert.deepEqual(b.bridge.open().map((p) => p.id), [aId])            // b sees nothing
  const got: number[] = []
  a.on('app:chat', (m) => got.push(m.body as number))
  assert.equal(b.send({ channel: 'app:chat', type: 'say', to: aId, body: 1 }), true)
  assert.equal(b.send({ channel: 'app:chat', type: 'say', to: aId, body: 2 }), true)
  await until(() => relay.core.stats().detached === 1 && got.length === 0, 'still down')
  net.release()
  await until(() => a.status === 'open' && got.length === 2, 'back, with the gap')
  assert.deepEqual(got, [1, 2])
  assert.equal(a.self.id, aId)
  assert.deepEqual(a.bridge.open().map((p) => p.name), ['B'])
  assert.deepEqual(events, [])                                         // no closed, no opened, on either side
  assert.deepEqual(bPeers, [])                                         // b's list never changed
  assert.deepEqual(aStatus, ['connecting', 'open'])
  assert.equal(relay.core.stats().detached, 0)
  // And the bridge still carries traffic both ways.
  const back: number[] = []
  b.on('app:chat', (m) => back.push(m.body as number))
  a.send({ channel: 'app:chat', type: 'say', to: b.self.id, body: 3 })
  await until(() => back.length === 1, 'a to b after the resume')
})

withCleanup('resume e2e: a handoff offered while the target is down completes after it is back', async () => {
  const { join, relay } = await setup()
  const net = flaky()
  const mac = join('u1', 'Mac')
  const phone = join('u1', 'Phone', { EventSource: net.Source })
  const state = { mac: { title: 'Bench' } as { title: string } | null, phone: null as { title: string } | null, macClosed: 0 }
  const hm = createHandoff({ transport: mac })
  hm.register({}, { kind: 'doc', serialize: () => state.mac, hydrate: (c) => { state.mac = c as { title: string } }, close: () => { state.mac = null; state.macClosed++ } })
  const hp = createHandoff({ transport: phone })
  hp.register({}, { kind: 'doc', serialize: () => state.phone, hydrate: (c) => { state.phone = c as { title: string } } })
  await until(() => hm.targets().length === 1 && hp.targets().length === 1, 'targets')
  const phoneId = phone.self.id
  net.cut()
  await until(() => relay.core.stats().detached === 1, 'detached')
  assert.deepEqual(hm.targets().map((t) => t.id), [phoneId])           // still a target
  const sent = hm.send(phoneId)                                        // goes into the queue of the relay
  await until(() => relay.core.stats().detached === 1 && state.phone === null, 'waiting')
  assert.equal(state.mac?.title, 'Bench')                              // the source lets go only once the target confirmed
  net.release()
  const r = await sent
  assert.equal(r.ok, true)
  assert.deepEqual(state.phone, { title: 'Bench' })
  assert.equal(state.mac, null)
  assert.equal(state.macClosed, 1)
  assert.equal(phone.self.id, phoneId)
})

function party(t: Parameters<typeof createPresence>[0]['transport'], extra: { owner?: boolean; role?: 'full' | 'comment' | 'observer' } = {}): Presence {
  return createPresence({ transport: t, ...extra })
}

withCleanup('resume e2e: presence keeps its participants, the roles an owner gave, and whom it follows, across a dropped stream', async () => {
  const { join, relay } = await setup()
  const net = flaky()
  const owner = join('u1', 'Owner')
  const guest = join('u1', 'Guest', { EventSource: net.Source })
  const viewer = join('u1', 'Viewer')
  const po = party(owner)
  const pg = party(guest, { owner: false, role: 'observer' })
  const pv = party(viewer, { owner: false })
  await until(() => [po, pg, pv].every((p) => p.participants().length === 3), 'all see all')
  assert.equal(po.setRole(guest.self.id, 'comment'), true)
  await until(() => pg.self.role === 'comment' && pv.get(guest.self.id)?.role === 'comment', 'role given')
  pv.follow(guest.self.id)
  assert.equal(pv.self.following, guest.self.id)
  await until(() => po.get(viewer.self.id)?.following === guest.self.id, 'follow seen')
  const guestId = guest.self.id
  const ownerList = po.participants(), viewerList = pv.participants()
  const events: string[] = []
  for (const p of [po, pv]) p.on('participants', () => events.push('participants'))
  for (const p of [po, pv, pg]) p.on('follow', () => events.push('follow'))
  pg.on('role', () => events.push('role'))
  pg.on('participants', () => events.push('g:participants'))

  net.cut()
  await until(() => relay.core.stats().detached === 1, 'detached')
  assert.equal(po.participants(), ownerList)                           // the same array: nothing changed
  assert.equal(pv.participants(), viewerList)
  net.release()
  await until(() => guest.status === 'open', 'back')
  // Something that crosses after the resume proves the stream is live and shows nothing was duplicated or lost.
  const ops: string[] = []
  po.on('op', (e) => ops.push(e.type))
  assert.equal(pg.op('comment:add'), true)
  await until(() => ops.length === 1, 'op after the resume')
  assert.equal(guest.self.id, guestId)
  assert.deepEqual(events, [])
  assert.equal(po.participants(), ownerList)
  assert.equal(pg.self.role, 'comment')                                // the role the owner gave is kept
  assert.equal(pv.get(guestId)?.role, 'comment')
  assert.equal(pv.self.following, guestId)
  assert.deepEqual(pg.participants().map((p) => p.role).sort(), ['comment', 'full', 'observer'])
  assert.equal(pg.participants().length, 3)
  for (const p of [po, pg, pv]) p.destroy()
})

withCleanup('resume e2e: after the grace period everything is as it always was (the others are told, the bridge ends with left)', async () => {
  const { join, relay } = await setup({ resumeMs: 150, heartbeatMs: 0 })
  const net = flaky()
  const a = join('u1', 'A', { EventSource: net.Source })
  const a2 = join('u1', 'A2')
  const b = join('u2', 'B')
  await until(() => a.status === 'open' && a2.status === 'open' && b.status === 'open' && a.peers().length === 1, 'open')
  const offer = await a.bridge.offer()
  await b.bridge.join(offer.ok ? offer.code : '')
  await until(() => a.bridge.requests().length === 1, 'request')
  await a.bridge.accept(a.bridge.requests()[0].id)
  await until(() => b.bridge.open().length === 1, 'bridged')
  const aId = a.self.id
  const closed: string[] = []
  b.bridge.on('closed', (e) => closed.push(e.reason))
  a.bridge.on('closed', (e) => closed.push(`a:${e.reason}`))
  net.cut()
  await until(() => relay.core.stats().detached === 1, 'detached')
  await until(() => relay.core.stats().detached === 0 && b.bridge.open().length === 0, 'grace over')
  assert.deepEqual(a2.peers().map((p) => p.id), [])                    // a2 was told that A left
  assert.ok(closed.includes('left'))
  net.release()
  await until(() => a.status === 'open' && a.bridge.open().length === 0 && a.peers().length === 1, 'back as a new screen')
  assert.notEqual(a.self.id, aId)
  assert.deepEqual(closed.sort(), ['a:left', 'left'])                  // a learned it too, when it saw it was not resumed
  assert.deepEqual(b.bridge.open(), [])
})
