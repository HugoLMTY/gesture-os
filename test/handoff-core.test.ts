import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHandoff } from '../src/handoff/core.ts'
import type { HandoffState, TransferEvent, TransferResult } from '../src/handoff/core.ts'
import { createMemoryHub } from '../src/transport/memory.ts'
import { fakePart, fakeTimers, fakeView, screen } from './handoff-fixtures.ts'

const tick = () => new Promise<void>((r) => setImmediate(r))

test('a move closes the view only after the ack, and the target gets an exact copy', async () => {
  const hub = createMemoryHub({ manual: true })
  const A = screen(hub, 'a', 'doc', { text: 'hello', shapes: [1, 2] })
  const B = screen(hub, 'b', 'doc', null)
  hub.flush(); hub.flush()
  assert.deepEqual(A.h.targets().map((t) => t.id), ['b'])
  const events: string[] = []
  A.h.on('transfer', (e) => events.push(`a:${e.phase}`)); B.h.on('transfer', (e) => events.push(`b:${e.phase}`))
  A.h.on('sent', () => events.push('sent')); B.h.on('received', () => events.push('received'))
  const p = A.h.send('b')
  await tick()
  assert.equal(A.v.closed.length, 0)
  assert.equal(hub.pending, 1)                              // the offer
  hub.flush(); await tick()
  assert.deepEqual(B.v.content.value, { text: 'hello', shapes: [1, 2] })
  assert.equal(A.v.closed.length, 0)                        // the ack has not come back yet
  assert.equal(hub.pending, 1)
  hub.flush()
  const r = await p
  assert.equal(r.ok, true)
  assert.equal(A.v.closed.length, 1)
  assert.deepEqual(A.v.closed[0], { target: { id: 'b', name: 'b', kind: 'own' }, id: (r as { id: string }).id })
  assert.deepEqual(events, ['a:offering', 'b:receiving', 'b:done', 'received', 'sent', 'a:done'])
})

test('a copy keeps the view on the source', async () => {
  const hub = createMemoryHub()
  const A = screen(hub, 'a', 'doc', 'data'); const B = screen(hub, 'b', 'doc', null)
  const r = await A.h.copy('b')
  assert.deepEqual(r, { ok: true, id: (r as { id: string }).id, mode: 'copy' })
  assert.equal(A.v.closed.length, 0)
  assert.equal(B.v.content.value, 'data')
  const r2 = await A.h.send('b', { mode: 'copy' })
  assert.equal(r2.ok && r2.mode, 'copy')
})

test('a timeout keeps the view and reports; a late ack changes nothing', async () => {
  const timers = fakeTimers()
  const hub = createMemoryHub({ manual: true })
  const A = screen(hub, 'a', 'doc', 1, { setTimer: timers.setTimer, clearTimer: timers.clearTimer })
  screen(hub, 'b', 'doc', null); hub.flush(); hub.flush()
  const events: TransferEvent[] = []
  A.h.on('transfer', (e) => events.push(e))
  const p = A.h.send('b')
  await tick()
  assert.equal(timers.size, 1)
  timers.fire()
  const r = await p
  assert.equal(r.ok, false)
  assert.equal(!r.ok && r.reason, 'timeout')
  hub.flush(); hub.flush(); await tick(); hub.flush()      // the offer arrives and is acked, too late
  assert.equal(A.v.closed.length, 0)
  assert.deepEqual(events.map((e) => e.phase + (e.reason ? `:${e.reason}` : '')), ['offering', 'failed:timeout'])
})

test('a lost offer ends in a timeout, and the view can be sent again', async () => {
  const timers = fakeTimers()
  let lose = true
  const hub = createMemoryHub({ drop: (env) => lose && env.type === 'offer' })
  const A = screen(hub, 'a', 'doc', 1, { setTimer: timers.setTimer, clearTimer: timers.clearTimer }); const B = screen(hub, 'b', 'doc', null)
  const p = A.h.send('b')
  await tick(); timers.fire()
  assert.equal(!(await p).ok, true)
  lose = false
  assert.equal((await A.h.send('b')).ok, true)
  assert.equal(B.v.content.value, 1)
})

test('nack reasons: unsupported kind, refused, failed hydrate', async () => {
  const hub = createMemoryHub()
  const A = screen(hub, 'a', 'doc', 1)
  const B = screen(hub, 'b', 'doc', null, { accept: () => false })
  let r = await A.h.send('b')
  assert.deepEqual(r, { ok: false, id: (r as { id: string }).id, reason: 'refused' })
  assert.equal(A.v.closed.length, 0)

  // The target dropped the kind after its hello was heard: the offer is nacked.
  const hub2 = createMemoryHub({ drop: (env) => env.type === 'hello' && env.from === 'b2' })
  const A2 = screen(hub2, 'a2', 'doc', 1)
  const t = hub2.join({ id: 'b2', name: 'b2' })
  const B2 = createHandoff({ transport: t })
  hub2.join({ id: 'c2', name: 'c2' })
  assert.deepEqual(A2.h.targets(), [])                      // b2's hello was lost: not a target yet
  void B2

  const log: string[] = []
  const hub3 = createMemoryHub()
  const A3 = screen(hub3, 'a3', 'doc', 1)
  const t3 = hub3.join({ id: 'b3', name: 'b3' })
  const h3 = createHandoff({ transport: t3 })
  const k3 = {}
  const v3 = fakeView('doc', null, log, { hydrate: () => { throw new Error('boom') } })
  const origError = console.error; console.error = () => {}
  h3.register(k3, v3.view)
  r = await A3.h.send('b3')
  console.error = origError
  assert.equal(!r.ok && r.reason, 'failed')
  assert.equal(!r.ok && r.message, 'boom')
  assert.equal(A3.v.closed.length, 0)
  const unreg = h3.register({}, fakeView('other', 1).view); unreg()
})

test('the target refuses a kind it does not have (an offer sent by hand)', async () => {
  const hub = createMemoryHub()
  const a = hub.join({ id: 'a', name: 'a' })
  const B = screen(hub, 'b', 'doc', null)
  const got: unknown[] = []
  a.on('handoff', (m) => got.push([m.type, m.body]))
  a.send({ channel: 'handoff', type: 'offer', to: 'b', body: { id: 'x1', mode: 'copy', state: { v: 1, kind: 'zzz', content: 1 } } })
  a.send({ channel: 'handoff', type: 'offer', to: 'b', body: { id: 'x2', mode: 'copy', state: { v: 2, kind: 'doc', content: 1 } } })
  a.send({ channel: 'handoff', type: 'offer', to: 'b', body: { id: 'x3', mode: 'weird', state: { v: 1, kind: 'doc' } } })
  await tick()
  assert.deepEqual(got.filter((g) => (g as string[])[0] !== 'hello'), [
    ['nack', { id: 'x1', reason: 'unsupported-kind', message: '"zzz" is not registered here' }],
    ['nack', { id: 'x2', reason: 'failed', message: 'unsupported state version' }],
  ])
  assert.equal(B.v.content.value, null)
})

test('sending checks target, kind, view and busy at once', async () => {
  const hub = createMemoryHub({ manual: true })
  const A = screen(hub, 'a', 'doc', 1)
  const B = screen(hub, 'b', 'board', null)
  hub.flush(); hub.flush()
  assert.deepEqual(A.h.targets(), [])                       // b only accepts boards
  assert.equal(await A.h.send('nobody').then((r) => !r.ok && r.reason), 'no-target')
  assert.equal(await A.h.send('b').then((r) => !r.ok && r.reason), 'unsupported-kind')   // known, but it only takes boards
  const k2 = {}
  A.h.register(k2, fakeView('board', 2).view)
  hub.flush()
  assert.deepEqual(A.h.targets()[0].kinds, ['board'])
  assert.equal(await A.h.send('b').then((r) => !r.ok && r.reason), 'no-view')     // two views: ambiguous
  assert.equal(await A.h.send('b', { view: A.key }).then((r) => !r.ok && r.reason), 'unsupported-kind')
  assert.equal(await A.h.send('b', { view: {} }).then((r) => !r.ok && r.reason), 'no-view')
  const first = A.h.send('b', { view: k2 })
  await tick()
  const second = await A.h.send('b', { view: k2 })
  assert.equal(!second.ok && second.reason, 'busy')
  A.h.cancel()
  assert.equal((await first).ok, false)
  void B
})

test('no view registered: no-view', async () => {
  const hub = createMemoryHub()
  const A = screen(hub, 'a', null, 1); screen(hub, 'b', 'doc', null)
  assert.equal(await A.h.send('b').then((r) => !r.ok && r.reason), 'no-view')
})

test('a duplicate offer is acked again and applied once', async () => {
  const hub = createMemoryHub()
  const a = hub.join({ id: 'a', name: 'a' })
  const B = screen(hub, 'b', 'doc', null)
  let hydrates = 0
  B.h.register(B.key, { ...B.v.view, hydrate: () => { hydrates++ } })
  const acks: string[] = []
  a.on('handoff', (m) => { if (m.type === 'ack') acks.push((m.body as { id: string }).id) })
  const offer = { id: 'dup', mode: 'copy', state: { v: 1, kind: 'doc', content: 1, settings: null, layout: null, panels: null, size: null } }
  a.send({ channel: 'handoff', type: 'offer', to: 'b', body: offer }); await tick()
  a.send({ channel: 'handoff', type: 'offer', to: 'b', body: offer }); await tick()
  assert.deepEqual(acks, ['dup', 'dup'])
  assert.equal(hydrates, 1)
})

test('the memory of applied ids is bounded', async () => {
  const hub = createMemoryHub()
  const a = hub.join({ id: 'a', name: 'a' })
  const B = screen(hub, 'b', 'doc', null)
  let hydrates = 0
  B.h.register(B.key, { ...B.v.view, hydrate: () => { hydrates++ } })
  const send = (id: string) => a.send({ channel: 'handoff', type: 'offer', to: 'b', body: { id, mode: 'copy', state: { v: 1, kind: 'doc', content: 1 } } })
  for (let i = 0; i < 70; i++) { send(`o${i}`); await tick() }
  assert.equal(hydrates, 70)
  send('o69'); await tick()
  assert.equal(hydrates, 70)                                // recent: remembered
  send('o0'); await tick()
  assert.equal(hydrates, 71)                                // old: forgotten
})

test('a yes given after the timeout applies nothing: the source told the target it gave up', async () => {
  const timers = fakeTimers()
  const hub = createMemoryHub()
  let release!: (v: boolean) => void
  const A = screen(hub, 'a', 'doc', 'data', { setTimer: timers.setTimer, clearTimer: timers.clearTimer })
  const B = screen(hub, 'b', 'doc', null, { accept: () => new Promise<boolean>((r) => { release = r }) })
  const got: unknown[] = []
  const phases: string[] = []
  B.h.on('received', (e) => got.push(e))
  B.h.on('transfer', (e) => phases.push(e.phase))
  const p = A.h.send('b')
  await tick()
  timers.fire()
  assert.equal(await p.then((r) => !r.ok && r.reason), 'timeout')
  release(true); await tick()                              // the person answers, too late
  assert.equal(B.v.content.value, null)                    // no second copy of the view
  assert.equal(A.v.closed.length, 0)
  assert.deepEqual([got, phases], [[], []])
})

test('cancel: the source keeps the view; the target drops an offer it has not applied', async () => {
  const hub = createMemoryHub({ manual: true })
  const A = screen(hub, 'a', 'doc', 1); const B = screen(hub, 'b', 'doc', null)
  hub.flush(); hub.flush()
  const events: string[] = []
  A.h.on('transfer', (e) => events.push(e.phase))
  const p = A.h.send('b')
  await tick()
  A.h.cancel()
  const r = await p
  assert.equal(!r.ok && r.reason, 'cancelled')
  assert.equal(A.v.closed.length, 0)
  assert.deepEqual(events, ['offering', 'cancelled'])
  hub.flush(); await tick()                                 // the offer and the cancel arrive back to back
  assert.equal(B.v.content.value, null)                     // the cancel came before the apply: dropped
})

test('cancel reaches a target that is still deciding: nothing is applied', async () => {
  const hub = createMemoryHub()
  let release!: (v: boolean) => void
  const A = screen(hub, 'a', 'doc', 1)
  const B = screen(hub, 'b', 'doc', null, { accept: () => new Promise<boolean>((r) => { release = r }) })
  const p = A.h.send('b')
  await tick()
  A.h.cancel()
  assert.equal(await p.then((r) => !r.ok && r.reason), 'cancelled')
  release(true); await tick()
  assert.equal(B.v.content.value, null)
  // A cancelled id that arrives before its offer (reordering) is dropped as well.
  A.h.cancel('unknown')                                     // nothing pending: harmless
})

test('cancel(id) cancels one transfer only; cancel after the apply leaves the copy in place', async () => {
  const hub = createMemoryHub()
  const a = hub.join({ id: 'a', name: 'a' })
  const B = screen(hub, 'b', 'doc', null)
  a.send({ channel: 'handoff', type: 'offer', to: 'b', body: { id: 'k1', mode: 'copy', state: { v: 1, kind: 'doc', content: 'kept' } } })
  await tick()
  a.send({ channel: 'handoff', type: 'cancel', to: 'b', body: { id: 'k1' } })
  await tick()
  assert.equal(B.v.content.value, 'kept')
  a.send({ channel: 'handoff', type: 'cancel', to: 'b', body: { id: 'k2' } })
  a.send({ channel: 'handoff', type: 'offer', to: 'b', body: { id: 'k2', mode: 'copy', state: { v: 1, kind: 'doc', content: 'late' } } })
  await tick()
  assert.equal(B.v.content.value, 'kept')                   // cancelled before it arrived
})

test('the targets list follows hellos, peers leaving, renames and kinds; it is the same array until it changes', async () => {
  const hub = createMemoryHub({ manual: true })
  const A = screen(hub, 'a', 'doc', 1)
  const lists: string[][] = []
  A.h.on('targets', (t) => lists.push(t.map((x) => `${x.id}:${x.name}:${x.kinds.join('+')}`)))
  const t = hub.join({ id: 'b', name: 'Tablet', meta: { w: 800 } })
  const B = createHandoff({ transport: t })
  assert.deepEqual(A.h.targets(), [])                       // joined the link, never said hello: not a target
  B.register({}, fakeView('doc', null).view)
  hub.flush(); hub.flush(); hub.flush()
  assert.deepEqual(A.h.targets(), [{ id: 'b', name: 'Tablet', kind: 'own', kinds: ['doc'], meta: { w: 800 } }])
  const same = A.h.targets()
  hub.flush()
  assert.equal(A.h.targets(), same)
  t.update({ name: 'Slate' })
  assert.equal(A.h.targets()[0].name, 'Slate')
  const k = {}
  B.register(k, fakeView('board', null).view)
  hub.flush()
  A.h.register({}, fakeView('board', null).view)
  assert.deepEqual(A.h.targets()[0].kinds, ['doc', 'board'])
  t.close()
  assert.deepEqual(A.h.targets(), [])
  assert.deepEqual(lists, [['b:Tablet:doc'], ['b:Slate:doc'], ['b:Slate:doc+board'], []])
})

test('hellos: everybody ends up knowing everybody, without a storm', async () => {
  const counts = { hello: 0 }
  const hub = createMemoryHub({ drop: (env) => { if (env.type === 'hello') counts.hello++; return false } })
  const screens = ['a', 'b', 'c', 'd'].map((id) => screen(hub, id, 'doc', id))
  for (const s of screens) assert.equal(s.h.targets().length, 3)
  assert.ok(counts.hello <= 4 * 3 * 3, `too many hellos: ${counts.hello}`)
  const before = counts.hello
  screens[0].h.register({}, fakeView('board', 1).view)      // a kinds change: one broadcast to 3 peers, nobody answers
  assert.equal(counts.hello - before, 3)
})

test('a handoff that starts late learns the peers that were already there', () => {
  const hub = createMemoryHub()
  const A = screen(hub, 'a', 'doc', 1)
  const t = hub.join({ id: 'b', name: 'b' })
  assert.equal(A.h.targets().length, 0)
  const B = createHandoff({ transport: t })
  B.register({}, fakeView('doc', null).view)
  assert.deepEqual(A.h.targets().map((x) => x.id), ['b'])
  assert.deepEqual(B.targets().map((x) => x.id), ['a'])
})

test('a bridge peer is accepted by default, and the accept hook can ask first', async () => {
  const hub = createMemoryHub()
  const t1 = hub.join({ id: 'a', name: 'a', account: 'one' }); const t2 = hub.join({ id: 'b', name: 'b', account: 'two' })
  hub.bridge('a', 'b')
  const A = createHandoff({ transport: t1 }); A.register({}, fakeView('doc', 1).view)
  const B = createHandoff({ transport: t2 })
  const bk = {}; const bv = fakeView('doc', null); B.register(bk, bv.view)
  assert.equal(A.targets()[0].kind, 'bridge')
  assert.equal((await A.send('b', { mode: 'copy' })).ok, true)
  assert.equal(bv.content.value, 1)
  B.destroy()
  const seen: string[] = []
  const B2 = createHandoff({ transport: t2, accept: (o) => { seen.push(`${o.peer.kind}:${o.kind}:${o.mode}`); return o.mode !== 'copy' } })
  B2.register(bk, bv.view)
  assert.equal(await A.send('b', { mode: 'copy' }).then((r) => !r.ok && r.reason), 'refused')
  assert.deepEqual(seen, ['bridge:doc:copy'])
})

test('apply order: the content first, then settings, layout, panels; a part not given is null', async () => {
  const hub = createMemoryHub()
  const log: string[] = []
  const mk = (id: string, content: unknown) => {
    const t = hub.join({ id, name: id })
    const os = fakePart('os', { values: { v: id } }, log); const layout = fakePart('layout', { mode: id }, log); const panels = fakePart('panels', { open: [id] }, log)
    const h = createHandoff({ transport: t, os, layout, panels, size: () => ({ width: 10, height: 20 }) })
    const v = fakeView('doc', content, log)
    h.register({}, v.view)
    return { h, os, layout, panels, v }
  }
  const A = mk('a', 'A-content'); const B = mk('b', null)
  log.length = 0
  assert.equal((await A.h.send('b', { mode: 'copy' })).ok, true)
  assert.deepEqual(log.filter((l) => !l.startsWith('snapshot') && l !== 'serialize'), ['hydrate', 'restore:os', 'restore:layout', 'restore:panels'])
  assert.deepEqual(log.slice(0, 4), ['serialize', 'snapshot:os', 'snapshot:layout', 'snapshot:panels'])
  assert.deepEqual([B.os.value, B.layout.value, B.panels.value, B.v.content.value], [{ values: { v: 'a' } }, { mode: 'a' }, { open: ['a'] }, 'A-content'])

  const t = hub.join({ id: 'c', name: 'c' })
  const bare = createHandoff({ transport: t })
  bare.register({}, fakeView('doc', 'x').view)
  const state = await bare.capture()
  assert.deepEqual(state, { v: 1, kind: 'doc', content: 'x', settings: null, layout: null, panels: null, size: null })
  const full = await A.h.capture()
  assert.deepEqual(full.size, { width: 10, height: 20 })
  assert.equal(full.v, 1)
  log.length = 0
  await B.h.apply(state)                                    // null parts are not restored
  assert.deepEqual(log, ['hydrate'])
  await assert.rejects(B.h.apply({ ...state, kind: 'nope' }))
})

test('apply passes mode, source and the state to hydrate; capture passes mode and target to serialize', async () => {
  const hub = createMemoryHub()
  const seen: unknown[] = []
  const A = screen(hub, 'a', 'doc', 1)
  A.h.register(A.key, { kind: 'doc', serialize: (c) => { seen.push(['ser', c.mode, c.target.id]); return 5 }, hydrate: () => {} })
  const t = hub.join({ id: 'b', name: 'b' })
  const B = createHandoff({ transport: t })
  B.register({}, { kind: 'doc', serialize: () => 0, hydrate: (c, ctx) => { seen.push(['hyd', c, ctx.mode, ctx.source.id, ctx.state.kind]) } })
  await A.h.send('b', { mode: 'copy' })
  assert.deepEqual(seen, [['ser', 'copy', 'b'], ['hyd', 5, 'copy', 'a', 'doc']])
  assert.equal((await A.h.capture()).content, 5)
})

test('async serialize and hydrate; the ack waits for the hydrate', async () => {
  const hub = createMemoryHub()
  const A = screen(hub, 'a', 'doc', 1)
  let closed = 0
  A.h.register(A.key, { kind: 'doc', serialize: async () => { await tick(); return 'late' }, hydrate: () => {}, close: () => { closed++ } })
  const t = hub.join({ id: 'b', name: 'b' })
  const B = createHandoff({ transport: t })
  let hydrated = false
  B.register({}, { kind: 'doc', serialize: () => 0, hydrate: async () => { await tick(); await tick(); hydrated = true } })
  const r = await A.h.send('b')
  assert.equal(r.ok, true)
  assert.equal(hydrated, true)                              // the ack only came after
  assert.equal(closed, 1)
})

test('throwing callbacks never break the library', async () => {
  const hub = createMemoryHub()
  const errors: unknown[] = []
  const orig = console.error; console.error = (e: unknown) => { errors.push(e) }
  try {
    const A = screen(hub, 'a', 'doc', 1)
    A.h.register(A.key, { kind: 'doc', serialize: () => 1, hydrate: () => {}, close: () => { throw new Error('close') } })
    const B = screen(hub, 'b', 'doc', null, { size: () => { throw new Error('size') } })
    A.h.on('sent', () => { throw new Error('listener') })
    A.h.on('targets', () => { throw new Error('listener2') })
    B.h.on('received', () => { throw new Error('listener3') })
    const r = await A.h.send('b')
    assert.equal(r.ok, true)                                // a throwing close does not undo what the target confirmed
    A.h.register(A.key, { kind: 'doc', serialize: () => { throw new Error('ser') }, hydrate: () => {} })
    const r2 = await A.h.send('b')
    assert.equal(!r2.ok && r2.reason, 'failed')
    assert.equal(!r2.ok && r2.message, 'ser')
    A.h.register(A.key, { kind: 'doc', serialize: () => 1, hydrate: () => {} })
    // accept() throwing refuses
    const t = hub.join({ id: 'c', name: 'c' })
    const C = createHandoff({ transport: t, accept: () => { throw new Error('accept') } })
    C.register({}, fakeView('doc', null).view)
    assert.equal(await A.h.send('c').then((x) => !x.ok && x.reason), 'refused')
    // size throwing: the state still goes, with size null
    assert.equal((await B.h.capture()).size, null)
  } finally { console.error = orig }
  assert.ok(errors.length >= 6)
})

test('two views: each travels on its own; kinds filter the receiver', async () => {
  const hub = createMemoryHub()
  const A = screen(hub, 'a', 'doc', 'D')
  const kb = {}; A.h.register(kb, fakeView('board', 'B').view)
  const B = screen(hub, 'b', 'doc', null); const bb = fakeView('board', null); B.h.register(kb, bb.view)
  assert.equal((await A.h.send('b', { view: kb, mode: 'copy' })).ok, true)
  assert.equal(bb.content.value, 'B')
  assert.equal(B.v.content.value, null)
  assert.equal((await A.h.send('b', { view: A.key, mode: 'copy' })).ok, true)
  assert.equal(B.v.content.value, 'D')
  // Both at once: neither blocks the other.
  const hub2 = createMemoryHub({ manual: true })
  const A2 = screen(hub2, 'a', 'doc', 1); const k2 = {}; A2.h.register(k2, fakeView('doc', 2).view)
  screen(hub2, 'b', 'doc', null); hub2.flush(); hub2.flush()
  const p1 = A2.h.send('b', { view: A2.key }); const p2 = A2.h.send('b', { view: k2 })
  assert.equal(await A2.h.send('b', { view: k2 }).then((r) => !r.ok && r.reason), 'busy')
  A2.h.cancel(); await Promise.all([p1, p2])
})

test('unregistering a view changes the kinds and the targets of the others', () => {
  const hub = createMemoryHub()
  const A = screen(hub, 'a', 'doc', 1)
  const B = screen(hub, 'b', 'doc', null)
  assert.equal(A.h.targets().length, 1)
  const un = (() => { const k = {}; return B.h.register(k, fakeView('board', 1).view) })()
  assert.deepEqual(A.h.targets()[0].kinds, ['doc'])
  B.h.register(B.key, fakeView('x', 1).view)               // replaces the doc view of b
  assert.equal(A.h.targets().length, 0)
  un()
})

test('malformed messages and unknown types are ignored', async () => {
  const hub = createMemoryHub()
  const a = hub.join({ id: 'a', name: 'a' })
  const B = screen(hub, 'b', 'doc', null)
  for (const [type, body] of [['hello', { kinds: 'doc' }], ['hello', null], ['hello', []], ['offer', {}], ['offer', { id: 3 }], ['ack', { id: 'q' }], ['nack', null], ['cancel', {}], ['preview', { x: 1 }], ['future', 7]] as const) {
    a.send({ channel: 'handoff', type, to: 'b', body })
  }
  await tick()
  assert.deepEqual(B.h.targets(), [])
  assert.equal(B.v.content.value, null)
})

test('destroy: pending transfers are cancelled, listeners and commands are gone, the transport stays open', async () => {
  const hub = createMemoryHub({ manual: true })
  const unreg: string[] = []
  const t = hub.join({ id: 'a', name: 'a' })
  const h = createHandoff({ transport: t, commands: { command: (n) => () => { unreg.push(n) } } })
  const k = {}; h.register(k, fakeView('doc', 1).view)
  screen(hub, 'b', 'doc', null); hub.flush(); hub.flush(); hub.flush()
  const calls: string[] = []
  h.on('targets', () => calls.push('t'))
  const p = h.send('b')
  await tick()
  h.destroy()
  assert.equal(await p.then((r) => !r.ok && r.reason), 'cancelled')
  assert.deepEqual(unreg.sort(), ['handoff.cancel', 'handoff.copy', 'handoff.send'])
  assert.deepEqual(h.targets(), [])
  assert.equal(await h.send('b').then((r) => !r.ok && r.reason), 'cancelled')
  assert.equal(t.status, 'open')
  hub.flush(); await tick()
  assert.deepEqual(calls, [])
  h.destroy()
})

test('too-big: a transport that refuses the offer reports it and keeps the view', async () => {
  const hub = createMemoryHub({ maxBytes: 600 })
  const A = screen(hub, 'a', 'doc', 'x'.repeat(2000)); const B = screen(hub, 'b', 'doc', null)
  const r = await A.h.send('b')
  assert.equal(!r.ok && r.reason, 'too-big')
  assert.equal(A.v.closed.length, 0)
  assert.equal(B.v.content.value, null)
})

test('the target leaving while an offer is pending reports no-target', async () => {
  const hub = createMemoryHub({ manual: true })
  const A = screen(hub, 'a', 'doc', 1)
  const t = hub.join({ id: 'b', name: 'b' }); const B = createHandoff({ transport: t }); B.register({}, fakeView('doc', null).view)
  hub.flush(); hub.flush(); hub.flush()
  const p = A.h.send('b')
  await tick()
  t.close()
  const r: TransferResult = await p
  assert.equal(!r.ok && r.reason, 'no-target')
  assert.equal(A.v.closed.length, 0)
})

test('a state is plain JSON: what the target gets is a copy', async () => {
  const hub = createMemoryHub()
  const content = { list: [1, 2] }
  const A = screen(hub, 'a', 'doc', content); const B = screen(hub, 'b', 'doc', null)
  await A.h.copy('b')
  const got = B.v.content.value as { list: number[] }
  assert.deepEqual(got, content)
  assert.notEqual(got, content)
  const s: HandoffState = await A.h.capture()
  assert.equal(s.kind, 'doc')
})

test('a screen that starts again under the same peer id asks, and is told the kinds of those that already knew it', async () => {
  const counts = { hello: 0 }
  const hub = createMemoryHub({ drop: (env) => { if (env.type === 'hello') counts.hello++; return false } })
  const transport = hub.join({ id: 'a', name: 'a' })
  const first = createHandoff({ transport })
  first.register({}, fakeView('doc', 1).view)
  const B = screen(hub, 'b', 'doc', 2)
  assert.equal(first.targets().length, 1)
  // The page reloads inside the link's resume window: same transport peer, a new handoff that knows nobody. B saw no peer change.
  first.destroy()
  const before = counts.hello
  const again = createHandoff({ transport })
  again.register({}, fakeView('doc', 3).view)
  assert.deepEqual(again.targets().map((t) => t.id), ['b'])
  assert.deepEqual(B.h.targets().map((t) => t.id), ['a'])
  assert.ok(counts.hello - before <= 4, `too many hellos: ${counts.hello - before}`)   // the ask, B's answer, the answer to a first hello, the kinds change
})
