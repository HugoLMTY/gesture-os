import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createCommands } from '../src/commands.ts'
import { createHandoff } from '../src/handoff/core.ts'
import { createMemoryHub } from '../src/transport/memory.ts'
import { fakeView } from './handoff-fixtures.ts'

const tick = () => new Promise<void>((r) => setImmediate(r))

function pair() {
  const hub = createMemoryHub()
  const mk = (id: string, kind: string | null, content: unknown) => {
    const os = createCommands()
    let zoom = id === 'a' ? 7 : 1
    os.value('zoom', { range: [1, 10], get: () => zoom, set: (v) => { zoom = v } })
    const h = createHandoff({ transport: hub.join({ id, name: id }), os })
    const v = fakeView(kind ?? 'doc', content)
    if (kind) h.register({}, v.view)
    return { os, h, v, zoom: () => zoom }
  }
  return { hub, mk }
}

test('commands: handoff.send with the only target, handoff.copy, with explicit args', async () => {
  const { hub, mk } = pair()
  const A = mk('a', 'doc', 'D'); const B = mk('b', 'doc', null)
  assert.equal(B.zoom(), 1)
  assert.equal(A.os.run('handoff.copy'), true)              // the one target is used
  await tick()
  assert.equal(B.v.content.value, 'D')
  assert.equal(B.zoom(), 7)                                 // the settings travel with the os value
  assert.equal(A.v.closed.length, 0)
  const c = hub.join({ id: 'c', name: 'c' })
  const C = createHandoff({ transport: c }); const cv = fakeView('doc', null); C.register({}, cv.view)
  assert.equal(A.os.run('handoff.copy'), false)             // two targets and no `to`
  assert.equal(A.os.run('handoff.send', { to: 'c', mode: 'move' }), true)
  await tick()
  assert.equal(cv.content.value, 'D')
  assert.equal(A.v.closed.length, 1)
  assert.equal(A.os.run('handoff.send', { to: 'c', mode: 'copy' }), true)
  await tick()
  assert.equal(A.v.closed.length, 1)                        // a copy
  assert.equal(A.os.run('handoff.send', { to: 'nobody' }), false)
})

test('commands: handoff.cancel returns true only when something was pending', async () => {
  const hub = createMemoryHub({ manual: true })
  const os = createCommands()
  const h = createHandoff({ transport: hub.join({ id: 'a', name: 'a' }), os })
  h.register({}, fakeView('doc', 1).view)
  const bt = hub.join({ id: 'b', name: 'b' }); const B = createHandoff({ transport: bt }); B.register({}, fakeView('doc', null).view)
  hub.flush(); hub.flush(); hub.flush()
  assert.equal(os.run('handoff.cancel'), false)
  assert.equal(os.run('handoff.send'), true)
  await tick()
  assert.equal(os.run('handoff.cancel'), true)
  assert.equal(os.run('handoff.send'), true)               // free again
  h.cancel()
})

test('commands: a busy view or no view starts nothing; destroy removes the commands', async () => {
  const hub = createMemoryHub({ manual: true })
  const os = createCommands()
  const h = createHandoff({ transport: hub.join({ id: 'a', name: 'a' }), os })
  const bt = hub.join({ id: 'b', name: 'b' }); const B = createHandoff({ transport: bt }); B.register({}, fakeView('doc', null).view)
  hub.flush(); hub.flush()
  assert.equal(os.run('handoff.send'), false)               // no view, no target for what is sent
  h.register({}, fakeView('doc', 1).view); hub.flush()
  assert.equal(os.run('handoff.send'), true)
  await tick()
  assert.equal(os.run('handoff.send'), false)               // busy
  h.destroy()
  assert.equal(os.run('handoff.send'), false)
  assert.equal(os.describe().some((d) => d.name.startsWith('handoff.')), false)
})

test('commands: an explicit `commands` target is used, and none means no commands', () => {
  const hub = createMemoryHub()
  const os = createCommands()
  createHandoff({ transport: hub.join({ id: 'a', name: 'a' }), commands: os })
  assert.deepEqual(os.describe().map((d) => d.name).sort(), ['handoff.cancel', 'handoff.copy', 'handoff.send'])
  const bare = createCommands()
  createHandoff({ transport: hub.join({ id: 'b', name: 'b' }), os: { snapshot: () => ({}), restore: () => {} } })
  assert.equal(bare.describe().length, 0)
})
