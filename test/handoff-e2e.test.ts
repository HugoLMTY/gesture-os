// End to end: a real relay over HTTP, two screens with the real commands, layout and panels, a view that crosses.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createCommands } from '../src/commands.ts'
import { createLayoutCore } from '../src/layout/index.ts'
import { createPanelsCore } from '../src/panels/store.ts'
import { createHandoff } from '../src/handoff/core.ts'
import type { Handoff } from '../src/handoff/core.ts'
import type { Transport } from '../src/transport/types.ts'
import { setup, teardown, until } from './relay-fixtures.ts'

const withCleanup = (name: string, fn: () => Promise<void>) => test(name, async () => { try { await fn() } finally { await teardown() } })

const SPEC = {
  version: 1,
  zones: {
    bar: { kind: 'dock', items: ['grid', 'info'] },
    side: { kind: 'rail', collapsible: true, items: ['shade'] },
  },
  items: {
    grid: { type: 'toggle', icon: 'grid', label: 'Grid' },
    shade: { type: 'action', icon: 'sun', label: 'Shade' },
    info: { type: 'panel', icon: 'info', label: 'Info', panel: 'info' },
  },
}

interface Doc { title: string; parts: number[]; camera: { yaw: number; zoom: number } }

/** One screen of an app: its document, its settings, its menus and its windows, on a transport. */
function screen(transport: Transport, host: { width: number; height: number }, doc: Doc | null) {
  const settings = { exposure: 1, grid: false, shade: 'flat' }
  const state = { doc, closed: 0 }
  const os = createCommands({ mac: false })
  os.value('exposure', { get: () => settings.exposure, set: (v) => { settings.exposure = v }, range: [0, 4] })
  os.toggle('grid', { get: () => settings.grid, set: (v) => { settings.grid = v } })
  os.choice('shade', { options: ['flat', 'smooth', 'wire'], get: () => settings.shade, set: (v) => { settings.shade = v } })
  const panels = createPanelsCore({ autosave: false })
  panels.setHostBox(host)
  const info = panels.define({ id: 'info', width: 200 })
  panels.reportGeometry('info', { width: 200, height: 100 })
  const layout = createLayoutCore(SPEC, { commands: os })
  const handoff: Handoff = createHandoff({ transport, os, layout, panels, size: () => host })
  const key = {}
  handoff.register(key, {
    kind: 'doc',
    serialize: () => state.doc,
    hydrate: (c) => { state.doc = c as Doc },
    close: () => { state.doc = null; state.closed++ },
  })
  return { settings, state, os, panels, info, layout, handoff, key, host }
}

withCleanup('handoff over the relay: a move carries the content, the settings, the menus and the windows', async () => {
  const { join } = await setup()
  const mac = screen(join('u1', 'Mac'), { width: 1000, height: 800 }, { title: 'Bench', parts: [1, 2, 3], camera: { yaw: 0.4, zoom: 2 } })
  const phone = screen(join('u1', 'Phone'), { width: 500, height: 400 }, null)
  await until(() => mac.handoff.targets().length === 1 && phone.handoff.targets().length === 1, 'targets')
  assert.deepEqual(mac.handoff.targets().map((t) => [t.name, t.kind, t.kinds]), [['Phone', 'own', ['doc']]])

  // The person sets the Mac up: settings, a collapsed zone, a window moved to the bottom right, dimmed and pinned.
  mac.os.restore({ values: { exposure: 2.5 }, toggles: { grid: true }, choices: { shade: 'wire' } })
  mac.layout.setCollapsed('side', true)
  assert.equal(mac.layout.snapshot().collapsed.side, true)
  mac.info.moveTo(800, 700)
  mac.info.setOpacity(0.5)
  mac.info.pin()
  assert.deepEqual(mac.os.snapshot(), { values: { exposure: 2.5 }, toggles: { grid: true }, choices: { shade: 'wire' } })

  const seen: string[] = []
  phone.handoff.on('received', (e) => seen.push(`${e.mode}:${e.kind}:${e.peer.name}`))
  const r = await mac.handoff.send(mac.handoff.targets()[0].id)
  assert.equal(r.ok, true)
  assert.equal(r.ok && r.mode, 'move')

  // The source let go of it only once the target confirmed.
  assert.equal(mac.state.doc, null)
  assert.equal(mac.state.closed, 1)
  // The target shows the same thing.
  assert.deepEqual(phone.state.doc, { title: 'Bench', parts: [1, 2, 3], camera: { yaw: 0.4, zoom: 2 } })
  assert.deepEqual(phone.settings, { exposure: 2.5, grid: true, shade: 'wire' })
  assert.deepEqual(phone.os.snapshot(), mac.os.snapshot())
  assert.equal(phone.layout.snapshot().collapsed.side, true)
  assert.equal(phone.info.state.opacity, 0.5)
  assert.equal(phone.info.state.pinned, true)
  // The window sat flush in the bottom right corner of a 1000 x 800 host: it sits flush in the corner of 500 x 400.
  const m = mac.info.rect, p = phone.info.rect
  assert.equal(mac.host.width - (m.x + m.width), phone.host.width - (p.x + p.width))
  assert.equal(mac.host.height - (m.y + m.height), phone.host.height - (p.y + p.height))
  assert.deepEqual(seen, ['move:doc:Mac'])
})

withCleanup('handoff over the relay: a copy keeps the view on the source, and each side then lives its own life', async () => {
  const { join } = await setup()
  const mac = screen(join('u1', 'Mac'), { width: 1000, height: 800 }, { title: 'Bench', parts: [1], camera: { yaw: 0, zoom: 1 } })
  const phone = screen(join('u1', 'Phone'), { width: 500, height: 400 }, null)
  await until(() => mac.handoff.targets().length === 1 && phone.handoff.targets().length === 1, 'targets')
  mac.os.restore({ toggles: { grid: true } })
  const r = await mac.handoff.copy(mac.handoff.targets()[0].id)
  assert.equal(r.ok && r.mode, 'copy')
  assert.equal(mac.state.closed, 0)
  assert.deepEqual(mac.state.doc, phone.state.doc)
  assert.equal(phone.settings.grid, true)
  // A change after the copy stays where it was made (the live link is another lot).
  phone.os.restore({ toggles: { grid: false } })
  assert.equal(mac.settings.grid, true)
  // And the copy can come back as a move.
  phone.state.doc!.title = 'Bench, edited'
  const back = await phone.handoff.send(phone.handoff.targets()[0].id)
  assert.equal(back.ok, true)
  assert.equal(mac.state.doc!.title, 'Bench, edited')
  assert.equal(mac.settings.grid, false)
  assert.equal(phone.state.doc, null)
})

withCleanup('handoff over the relay: another account is never a target, and a target that leaves is gone', async () => {
  const { join } = await setup()
  const mine = screen(join('u1', 'Mac'), { width: 1000, height: 800 }, { title: 'Mine', parts: [], camera: { yaw: 0, zoom: 1 } })
  const theirs = screen(join('u2', 'Stranger'), { width: 500, height: 400 }, null)
  const phoneTransport = join('u1', 'Phone')
  const phone = screen(phoneTransport, { width: 500, height: 400 }, null)
  await until(() => mine.handoff.targets().length === 1, 'own target')
  assert.deepEqual(mine.handoff.targets().map((t) => t.name), ['Phone'])
  assert.deepEqual(theirs.handoff.targets(), [])
  const stranger = await mine.handoff.send('not-a-peer')
  assert.equal(!stranger.ok && stranger.reason, 'no-target')
  assert.equal(theirs.state.doc, null)

  phone.handoff.destroy()
  phoneTransport.close()
  await until(() => mine.handoff.targets().length === 0, 'target gone')
  const gone = await mine.handoff.send(phoneTransport.self.id)
  assert.equal(!gone.ok && gone.reason, 'no-target')
  assert.deepEqual(mine.state.doc!.title, 'Mine')
})

withCleanup('handoff over a bridge: two accounts, a code, a view copied by value both ways, and nothing after the bridge closes', async () => {
  const { join } = await setup()
  const owner = join('u1', 'Owner Mac')
  const guest = join('u2', 'Guest Phone')
  const log: string[] = []
  const side = (transport: typeof owner, doc: { title: string } | null) => {
    const state = { doc }
    const handoff = createHandoff({ transport })
    handoff.register({}, {
      kind: 'doc',
      // Through a bridge the other screen does not share the account: send the content, not a reference to it.
      serialize: (ctx) => { log.push(`serialize:${ctx.target.kind}`); return state.doc && { title: state.doc.title, by: 'value' } },
      hydrate: (c, ctx) => { log.push(`hydrate:${ctx.source.kind}`); state.doc = c as { title: string } },
    })
    return { state, handoff }
  }
  const a = side(owner, { title: 'Bench' })
  const b = side(guest, null)
  await until(() => owner.status === 'open' && guest.status === 'open', 'open')
  assert.deepEqual(a.handoff.targets(), [])                            // before the bridge: nobody

  const offer = await owner.bridge.offer()
  assert.ok(offer.ok)
  await guest.bridge.join(offer.ok ? offer.code : '')
  await until(() => owner.bridge.requests().length === 1, 'request')
  assert.equal((await a.handoff.send('anyone')).ok, false)             // nothing travels before the acceptance
  assert.equal(b.state.doc, null)
  await owner.bridge.accept(owner.bridge.requests()[0].id)
  await until(() => a.handoff.targets().length === 1 && b.handoff.targets().length === 1, 'targets')
  assert.deepEqual(a.handoff.targets().map((t) => [t.name, t.kind, t.kinds]), [['Guest Phone', 'bridge', ['doc']]])

  const r = await a.handoff.copy(a.handoff.targets()[0].id)
  assert.equal(r.ok && r.mode, 'copy')
  assert.deepEqual(b.state.doc, { title: 'Bench', by: 'value' })
  assert.deepEqual(a.state.doc, { title: 'Bench' })
  b.state.doc = { title: 'Bench, edited by the guest' }
  const back = await b.handoff.copy(b.handoff.targets()[0].id)
  assert.equal(back.ok, true)
  assert.equal(a.state.doc?.title, 'Bench, edited by the guest')
  assert.deepEqual(log, ['serialize:bridge', 'hydrate:bridge', 'serialize:bridge', 'hydrate:bridge'])

  assert.equal(await guest.bridge.close(owner.self.id), true)
  await until(() => a.handoff.targets().length === 0 && b.handoff.targets().length === 0, 'no targets')
  assert.equal((await a.handoff.send(guest.self.id)).ok, false)
  assert.equal((await b.handoff.send(owner.self.id)).ok, false)
})
