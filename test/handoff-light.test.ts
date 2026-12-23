import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createCommands } from '../src/commands.ts'
import { createHandoff, createHandoffSpatial } from '../src/handoff/index.ts'
import type { Handoff, HandoffOptions, HandoffPart, HandoffState, HandoffView } from '../src/handoff/index.ts'
import { createMemoryHub } from '../src/transport/memory.ts'
import type { MemoryHub } from '../src/transport/memory.ts'
import type { Transport } from '../src/transport/types.ts'
import { fakePart, fakeView } from './handoff-fixtures.ts'

const tick = () => new Promise<void>((r) => setImmediate(r))

interface Side { h: Handoff; tr: Transport; log: string[]; parts: Record<HandoffPart, ReturnType<typeof fakePart>> }
function side(hub: MemoryHub, id: string, opts: Partial<HandoffOptions> = {}): Side {
  const log: string[] = []
  const parts = { settings: fakePart('settings', `${id}-settings`, log), layout: fakePart('layout', `${id}-layout`, log), panels: fakePart('panels', `${id}-panels`, log) }
  const tr = hub.join({ id, name: id })
  const h = createHandoff({ transport: tr, os: parts.settings, layout: parts.layout, panels: parts.panels, ...opts })
  return { h, tr, log, parts }
}
const reg = (s: Side, kind: string, extra: Partial<HandoffView> = {}) => {
  const key = {}
  const v = fakeView(kind, `${kind}-content`, s.log, extra)
  return { key, v, off: s.h.register(key, v.view) }
}
const parted = (log: string[]) => log.filter((l) => l.startsWith('snapshot:') || l.startsWith('restore:'))

test('parts: false captures and restores no part on either side', async () => {
  const hub = createMemoryHub()
  const A = side(hub, 'a'); const B = side(hub, 'b')
  const a = reg(A, 'clip', { parts: false }); const b = reg(B, 'clip', { parts: false })
  const states: HandoffState[] = []
  B.h.on('received', (e) => states.push(e.state))
  assert.equal((await A.h.send('b', { view: a.key })).ok, true)
  assert.equal(b.v.content.value, 'clip-content')
  assert.deepEqual(parted(A.log), [])
  assert.deepEqual(parted(B.log), [])
  assert.deepEqual([states[0].settings, states[0].layout, states[0].panels], [null, null, null])
  assert.equal(B.parts.layout.value, 'b-layout')
})

test('a target that takes no part ignores the parts of the state it receives', async () => {
  const hub = createMemoryHub()
  const A = side(hub, 'a'); const B = side(hub, 'b')
  reg(A, 'clip'); reg(B, 'clip', { parts: false })            // the sender believes it is a whole view
  assert.equal((await A.h.send('b')).ok, true)
  assert.deepEqual(parted(A.log), ['snapshot:settings', 'snapshot:layout', 'snapshot:panels'])
  assert.deepEqual(parted(B.log), [])
  await B.h.apply({ v: 1, kind: 'clip', content: 1, settings: 's', layout: 'l', panels: 'p', size: null })
  assert.deepEqual(parted(B.log), [])
})

test('a list of parts takes those only, to capture and to restore', async () => {
  const hub = createMemoryHub()
  const A = side(hub, 'a'); const B = side(hub, 'b')
  reg(A, 'doc', { parts: ['layout', 'panels'] }); reg(B, 'doc', { parts: ['layout'] })
  assert.equal((await A.h.send('b')).ok, true)
  assert.deepEqual(parted(A.log), ['snapshot:layout', 'snapshot:panels'])
  assert.deepEqual(parted(B.log), ['restore:layout'])
  assert.equal(B.parts.layout.value, 'a-layout')
  A.log.length = 0
  const state = await A.h.capture()
  assert.deepEqual([state.settings, state.layout, state.panels], [null, 'a-layout', 'a-panels'])
  assert.deepEqual(parted(A.log), ['snapshot:layout', 'snapshot:panels'])
})

test('a view with implicit: false is taken only when named, and the commands keep the other one', async () => {
  const hub = createMemoryHub()
  const commands = createCommands()
  const A = side(hub, 'a', { commands }); const B = side(hub, 'b')
  const clip = reg(A, 'clip', { implicit: false, parts: false })    // declared first: order does not matter
  const doc = reg(A, 'doc')
  const clipB = reg(B, 'clip', { implicit: false, parts: false })
  const docB = reg(B, 'doc'); docB.v.content.value = null; clipB.v.content.value = null
  assert.equal(A.h.view(), doc.v.view)
  assert.equal(A.h.view(clip.key), clip.v.view)
  assert.equal((await A.h.capture()).kind, 'doc')

  assert.equal((await A.h.copy('b')).ok, true)
  assert.equal(docB.v.content.value, 'doc-content'); assert.equal(clipB.v.content.value, null)
  assert.equal((await A.h.send('b', { view: clip.key, mode: 'copy' })).ok, true)
  assert.equal(clipB.v.content.value, 'clip-content')

  docB.v.content.value = null
  assert.equal(commands.run('handoff.copy', { source: 'app' }), true)
  await tick()
  assert.equal(docB.v.content.value, 'doc-content')
})

test('with nothing but implicit: false views, omitting `view` is no-view', async () => {
  const hub = createMemoryHub()
  const A = side(hub, 'a'); const B = side(hub, 'b')
  const clip = reg(A, 'clip', { implicit: false }); reg(B, 'clip', { implicit: false })
  const r = await A.h.send('b')
  assert.equal(!r.ok && r.reason, 'no-view')
  assert.equal(!r.ok && r.message, 'no registered view is taken by default: pass `view`')
  assert.equal(A.h.view(), null)
  await assert.rejects(A.h.capture(), /taken by default/)
  assert.equal((await A.h.send('b', { view: clip.key })).ok, true)
})

test('the spatial controller drags the implicit view, or the one named', async () => {
  const hub = createMemoryHub()
  const size = { width: 1000, height: 600 }
  const rig = (id: string) => {
    const s = side(hub, id)
    const doc = reg(s, 'doc'); const clip = reg(s, 'clip', { implicit: false, parts: false })
    const sp = createHandoffSpatial({ handoff: s.h, transport: s.tr, device: `dev-${id}`, size: () => size })
    return { ...s, doc, clip, sp }
  }
  const A = rig('a'); const B = rig('b')
  A.sp.place({ x: 0, y: 0, width: 300, height: 200 })
  A.sp.place({ x: 300, y: 0, width: 300, height: 200 }, 'dev-b')
  const kinds: string[] = []
  B.h.on('received', (e) => kinds.push(e.kind))
  const drag = async (view?: object) => {
    assert.equal(A.sp.start({ x: 500, y: 300 }, view ? { view, mode: 'copy' } : { mode: 'copy' }), true)
    A.sp.move({ x: 995, y: 300 })
    const r = await A.sp.end()
    assert.equal(r?.ok, true)
  }
  await drag(A.clip.key)
  await drag()
  assert.deepEqual(kinds, ['clip', 'doc'])
  A.sp.destroy(); B.sp.destroy()
})

test('targets() lists the screens of the views taken by default; targets(view) those of that view', async () => {
  const hub = createMemoryHub()
  const commands = createCommands()
  const A = side(hub, 'a', { commands }); const B = side(hub, 'b'); const C = side(hub, 'c')
  const doc = reg(A, 'doc'); const clip = reg(A, 'clip', { implicit: false })
  reg(B, 'doc'); reg(B, 'clip', { implicit: false })
  const seen: string[][] = []
  A.h.on('targets', (list) => seen.push(list.map((t) => t.id)))
  reg(C, 'clip', { implicit: false })                         // a screen that only takes the light kind
  await tick()
  assert.deepEqual(A.h.targets().map((t) => t.id), ['b'])
  assert.deepEqual(A.h.targets(doc.key).map((t) => t.id), ['b'])
  assert.deepEqual(A.h.targets(clip.key).map((t) => t.id).sort(), ['b', 'c'])
  assert.deepEqual(A.h.targets({}), [])                       // not a registered view
  assert.deepEqual(A.h.targets().find((t) => t.id === 'b')?.kinds.sort(), ['clip', 'doc'])
  // The event tells about `c` too, with the default list: `targets(view)` is read again then.
  assert.deepEqual(seen.at(-1), ['b'])
  assert.ok(seen.length >= 1)
  // The command without `to` still finds its one target.
  const docB = B.log.length
  assert.equal(commands.run('handoff.copy', { source: 'app' }), true)
  await tick()
  assert.ok(B.log.length > docB)
  // With no view taken by default, the default list is every screen that shares a kind.
  assert.deepEqual(C.h.targets().map((t) => t.id).sort(), ['a', 'b'])
})

test('notes-like kinds never change the default list of a screen that has a usual view', async () => {
  const hub = createMemoryHub()
  const A = side(hub, 'a'); const C = side(hub, 'c')
  reg(A, 'doc')
  reg(C, 'clip', { implicit: false })
  await tick()
  assert.deepEqual(A.h.targets(), [])
  const clip = reg(A, 'clip', { implicit: false })
  await tick()
  assert.deepEqual(A.h.targets(), [])
  assert.deepEqual(A.h.targets(clip.key).map((t) => t.id), ['c'])
})
