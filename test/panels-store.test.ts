import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createPanelsCore, type PanelsCoreOptions } from '../src/panels/store.ts'
import { resolvePanelsConfig } from '../src/panels/config.ts'
import { defaultLayout, type PanelLayout } from '../src/panels/layout.ts'
import type { PanelStore, StoreResult } from '../src/panels/stores.ts'

function fakeTimers() {
  let now = 0
  let id = 0
  const jobs = new Map<number, { at: number; fn: () => void }>()
  return {
    setTimeout: (fn: () => void, ms: number) => { jobs.set(++id, { at: now + ms, fn }); return id },
    clearTimeout: (h: number) => { jobs.delete(h) },
    tick(ms: number) {
      now += ms
      for (const [k, j] of [...jobs]) if (j.at <= now) { jobs.delete(k); j.fn() }
    },
    get count() { return jobs.size },
  }
}

function memoryStore(initial: Record<string, unknown> = {}) {
  const calls: Record<string, PanelLayout>[] = []
  let result: StoreResult = 'saved'
  const store: PanelStore & { calls: typeof calls; setResult(r: StoreResult): void } = {
    calls,
    setResult(r) { result = r },
    load: () => initial,
    async save(_scope, changed) { calls.push(changed); return result },
  }
  return store
}

const HOST = { width: 800, height: 600 }
const make = (o: PanelsCoreOptions = {}) => createPanelsCore({ autosave: false, ...o })
const tick = () => new Promise((r) => setImmediate(r))

test('define is idempotent and updates the definition', () => {
  const core = make()
  const a = core.define({ id: 'a', width: 200 })
  const again = core.define({ id: 'a', arrangeOrder: 3 })
  assert.equal(a, again)
  assert.equal(a.def.width, 200)
  assert.equal(a.def.arrangeOrder, 3)
  assert.equal(core.list().length, 1)
  assert.equal(core.get('a'), a)
  assert.equal(core.get('zz'), undefined)
  assert.throws(() => core.define({ id: '' }))
})

test('def.initial applies to a never-saved panel and counts as the saved baseline (not dirty)', () => {
  const core = make()
  const p = core.define({ id: 'a', initial: { collapsed: true, opacity: 0.8 } })
  assert.equal(p.state.collapsed, true)
  assert.equal(p.state.opacity, 0.8)
  assert.equal(core.dirty, false)
  p.collapse(false)
  assert.equal(core.dirty, true)
  core.revert()
  assert.equal(p.state.collapsed, true)
})

test('state exposes layout, order, auto and flags; setStatus updates the flags', () => {
  const core = make()
  const p = core.define({ id: 'a' })
  assert.deepEqual(p.state, { ...defaultLayout(), order: 1, auto: true, canGrow: { right: true, bottom: true }, dragging: false, resizing: false, ready: false, out: false })
  p.setStatus({ dragging: true, ready: true })
  assert.equal(p.state.dragging, true)
  assert.equal(p.state.ready, true)
})

test('bringToFront changes the order, not the dirty state', () => {
  const core = make()
  const a = core.define({ id: 'a' })
  const b = core.define({ id: 'b' })
  assert.ok(b.state.order > a.state.order)
  a.bringToFront()
  assert.ok(a.state.order > b.state.order)
  assert.equal(core.dirty, false)
})

test('show brings a hidden panel to front; toggle flips visibility', () => {
  const core = make()
  const a = core.define({ id: 'a' })
  const b = core.define({ id: 'b' })
  a.hide()
  assert.equal(a.state.visible, false)
  a.toggle()
  assert.equal(a.state.visible, true)
  assert.ok(a.state.order > b.state.order)
})

test('moveTo clamps into the host once host and size are known, with optional snap', () => {
  const core = make()
  const p = core.define({ id: 'a' })
  core.setHostBox(HOST)
  core.reportGeometry('a', { width: 200, height: 100 })
  p.moveTo(-50, 9999)
  assert.deepEqual({ x: p.state.x, y: p.state.y }, { x: 8, y: 492 })
  p.moveTo(20, 300, { snap: true })
  assert.deepEqual({ x: p.state.x, y: p.state.y }, { x: 8, y: 300 })
  p.moveTo(300.4, 300.6)
  assert.deepEqual({ x: p.state.x, y: p.state.y }, { x: 300, y: 301 })
  p.moveBy(10, -1)
  assert.deepEqual({ x: p.state.x, y: p.state.y }, { x: 310, y: 300 })
  assert.equal(p.state.auto, false)
})

test('moveTo ignores non-finite input; without a host the value is stored as is', () => {
  const core = make()
  const p = core.define({ id: 'a' })
  p.moveTo(NaN, 3)
  assert.equal(p.state.x, null)
  p.moveTo(-40, 5000)
  assert.deepEqual({ x: p.state.x, y: p.state.y }, { x: -40, y: 5000 })
})

test('rect is the displayed clamped position: draft keeps the raw value', () => {
  const core = make()
  const p = core.define({ id: 'a', initial: { x: 5000, y: 5000 } })
  core.setHostBox(HOST)
  core.reportGeometry('a', { width: 200, height: 100 })
  assert.deepEqual(p.rect, { x: 592, y: 492, width: 200, height: 100 })
  assert.equal(p.state.x, 5000)
  core.setHostBox({ width: 1200, height: 900 })
  assert.deepEqual(p.rect, { x: 992, y: 792, width: 200, height: 100 })
})

test('grip clamp keeps only a grip of the panel inside the host', () => {
  const core = make()
  const p = core.define({ id: 'a', clamp: { grip: 40 }, initial: { x: -1000, y: 9999 } })
  core.setHostBox(HOST)
  core.reportGeometry('a', { width: 200, height: 100 })
  assert.deepEqual({ x: p.rect.x, y: p.rect.y }, { x: -160, y: 560 })
})

test('auto positions: arranged in arrangeOrder, collisions avoided, keepOut respected', () => {
  const core = make({ keepOut: (h) => [{ x: 0, y: 0, width: 56, height: h.height }] })
  const a = core.define({ id: 'a', arrangeOrder: 2, defaultPosition: { anchor: 'top-left', x: 8, y: 8 } })
  const b = core.define({ id: 'b', arrangeOrder: 1, defaultPosition: { anchor: 'top-left', x: 8, y: 8 } })
  core.setHostBox(HOST)
  core.reportGeometry('a', { width: 200, height: 100 })
  core.reportGeometry('b', { width: 200, height: 100 })
  assert.deepEqual({ x: b.rect.x, y: b.rect.y }, { x: 56, y: 8 })
  assert.notDeepEqual({ x: a.rect.x, y: a.rect.y }, { x: b.rect.x, y: b.rect.y })
  const ra = a.rect, rb = b.rect
  const overlap = ra.x < rb.x + rb.width && ra.x + ra.width > rb.x && ra.y < rb.y + rb.height && ra.y + ra.height > rb.y
  assert.equal(overlap, false)
  // Forgetting b's geometry frees its place: a slides in.
  core.forgetGeometry('b')
  assert.deepEqual({ x: a.rect.x, y: a.rect.y }, { x: 56, y: 8 })
})

test('auto positions: hidden panels are not placed, anchored defaults are honoured', () => {
  const core = make()
  const a = core.define({ id: 'a', defaultPosition: { anchor: 'bottom-right', x: 8, y: 8 } })
  core.setHostBox(HOST)
  core.reportGeometry('a', { width: 200, height: 100 })
  assert.deepEqual({ x: a.rect.x, y: a.rect.y }, { x: 592, y: 492 })
  const b = core.define({ id: 'b' })
  core.reportGeometry('b', { width: 200, height: 100 })
  b.hide()
  core.reportGeometry('a', { width: 200, height: 100 })
  assert.deepEqual({ x: b.rect.x, y: b.rect.y }, { x: 8, y: 8 })
})

test('resizeTo freezes an auto position, clamps to bounds and to the host', () => {
  const core = make()
  const p = core.define({ id: 'a', minWidth: 150 })
  core.setHostBox(HOST)
  core.reportGeometry('a', { width: 200, height: 100 })
  p.resizeTo(10, 10)
  assert.equal(p.state.width, 150)
  assert.equal(p.state.height, 96)
  assert.deepEqual({ x: p.state.x, y: p.state.y }, { x: 8, y: 8 })
  p.resizeTo(9999, 9999)
  assert.equal(p.state.width, 800 - 8 - 8)
  assert.equal(p.state.height, 600 - 8 - 8)
  p.resizeTo(300)
  assert.equal(p.state.width, 300)
  assert.equal(p.state.height, 584)
  p.resetSize()
  assert.equal(p.state.width, null)
  assert.equal(p.state.height, null)
  p.resetPosition()
  assert.equal(p.state.auto, true)
})

test('setOpacity clamps with the config bounds; pin/collapse toggle and accept a value', () => {
  const core = make({ config: resolvePanelsConfig({ panels: { minOpacity: 0.5 } }) })
  const p = core.define({ id: 'a' })
  p.setOpacity(0.1)
  assert.equal(p.state.opacity, 0.5)
  p.setOpacity(9)
  assert.equal(p.state.opacity, 1)
  p.pin()
  assert.equal(p.state.pinned, true)
  p.pin(true)
  assert.equal(p.state.pinned, true)
  p.pin(false)
  assert.equal(p.state.pinned, false)
  p.collapse()
  assert.equal(p.state.collapsed, true)
  p.collapse()
  assert.equal(p.state.collapsed, false)
})

test('config can be a function read at every use', () => {
  let margin = 8
  const core = make({ config: () => resolvePanelsConfig({ panels: { margin } }) })
  const p = core.define({ id: 'a' })
  core.setHostBox(HOST)
  core.reportGeometry('a', { width: 200, height: 100 })
  p.moveTo(0, 0)
  assert.equal(p.state.x, 8)
  margin = 20
  p.moveTo(0, 0)
  assert.equal(p.state.x, 20)
})

test('draft vs saved: dirty, revert and the dirty event', async () => {
  const store = memoryStore()
  const core = make({ store })
  const p = core.define({ id: 'a' })
  const dirties: boolean[] = []
  core.on('dirty', (d) => dirties.push(d))
  assert.equal(core.dirty, false)
  p.collapse(true)
  assert.equal(core.dirty, true)
  p.collapse(false) // back to the saved value: clean again
  assert.equal(core.dirty, false)
  p.pin(true)
  core.revert()
  assert.equal(p.state.pinned, false)
  assert.deepEqual(dirties, [true, false, true, false])
  assert.equal(await core.save(), 'nothing')
  assert.equal(store.calls.length, 0)
})

test('save sends only changed panels, complete entries; the order is not persisted', async () => {
  const store = memoryStore()
  const core = make({ store, scope: 'game:1' })
  const a = core.define({ id: 'a' })
  core.define({ id: 'b' })
  a.moveTo(40, 50)
  a.bringToFront()
  const events: string[] = []
  core.on('saved', (r) => events.push(r))
  assert.equal(await core.save(), 'saved')
  assert.equal(core.dirty, false)
  assert.deepEqual(Object.keys(store.calls[0]!), ['a'])
  assert.deepEqual(store.calls[0]!.a, { ...defaultLayout(), x: 40, y: 50 })
  assert.deepEqual(events, ['saved'])
  assert.equal(await core.save(), 'nothing')
  // revert after save goes back to the new saved layout
  a.moveTo(1, 1)
  core.revert()
  assert.equal(a.state.x, 40)
})

test('save without a store just validates the draft', async () => {
  const core = make()
  const p = core.define({ id: 'a' })
  p.hide()
  assert.equal(await core.save(), 'saved')
  assert.equal(core.dirty, false)
})

test('offline save: draft is validated, the panel stays pending and is resent with the next save', async () => {
  const store = memoryStore()
  store.setResult('offline')
  const core = make({ store })
  const a = core.define({ id: 'a' })
  const b = core.define({ id: 'b' })
  a.pin(true)
  assert.equal(await core.save(), 'offline')
  assert.equal(core.dirty, false)
  store.setResult('saved')
  b.pin(true)
  assert.equal(await core.save(), 'saved')
  assert.deepEqual(Object.keys(store.calls[1]!).sort(), ['a', 'b'])
  assert.equal(await core.save(), 'nothing')
})

test('a store that throws on save is treated as offline', async () => {
  const store: PanelStore = { load: () => ({}), save: async () => { throw new Error('down') } }
  const core = make({ store })
  core.define({ id: 'a' }).pin(true)
  assert.equal(await core.save(), 'offline')
})

test('onSynced clears the pending flag so a later load can update the panel', async () => {
  let notify: (scope: string, ids: string[]) => void = () => {}
  let serverData: Record<string, unknown> = {}
  const store: PanelStore = {
    load: () => serverData,
    save: async () => 'offline',
    onSynced: (fn) => { notify = fn; return () => {} },
  }
  const core = make({ store })
  const a = core.define({ id: 'a' })
  a.pin(true)
  await core.save()
  serverData = { a: { pinned: false } }
  await core.reload()
  assert.equal(a.state.pinned, true) // pending wins over the server
  notify('default', ['a'])
  await core.reload()
  assert.equal(a.state.pinned, false)
})

test('rearrange clears chosen positions (a draft), emits arranged, canRearrange follows', () => {
  const core = make()
  const a = core.define({ id: 'a' })
  const b = core.define({ id: 'b' })
  assert.equal(core.canRearrange, false)
  a.moveTo(30, 30)
  b.moveTo(60, 60)
  assert.equal(core.canRearrange, true)
  let arranged = 0
  core.on('arranged', () => { arranged += 1 })
  core.rearrange()
  assert.equal(a.state.auto, true)
  assert.equal(b.state.auto, true)
  assert.equal(core.canRearrange, false)
  assert.equal(arranged, 1)
  assert.equal(core.dirty, false) // never saved with positions, so back to the baseline
  a.moveTo(30, 30)
  core.rearrange()
  assert.equal(core.dirty, false)
})

test('rearrange after a save is dirty and revert restores the saved positions', async () => {
  const core = make({ store: memoryStore() })
  const a = core.define({ id: 'a' })
  a.moveTo(30, 40)
  await core.save()
  core.rearrange()
  assert.equal(core.dirty, true)
  core.revert()
  assert.deepEqual({ x: a.state.x, y: a.state.y }, { x: 30, y: 40 })
})

test('load: the saved layout applies to panels defined before and after the answer', async () => {
  const store = memoryStore({ a: { x: 10, y: 20, pinned: true }, b: { collapsed: true } })
  const core = make({ store })
  const a = core.define({ id: 'a' })
  await core.ready
  const b = core.define({ id: 'b' })
  assert.deepEqual({ x: a.state.x, y: a.state.y, pinned: a.state.pinned }, { x: 10, y: 20, pinned: true })
  assert.equal(b.state.collapsed, true)
  assert.equal(core.dirty, false)
})

test('load: a sync store answers before define returns; garbage entries are ignored', () => {
  const store = memoryStore({ a: { pinned: true }, junk: 5, '__proto__': { pinned: true } })
  const core = make({ store })
  const a = core.define({ id: 'a' })
  assert.equal(a.state.pinned, true)
  assert.equal(core.define({ id: 'junk' }).state.pinned, false)
  assert.equal(({} as any).pinned, undefined)
})

test('load: a draft edited before the answer is kept, the saved layout is updated', async () => {
  let release!: (v: Record<string, unknown>) => void
  const store: PanelStore = {
    load: () => new Promise((r) => { release = r }),
    save: async () => 'saved',
  }
  const core = make({ store })
  const a = core.define({ id: 'a' })
  const b = core.define({ id: 'b' })
  a.moveTo(77, 88) // edited before the answer
  release({ a: { x: 1, y: 2, collapsed: true }, b: { x: 3, y: 4 } })
  await core.ready
  assert.deepEqual({ x: a.state.x, y: a.state.y, collapsed: a.state.collapsed }, { x: 77, y: 88, collapsed: false })
  assert.deepEqual({ x: b.state.x, y: b.state.y }, { x: 3, y: 4 })
  assert.equal(core.dirty, true) // a differs from what the server said
  core.revert()
  assert.deepEqual({ x: a.state.x, y: a.state.y, collapsed: a.state.collapsed }, { x: 1, y: 2, collapsed: true })
})

test('load: loadCached applies first, then the remote answer', async () => {
  let release!: (v: Record<string, unknown>) => void
  const store: PanelStore = {
    loadCached: () => ({ a: { pinned: true } }),
    load: () => new Promise((r) => { release = r }),
    save: async () => 'saved',
  }
  const core = make({ store })
  const a = core.define({ id: 'a' })
  assert.equal(a.state.pinned, true)
  await tick()
  release({ a: { pinned: false } })
  await core.ready
  assert.equal(a.state.pinned, false)
})

test('load failure: ready still resolves, reload retries', async () => {
  let fail = true
  const store: PanelStore = {
    load: async () => { if (fail) throw new Error('down'); return { a: { pinned: true } } },
    save: async () => 'saved',
  }
  const core = make({ store })
  const a = core.define({ id: 'a' })
  await core.ready
  assert.equal(a.state.pinned, false)
  fail = false
  await core.reload()
  assert.equal(a.state.pinned, true)
})

test('load: values are sanitized with the config bounds', async () => {
  const store = memoryStore({ a: { width: 5, opacity: 0, x: 'bad', y: 1 } })
  const core = make({ store, config: resolvePanelsConfig({ panels: { minWidth: 200, minOpacity: 0.6 } }) })
  const a = core.define({ id: 'a' })
  await core.ready
  assert.equal(a.state.width, 200)
  assert.equal(a.state.opacity, 0.6)
  assert.equal(a.state.x, null)
})

test('autosave: debounced save after a change, restarted by further changes', async () => {
  const t = fakeTimers()
  const store = memoryStore()
  const core = createPanelsCore({ store, autosave: true, autosaveMs: 100, setTimeout: t.setTimeout, clearTimeout: t.clearTimeout })
  const a = core.define({ id: 'a' })
  a.moveTo(10, 10)
  t.tick(60)
  a.moveTo(20, 20)
  t.tick(60)
  assert.equal(store.calls.length, 0)
  t.tick(50)
  await tick()
  assert.equal(store.calls.length, 1)
  assert.equal(store.calls[0]!.a!.x, 20)
  assert.equal(core.dirty, false)
})

test('autosave waits for the end of a drag (status flags)', async () => {
  const t = fakeTimers()
  const store = memoryStore()
  const core = createPanelsCore({ store, autosave: true, autosaveMs: 100, setTimeout: t.setTimeout, clearTimeout: t.clearTimeout })
  const a = core.define({ id: 'a' })
  a.setStatus({ dragging: true })
  a.moveTo(10, 10)
  t.tick(500)
  await tick()
  assert.equal(store.calls.length, 0)
  a.setStatus({ dragging: false })
  t.tick(100)
  await tick()
  assert.equal(store.calls.length, 1)
})

test('autosave: false never saves by itself; a manual save cancels a pending autosave', async () => {
  const t = fakeTimers()
  const store = memoryStore()
  const manual = createPanelsCore({ store, autosave: false, setTimeout: t.setTimeout, clearTimeout: t.clearTimeout })
  manual.define({ id: 'a' }).moveTo(1, 1)
  assert.equal(t.count, 0)
  const auto = createPanelsCore({ store, autosaveMs: 100, setTimeout: t.setTimeout, clearTimeout: t.clearTimeout })
  auto.define({ id: 'b' }).moveTo(1, 1)
  assert.equal(t.count, 1)
  await auto.save()
  assert.equal(t.count, 0)
  t.tick(1000)
  await tick()
  assert.equal(store.calls.length, 1)
})

test('events: change fires with affected ids; panel events move/resize/show/hide', () => {
  const core = make()
  const a = core.define({ id: 'a' })
  core.setHostBox(HOST)
  core.reportGeometry('a', { width: 200, height: 100 })
  const seen: string[] = []
  const ids: string[][] = []
  for (const t of ['change', 'move', 'resize', 'show', 'hide'] as const) a.on(t, () => seen.push(t))
  core.on('change', (e) => ids.push(e.ids))
  a.moveTo(100, 100)
  assert.deepEqual(seen, ['change', 'move'])
  seen.length = 0
  a.resizeTo(300)
  assert.deepEqual(seen, ['change']) // the displayed size comes from measurement, which did not change yet
  seen.length = 0
  core.reportGeometry('a', { width: 300, height: 100 })
  assert.deepEqual(seen, ['change', 'resize'])
  seen.length = 0
  a.hide()
  assert.deepEqual(seen, ['change', 'hide'])
  seen.length = 0
  a.show()
  assert.deepEqual(seen, ['change', 'show'])
  assert.ok(ids.every((x) => x.includes('a')))
  seen.length = 0
  a.moveTo(100, 100) // no change at all: no event
  assert.deepEqual(seen, [])
})

test('listeners can be removed; destroy silences everything', () => {
  const core = make()
  const a = core.define({ id: 'a' })
  let n = 0
  const off = a.on('change', () => { n += 1 })
  a.pin(true)
  off()
  a.pin(false)
  assert.equal(n, 1)
  core.on('change', () => { n += 100 })
  core.destroy()
  a.pin(true)
  assert.equal(n, 1)
})

test('reportGeometry without change does not notify; host update recomputes auto positions', () => {
  const core = make()
  const a = core.define({ id: 'a', defaultPosition: { anchor: 'bottom-right', x: 8, y: 8 } })
  core.setHostBox(HOST)
  core.reportGeometry('a', { width: 200, height: 100 })
  let n = 0
  a.on('change', () => { n += 1 })
  core.reportGeometry('a', { width: 200, height: 100 })
  core.setHostBox({ ...HOST })
  assert.equal(n, 0)
  core.setHostBox({ width: 1000, height: 700 })
  assert.equal(n, 1)
  assert.deepEqual({ x: a.rect.x, y: a.rect.y }, { x: 792, y: 592 })
  assert.deepEqual(core.hostBox, { width: 1000, height: 700 })
  core.setHostBox(null)
  assert.equal(core.hostBox, null)
})

test('remove forgets a panel but keeps its saved layout', async () => {
  const core = make({ store: memoryStore() })
  const a = core.define({ id: 'a' })
  a.moveTo(5, 6)
  await core.save()
  core.remove('a')
  assert.equal(core.get('a'), undefined)
  assert.equal(core.define({ id: 'a' }).state.x, 5)
})

test('update patches the definition without changing the id', () => {
  const core = make()
  const a = core.define({ id: 'a', width: 100 })
  a.update({ id: 'other', width: 150, resize: 'xy' })
  assert.equal(a.id, 'a')
  assert.equal(a.def.width, 150)
  assert.equal(a.def.resize, 'xy')
})

test('orders stay 1..n: bringing to the front renumbers, removing a panel closes the gap', () => {
  const core = make()
  const ps = ['a', 'b', 'c', 'd'].map((id) => core.define({ id }))
  for (let i = 0; i < 100; i++) ps[i % 4]!.bringToFront()
  assert.deepEqual(ps.map((p) => p.state.order).sort(), [1, 2, 3, 4])
  ps[1]!.bringToFront()
  assert.equal(ps[1]!.state.order, 4)
  const top = ps[2]!
  top.bringToFront()
  core.remove('a')
  assert.deepEqual(['b', 'c', 'd'].map((id) => core.get(id)!.state.order).sort(), [1, 2, 3])
  assert.equal(top.state.order, 3)
  const e = core.define({ id: 'e' })
  assert.equal(e.state.order, 4)
})

test('relayout() reads keepOut again and moves only the automatic panels; the draft stays clean', () => {
  let zones: { x: number; y: number; width: number; height: number }[] = []
  const core = make({ keepOut: () => zones })
  const a = core.define({ id: 'a' })
  const b = core.define({ id: 'b' })
  core.setHostBox(HOST)
  core.reportGeometry('a', { width: 200, height: 100 })
  core.reportGeometry('b', { width: 200, height: 100 })
  b.moveTo(400, 300)
  const seen: string[][] = []
  core.on('change', (e) => seen.push(e.ids))
  core.relayout()
  assert.equal(seen.length, 0) // nothing changed
  zones = [{ x: 0, y: 0, width: 100, height: 600 }]
  core.relayout()
  assert.equal(a.rect.x, 100)
  assert.deepEqual({ x: b.rect.x, y: b.rect.y }, { x: 400, y: 300 })
  assert.deepEqual(seen.flat(), ['a'])
})
