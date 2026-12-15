// The audience of a presence session (memory hub): who is let in, what is sent only to them, what is ignored from anybody
// else, and how the audience changes later (`refresh()`). The shared document built on it honours it.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createShared } from '../src/presence/shared.ts'
import type { Shared } from '../src/presence/shared.ts'
import { createSimulation } from '../src/presence/simulate.ts'
import type { Envelope, Peer } from '../src/transport/types.ts'
import { rig, screen, of, raw } from './presence-fixtures.ts'
import type { Rig, Screen } from './presence-fixtures.ts'

/** What a screen's transport receives on the presence channel (the listener is added as the screen is made). */
const listen = (s: Screen) => { const got: Envelope[] = []; s.t.on('presence', (e) => got.push(e)); return got }
const settle = (r: Rig, ms = 3000, step = 500) => { for (let t = 0; t < ms; t += step) { r.clock.advance(step); r.flush() } }

/** A host (account h) and a bridged screen (account g), the same session, bridge open, nobody invited. */
function pair(hostOpts: Parameters<typeof screen>[2] = {}, guestOpts: Parameters<typeof screen>[2] = {}) {
  const r = rig()
  const host = screen(r, 'host', { account: 'h', ...hostOpts })
  const guest = screen(r, 'guest', { account: 'g', ...guestOpts })
  const toGuest = listen(guest), toHost = listen(host)
  r.hub.bridge('host', 'guest'); r.flush()
  return { r, host, guest, toGuest, toHost }
}

test('audience (default): a bridged screen of the same session is not a participant and receives no presence message at all', () => {
  const { r, host, guest, toGuest } = pair()
  host.p.cursor({ x: 0.1, y: 0.2 }); host.p.view({ cam: 1 }); host.p.update({ name: 'Renamed' })
  assert.equal(host.p.op('draw', { n: 1 }), false)                         // nobody in the audience: nothing is sent
  host.p.extend('x:thing', () => {}).send({ a: 1 })
  settle(r)
  assert.deepEqual(host.p.participants().map((p) => p.id), ['host'])
  assert.deepEqual(guest.p.participants().map((p) => p.id), ['guest'])
  assert.equal(toGuest.length, 0)                                              // not even a hello
  assert.deepEqual(host.p.audience(), [])
  assert.ok(r.log.every((e) => e.to !== undefined), 'nothing on the presence channel is a broadcast')
  assert.equal(r.log.filter((e) => e.from === 'host').length, 0)
})

test('audience (default): what a bridged screen sends is ignored as if it had not arrived', () => {
  const { r, host, guest } = pair()
  const got: unknown[] = []
  host.p.extend('x:thing', (m) => got.push(m))
  const refusedBefore = of(host, 'refused').length, eventsBefore = host.events.length
  raw(guest, 'hello', { session: 'default', name: 'Intruder', role: 'full', owner: true, view: { a: 1 }, roles: { host: 'observer' } })
  raw(guest, 'hello', { session: 'default', name: 'Intruder' }, 'host')
  raw(guest, 'cursor', { c: { x: 1, y: 1 } }); raw(guest, 'view', { state: 1 })
  raw(guest, 'op', { type: 'draw', body: 1 }); raw(guest, 'setting', { name: 'zoom', value: 3 })
  raw(guest, 'role', { id: 'host', role: 'observer' }, 'host'); raw(guest, 'x:thing', { a: 1 }); raw(guest, 'bye', {})
  r.flush(); settle(r)
  assert.deepEqual(host.p.participants().map((p) => p.id), ['host'])
  assert.equal(host.p.self.role, 'full')
  assert.deepEqual(got, [])
  assert.equal(of(host, 'refused').length, refusedBefore)
  assert.equal(host.events.length, eventsBefore)                             // no event of any kind
  assert.equal(r.log.filter((e) => e.from === 'host').length, 0)             // and no answer
})

test('audience: both sides name each other and the session is as it always was (guest role, cursor, follow, ops by role)', () => {
  const { r, host, guest } = pair(
    { audience: (p) => p.kind === 'own' || p.id === 'guest', guestRole: 'comment' },
    { owner: false, trust: (p) => p.id === 'host', audience: (p) => p.kind === 'own' || p.id === 'host' },
  )
  r.flush()
  const g = host.p.get('guest')!
  assert.deepEqual([g.kind, g.role, g.owner], ['bridge', 'comment', false])
  assert.equal(guest.p.get('host')?.role, 'full')
  guest.p.cursor({ x: 0.3, y: 0.4 }); r.clock.advance(100); r.flush()
  assert.deepEqual(host.p.get('guest')?.cursor, { x: 0.3, y: 0.4 })
  assert.equal(host.p.follow('guest'), true); r.flush()
  assert.equal(host.p.self.following, 'guest')
  assert.equal(host.p.setRole('guest', 'comment'), true); r.flush()
  assert.equal(guest.p.op('comment:add', { t: 1 }), true); assert.equal(guest.p.op('draw'), false)
  r.flush()
  assert.deepEqual(of(host, 'op').map((e) => (e as { type: string }).type), ['comment:add'])
  assert.deepEqual(host.p.audience(), ['guest'])
})

test('audience: an audience that lists one side only is one-sided: nothing is heard in either direction', () => {
  const { r, host, guest, toGuest, toHost } = pair({ audience: (p) => p.kind === 'own' || p.id === 'guest' })
  r.flush(); settle(r)
  // The host sends to the guest, the guest drops it; the guest sends nothing to the host.
  assert.ok(toGuest.length > 0)
  assert.deepEqual(guest.p.participants().map((p) => p.id), ['guest'])
  assert.equal(toHost.length, 0)
  assert.deepEqual(host.p.participants().map((p) => p.id), ['host'])
})

test('audience: a send with `to` goes only to a member, a send without goes to the members addressed (never a broadcast)', () => {
  const r = rig()
  const invited = new Set<string>(['m1'])
  const host = screen(r, 'host', { account: 'h', audience: (p) => p.kind === 'own' || invited.has(p.id) })
  const own = screen(r, 'own', { account: 'h' }), m1 = screen(r, 'm1', { account: 'g', audience: () => true }), out = screen(r, 'out', { account: 'o', audience: () => true })
  for (const s of [m1, out]) r.hub.bridge('host', s.id)
  const [gOwn, gM1, gOut] = [own, m1, out].map(listen)
  r.flush(); host.p.refresh(); r.flush()
  const x = host.p.extend('x:thing', () => {})
  const n = [gOwn.length, gM1.length, gOut.length]
  assert.equal(x.send({ a: 1 }), true)
  r.flush()
  assert.deepEqual([gOwn.length - n[0], gM1.length - n[1], gOut.length - n[2]], [1, 1, 0])
  assert.equal(x.send({ a: 2 }, 'out'), false)                             // not in the audience
  assert.equal(x.send({ a: 3 }, 'nobody'), false)
  assert.equal(x.send({ a: 4 }, 'm1'), true)
  r.flush()
  assert.deepEqual([gOwn.length - n[0], gM1.length - n[1], gOut.length - n[2]], [1, 2, 0])
  assert.ok(r.log.every((e) => e.to !== undefined))
})

test('audience: opting in later with refresh(): the screen is greeted, with the current view, and learns the other in return', () => {
  const invited = new Set<string>()
  const { r, host, guest, toGuest } = pair({ audience: (p) => p.kind === 'own' || invited.has(p.id), guestRole: 'comment' }, { audience: (p) => p.kind === 'own' || p.id === 'host' })
  host.p.view({ cam: 7 }); host.p.cursor({ x: 0.5, y: 0.5 }); r.clock.advance(100); r.flush()
  assert.equal(toGuest.length, 0)
  invited.add('guest')
  assert.deepEqual(host.p.audience(), [])                                    // cached: not asked again by itself
  host.p.refresh(); r.flush()
  assert.deepEqual(host.p.audience(), ['guest'])
  assert.deepEqual(toGuest.map((e) => e.type), ['hello'])
  assert.deepEqual(toGuest[0].body && (toGuest[0].body as { view: unknown }).view, { cam: 7 })
  assert.equal(toGuest[0].to, 'guest')
  assert.deepEqual(guest.p.viewOf('host'), { cam: 7 })
  assert.equal(host.p.get('guest')?.role, 'comment')                         // and the host heard the guest in return
  assert.deepEqual(of(host, 'participants').length > 0, true)
  guest.p.cursor({ x: 0.1, y: 0.1 }); r.clock.advance(100); r.flush()
  assert.deepEqual(host.p.get('guest')?.cursor, { x: 0.1, y: 0.1 })
  host.p.refresh(); r.flush()                                                // nothing changed: nothing sent
  assert.equal(toGuest.filter((e) => e.type === 'hello').length, 1)
})

test('audience: opting out later with refresh(): the screen is told, forgotten, and receives nothing afterwards', () => {
  const invited = new Set<string>(['guest'])
  const { r, host, guest, toGuest } = pair({ audience: (p) => p.kind === 'own' || invited.has(p.id) }, { audience: (p) => p.kind === 'own' || p.id === 'host' })
  r.flush()
  guest.p.cursor({ x: 0.3, y: 0.3 }); guest.p.view({ cam: 2 }); r.clock.advance(100); r.flush()
  assert.equal(host.p.follow('guest'), true)
  r.flush()
  assert.ok(host.p.get('guest')?.cursor)
  const follows = of(host, 'follow').length
  invited.delete('guest')
  host.p.refresh(); r.flush()
  const last = toGuest.at(-1) as Envelope
  assert.equal(last.type, 'bye'); assert.equal(last.to, 'guest')             // told, addressed to it alone
  assert.equal(host.p.get('guest'), undefined)
  assert.equal(host.p.viewOf('guest'), undefined)
  assert.equal(host.p.self.following, null)
  assert.equal(of(host, 'follow').length, follows + 1)
  assert.deepEqual(of(host, 'follow').at(-1), { id: null })
  assert.equal(guest.p.get('host'), undefined)                               // the bye made the guest forget the host
  const count = toGuest.length
  host.p.cursor({ x: 0.9, y: 0.9 }); host.p.view({ cam: 3 }); host.p.op('x'); host.p.update({ name: 'Other' })
  settle(r)
  assert.equal(toGuest.length, count)
  guest.p.cursor({ x: 0.8, y: 0.8 }); r.clock.advance(100); r.flush()        // and what it still sends is ignored
  assert.equal(host.p.get('guest'), undefined)
})

test('audience: a participant that leaves the audience while still in the session is dropped at once, once', () => {
  const invited = new Set<string>(['guest'])
  const { r, host } = pair({ audience: (p) => p.kind === 'own' || invited.has(p.id) }, { audience: () => true })
  r.flush()
  assert.equal(host.p.participants().length, 2)
  const seen = of(host, 'participants').length
  invited.clear(); host.p.refresh()
  assert.equal(host.p.participants().length, 1)
  assert.equal(of(host, 'participants').length, seen + 1)
})

test('audience: the answer is cached, asked when the peers change and on refresh(), never per message; a throw counts as false', () => {
  let calls = 0
  const r = rig()
  const host = screen(r, 'host', { audience: (p) => { calls++; return p.id !== 'bad' } })
  const own = screen(r, 'own'), other = screen(r, 'other')
  r.flush()
  const afterJoin = calls
  assert.ok(afterJoin > 0)
  for (let i = 0; i < 20; i++) { own.p.cursor({ x: i, y: i }); host.p.cursor({ x: i, y: i }); host.p.op('x', i); other.p.op('y', i); r.clock.advance(100); r.flush() }
  assert.equal(calls, afterJoin)                                             // 100 messages, not one call
  host.p.refresh()
  assert.ok(calls > afterJoin)
  // a predicate that throws counts as false
  const errors = console.error; console.error = () => {}
  try {
    const t = screen(r, 't', { audience: (p) => { if (p.id === 'own') throw new Error('boom'); return true } })
    r.flush()
    assert.deepEqual(t.p.audience(), ['host', 'other'])
    assert.equal(t.p.get('own'), undefined)
    t.p.refresh()
    assert.deepEqual(t.p.audience(), ['host', 'other'])
  } finally { console.error = errors }
})

test('audience: destroy says bye to the audience only, and the default `own` rule lets two screens of one account see each other', () => {
  const r = rig()
  const a = screen(r, 'a'), b = screen(r, 'b'), c = screen(r, 'c', { account: 'other' }); r.hub.bridge('a', 'c'); r.flush()
  const [gb, gc] = [b, c].map(listen)
  assert.deepEqual(a.p.audience(), ['b'])
  a.p.destroy(); r.flush()
  assert.deepEqual(gb.map((e) => e.type), ['bye'])
  assert.equal(gc.length, 0)
})

test('audience: more members than one message may list are sent in several, each member gets one copy', () => {
  const r = rig()
  const host = screen(r, 'host')
  const members = Array.from({ length: 70 }, (_, i) => screen(r, `m${i}`))
  const got = members.map(listen)
  r.flush(); settle(r, 1000)
  const before = got.map((g) => g.length)
  assert.equal(host.p.op('x'), true)
  r.flush()
  assert.ok(got.every((g, i) => g.length - before[i] === 1 && g[g.length - 1].type === 'op'))
})

// ---- the shared document ----
function sharedPair(hostAud: (p: Peer) => boolean, guestAud: (p: Peer) => boolean) {
  const r = rig()
  const host = screen(r, 'host', { account: 'h', audience: hostAud, guestRole: 'full' })
  const guest = screen(r, 'guest', { account: 'g', owner: false, trust: (p) => p.id === 'host', audience: guestAud })
  const toGuest = listen(guest)
  const mk = (s: Screen): Shared => createShared({ presence: s.p, name: 'board:1', replica: s.id, setTimer: r.clock.setTimer, clearTimer: r.clock.clearTimer, now: r.clock.now, repairMs: 200, syncTimeoutMs: 500 })
  const hs = mk(host)
  hs.set('note/1', 'secret'); hs.set('comment:1', 'first')
  const gs = mk(guest)
  r.hub.bridge('host', 'guest'); r.flush()
  return { r, host, guest, hs, gs, toGuest }
}

test('audience (shared document): a write never reaches a non-member, and a forged request of a non-member is ignored', () => {
  const { r, host, guest, hs, gs, toGuest } = sharedPair((p) => p.kind === 'own', (p) => p.kind === 'own' || p.id === 'host')
  settle(r, 5000)
  hs.set('note/2', 'live'); hs.delete('note/1'); hs.batch(() => { hs.set('a', 1); hs.set('b', 2) })
  settle(r, 10000)                                                           // writes, then repair rounds and the extra looks
  assert.equal(toGuest.length, 0)                                              // zero envelopes of any kind
  assert.equal(gs.size, 0)
  // The guest forges a state request and a write: the host ignores both, and sends nothing back.
  const sent = r.log.length
  raw(guest, 'x:shared', { d: 'board:1', m: 'q', id: 'abc' }, 'host')
  raw(guest, 'x:shared', { d: 'board:1', m: 'q', id: 'abc' })
  raw(guest, 'x:shared', { d: 'board:1', m: 'w', e: [['note/9', 9e12, 0, 'rogue', 'mine']] })
  raw(guest, 'x:shared', { d: 'board:1', m: 'h', g: [0, 0, 0, 0], s: 1 })
  settle(r, 3000)
  assert.equal(hs.has('note/9'), false)
  assert.deepEqual(r.log.slice(sent).filter((e) => e.from === 'host'), [])
  assert.deepEqual(host.p.participants().map((p) => p.id), ['host'])
})

test('audience (shared document): letting a screen in later gives it the state; taking it out stops every write and repair digest', () => {
  const invited = new Set<string>()
  const { r, host, hs, gs, toGuest } = sharedPair((p) => p.kind === 'own' || invited.has(p.id), (p) => p.kind === 'own' || p.id === 'host')
  settle(r, 5000)
  assert.equal(gs.size, 0)
  invited.add('guest'); host.p.refresh(); settle(r, 3000)
  assert.equal(gs.get('note/1'), 'secret')
  assert.equal(gs.get('comment:1'), 'first')
  assert.equal(gs.synced, true)
  hs.set('note/2', 'live'); settle(r, 1000)
  assert.equal(gs.get('note/2'), 'live')
  // out again
  invited.delete('guest'); host.p.refresh(); r.flush()
  const last = toGuest.at(-1) as Envelope
  assert.equal(last.type, 'bye')
  const count = toGuest.length
  hs.set('note/3', 'after'); hs.delete('note/2'); hs.batch(() => { hs.set('c', 1) })
  settle(r, 15000)
  assert.equal(toGuest.length, count)                                        // no write, no digest, no repair, nothing
  assert.equal(gs.get('note/3'), undefined)
})

test('audience (shared document): seed and load on the host stay local to the audience too', () => {
  const { r, hs, toGuest } = sharedPair((p) => p.kind === 'own', (p) => p.kind === 'own' || p.id === 'host')
  hs.seed({ 'x/1': 'a', 'x/2': 'b' }, 1)
  hs.set('x/3', 'c')
  settle(r, 10000)
  assert.equal(toGuest.length, 0)
})

// ---- the simulation ----
test('audience (simulation): a scripted participant of another account is not heard by default, and is with an audience', () => {
  const r = rig()
  const host = screen(r, 'host', { account: 'h' })
  const sim = createSimulation({ hub: r.hub, now: r.clock.now, setTimer: r.clock.setTimer, clearTimer: r.clock.clearTimer, participants: [
    { name: 'Ghost', id: 'ghost', account: 'x', steps: [{ at: 10, cursor: { x: 1, y: 1 } }, { at: 20, setting: ['zoom', 3] }] },
  ] })
  sim.start(); r.hub.bridge('host', 'ghost'); r.flush(); settle(r, 100, 10)
  assert.deepEqual(host.p.participants().map((p) => p.id), ['host'])
  sim.stop()
  const r2 = rig()
  const host2 = screen(r2, 'host', { account: 'h', audience: () => true })
  const sim2 = createSimulation({ hub: r2.hub, now: r2.clock.now, setTimer: r2.clock.setTimer, clearTimer: r2.clock.clearTimer, participants: [
    { name: 'Ghost', id: 'ghost', account: 'x', audience: () => true, steps: [{ at: 10, cursor: { x: 1, y: 1 } }] },
  ] })
  sim2.start(); r2.hub.bridge('host', 'ghost'); r2.flush(); settle(r2, 100, 10)
  assert.deepEqual(host2.p.get('ghost')?.cursor, { x: 1, y: 1 })
  sim2.stop()
})
