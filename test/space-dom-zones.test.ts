import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createApps } from '../src/apps/index.ts'
import { elementBox } from '../src/apps/dom.ts'
import { createSpace, createSpaceStage } from '../src/space/index.ts'
import type { SpaceEvents, SpacePage } from '../src/space/index.ts'
import type { AppPlacer } from '../src/apps/index.ts'
import { createAirPointer } from '../src/air.ts'
import { page, win, zone } from './space-fixtures.ts'
import { probeApp } from './apps-fixtures.ts'

class FakeEl {
  attrs = new Map<string, string>()
  props = new Map<string, string>()
  children: FakeEl[] = []
  parentNode: FakeEl | null = null
  ownerDocument: any
  rect = { left: 0, top: 0, width: 0, height: 0 }
  clientWidth = 0
  clientHeight = 0
  clientLeft = 0
  clientTop = 0
  listeners = new Map<string, Set<(e: any) => void>>()
  captured = new Set<number>()
  style = { setProperty: (n: string, v: string) => { this.props.set(n, v) }, removeProperty: (n: string) => { this.props.delete(n) } }
  tag: string
  constructor(tag = 'div', doc?: unknown) { this.tag = tag; this.ownerDocument = doc }
  setAttribute(n: string, v: string) { this.attrs.set(n, v) }
  getAttribute(n: string) { return this.attrs.get(n) ?? null }
  removeAttribute(n: string) { this.attrs.delete(n) }
  appendChild(c: FakeEl) { c.parentNode = this; this.children.push(c); return c }
  removeChild(c: FakeEl) { const i = this.children.indexOf(c); if (i >= 0) this.children.splice(i, 1); c.parentNode = null; return c }
  getBoundingClientRect() { return this.rect }
  closest(sel: string): FakeEl | null {
    const name = sel.slice(1, -1)
    for (let e: FakeEl | null = this; e; e = e.parentNode) if (e.attrs.has(name)) return e
    return null
  }
  addEventListener(t: string, fn: (e: any) => void) { (this.listeners.get(t) ?? this.listeners.set(t, new Set()).get(t)!).add(fn) }
  removeEventListener(t: string, fn: (e: any) => void) { this.listeners.get(t)?.delete(fn) }
  setPointerCapture(id: number) { this.captured.add(id) }
  hasPointerCapture(id: number) { return this.captured.has(id) }
  releasePointerCapture(id: number) { this.captured.delete(id) }
  fire(t: string, e: Record<string, unknown> = {}) {
    const ev = { button: 0, pointerId: 1, altKey: false, buttons: 0, target: this, defaultPrevented: false, preventDefault() { this.defaultPrevented = true }, ...e }
    for (const fn of [...(this.listeners.get(t) ?? [])]) fn(ev)
    return ev
  }
}
class FakeObserver {
  static all: FakeObserver[] = []
  watched = new Set<unknown>()
  cb: (entries: { target: unknown }[]) => void
  constructor(cb: (entries: { target: unknown }[]) => void) { this.cb = cb; FakeObserver.all.push(this) }
  observe(el: unknown) { this.watched.add(el) }
  unobserve(el: unknown) { this.watched.delete(el) }
  disconnect() { this.watched.clear() }
  fire(el: unknown) { this.cb([{ target: el }]) }
}

const view = { width: 1000, height: 800 }
/** What the stage gives to the embeds, in order: `place <run> <zone> <el|null>`, `placer <run> <set|null>`. */
function rig(p: SpacePage, o: { profile?: 'desktop' | 'wall' | 'phone'; offset?: { left: number; top: number } } = {}) {
  FakeObserver.all = []
  const doc = { createElement: (tag: string) => new FakeEl(tag, doc) }
  const host = new FakeEl('div', doc)
  host.clientWidth = view.width
  host.clientHeight = view.height
  if (o.offset) host.rect = { ...host.rect, ...o.offset }
  const apps = createApps({ box: (run, el) => elementBox(run, el as never) })
  const log: string[] = []
  const placers = new Map<string, AppPlacer | null>()
  const make = apps.embed.bind(apps)
  ;(apps as any).embed = (...args: Parameters<typeof make>) => {
    const embed = make(...args)
    const place = embed.place.bind(embed)
    const setPlacer = embed.setPlacer.bind(embed)
    ;(embed as any).place = (zone: string, el: FakeEl | null) => { log.push(`place ${embed.run} ${zone} ${el ? (el.attrs.get('data-gos-space-body') !== undefined ? 'window' : el.attrs.get('data-body') ?? 'node') : 'null'}`); place(zone, el as never) }
    ;(embed as any).setPlacer = (pl: AppPlacer | null) => { log.push(`placer ${embed.run} ${pl ? 'set' : 'null'}`); placers.set(embed.run, pl); setPlacer(pl) }
    return embed
  }
  apps.register(probeApp('clock').def)
  const space = createSpace({ page: p, profile: o.profile ?? 'desktop', view, apps })
  const events: { type: string; e: any }[] = []
  for (const t of ['commit', 'grab', 'refused'] as const) space.on(t, (e: SpaceEvents[typeof t]) => { events.push({ type: t, e }) })
  const nodeOf = (id: string) => host.children.find((c) => c.getAttribute('data-gos-space') === id)!
  const win_: any = { document: doc, ResizeObserver: FakeObserver }
  return { doc, host, win: win_, apps, space, log, placers, events, nodeOf, ro: () => FakeObserver.all[0]!, commits: () => events.filter((x) => x.type === 'commit').map((x) => x.e) }
}
const start = (r: ReturnType<typeof rig>, o: Parameters<typeof createSpaceStage>[2] = {}) => createSpaceStage(r.host as never, r.space, { window: r.win, ...o })
const withZone = () => page([win('a'), zone('z', 'a', { width: null, height: null, at: { to: 'page', corner: 'top-left', x: 400, y: 300 } })])

test('the node of a zone is given to the embed of its window, once', () => {
  const r = rig(withZone())
  const off = start(r)
  assert.deepEqual(r.log.filter((l) => l.startsWith('place ')), ['place clock@space.a dock node'])
  r.space.setView({ width: 900, height: 700 })
  r.space.setPage(r.space.page)
  r.space.measure('z', { width: 90, height: 30 })
  assert.equal(r.log.filter((l) => l.startsWith('place ')).length, 1)
  off()
})

test('with a frame the body is given, and only it gets data-gos-no-grab', () => {
  const r = rig(page([win('a'), zone('z', 'a', { width: null, height: null }), win('b', { at: { to: 'page', corner: 'top-left', x: 500, y: 10 } })]))
  const off = start(r, { frame: (node, p) => { const body = new FakeEl('div', r.doc); body.setAttribute('data-body', 'body'); node.appendChild(body as never); return p.element.kind === 'window' || p.element.kind === 'zone' ? body as never : undefined } })
  assert.ok(r.log.includes('place clock@space.a dock body'))
  assert.equal(r.nodeOf('z').getAttribute('data-gos-no-grab'), null)
  assert.equal(r.nodeOf('z').children[0]!.getAttribute('data-gos-no-grab'), '')
  assert.equal(r.nodeOf('a').children[0]!.getAttribute('data-gos-no-grab'), null, 'a window body still raises')
  off()
  const plain = rig(withZone())
  const off2 = start(plain)
  assert.equal(plain.nodeOf('z').getAttribute('data-gos-no-grab'), null)
  off2()
})

test('the place is taken back when the node leaves, and at the end', () => {
  const r = rig(withZone())
  const off = start(r)
  r.space.setPage(page([win('a')]))
  assert.deepEqual(r.log.filter((l) => l.startsWith('place ')), ['place clock@space.a dock node', 'place clock@space.a dock null'])
  r.space.setPage(withZone())
  const off2 = r.log.length
  off()
  assert.deepEqual(r.log.slice(off2).filter((l) => l.startsWith('place ')), ['place clock@space.a dock null'])
  assert.equal(r.log.filter((l) => l.startsWith('placer')).at(-1), 'placer clock@space.a null')
})

test('when the embed of the window changes the place goes to the new one', () => {
  const r = rig(withZone())
  const off = start(r)
  const first = r.space.embedOf('a')
  r.space.setApps(null)
  assert.equal(r.space.embedOf('a'), null)
  assert.deepEqual(r.log.filter((l) => l.startsWith('place ')).at(-1), 'place clock@space.a dock null')
  const apps2 = createApps({ box: (run, el) => elementBox(run, el as never) })
  apps2.register(probeApp('clock').def)
  r.space.setApps(apps2)
  assert.notEqual(r.space.embedOf('a'), first)
  assert.equal(r.space.embedOf('a') !== null, true)
  off()
})

test('the placer is set once on the embed of each window, and again when the answer of can(detach) changes', () => {
  const r = rig(withZone())
  const off = start(r)
  assert.deepEqual(r.log.filter((l) => l.startsWith('placer')), ['placer clock@space.a set'])
  r.space.setView({ width: 900, height: 700 })
  assert.equal(r.log.filter((l) => l.startsWith('placer')).length, 1)
  assert.equal(r.placers.get('clock@space.a')!.can('bar'), true)
  assert.equal(r.placers.get('clock@space.a')!.can('dock'), false, 'already out')
  r.space.setPage(page([win('a'), win('b', { at: { to: 'page', corner: 'top-left', x: 500, y: 10 } }), zone('z', 'a', { width: null, height: null })]))
  assert.equal(r.log.filter((l) => l.startsWith('placer clock@space.a')).length, 1, 'the answer is the same: not told again')
  off()
  const p = rig(page([win('a')]), { profile: 'phone' })
  const off2 = start(p)
  assert.equal(p.log.filter((l) => l.startsWith('placer')).length, 1)
  p.space.setPage(page([win('a'), win('b')]))
  assert.equal(p.log.filter((l) => l.startsWith('placer clock@space.a')).length, 2, 'a is behind b now: the application is told')
  assert.equal(p.placers.get('clock@space.a')!.can('bar'), false)
  off2()
})

test('grab converts the client points of an offset host to the page and drives space.grabZone', () => {
  const r = rig(page([win('a')]), { offset: { left: 100, top: 50 } })
  const off = start(r)
  const placer = r.placers.get('clock@space.a')!
  const g = placer.grab('dock', { at: { x: 130, y: 160 }, rect: { x: 120, y: 150, width: 100, height: 40 }, pointer: 'app' })!
  assert.ok(g)
  const s = r.space.grabs()[0]!
  assert.deepEqual([s.kind, s.owner, s.zone, s.pointer, s.rect], ['detach', 'a', 'dock', 'app', { x: 20, y: 100, width: 100, height: 40 }])
  g.move({ x: 130 + 190 + 100, y: 160 })                      // client px: 100 past the window
  assert.equal(r.space.grabs()[0]!.detached, true)
  assert.equal(r.space.grabs()[0]!.rect.x, 318, 'the magnet: 8 px from the window')
  assert.equal(g.drop(), true)
  assert.equal(r.commits()[0].reason, 'detach')
  assert.equal(placer.grab('dock', { at: { x: 130, y: 160 }, rect: { x: 120, y: 150, width: 100, height: 40 } }), null, 'already out, answer pending')
  off()
})

test('with a pointerId the stage captures the pointer and carries the zone itself until the release', () => {
  const r = rig(page([win('a')]), { offset: { left: 100, top: 50 } })
  const off = start(r)
  const placer = r.placers.get('clock@space.a')!
  const g = placer.grab('dock', { at: { x: 130, y: 160 }, rect: { x: 120, y: 150, width: 100, height: 40 }, pointerId: 7 })!
  assert.ok(g)
  assert.equal(r.host.hasPointerCapture(7), true)
  assert.equal(r.space.grabs()[0]!.pointer, '7')
  r.host.fire('pointermove', { pointerId: 7, clientX: 130 + 290, clientY: 160 })
  assert.equal(r.space.grabs()[0]!.detached, true)
  r.host.fire('pointermove', { pointerId: 7, clientX: 130 + 290, clientY: 400, altKey: true })
  assert.deepEqual(r.space.grabs()[0]!.to, [])
  r.host.fire('pointerup', { pointerId: 7, clientX: 130 + 290, clientY: 400 })
  assert.equal(r.commits()[0].reason, 'detach')
  assert.equal(r.host.hasPointerCapture(7), false)
  assert.equal(r.space.grabs().length, 0)
  off()
})

test('a pointercancel ends it without a proposal; a lost capture of the application\'s own element does not', () => {
  const r = rig(page([win('a')]))
  const off = start(r)
  const placer = r.placers.get('clock@space.a')!
  const opts = { at: { x: 30, y: 110 }, rect: { x: 20, y: 100, width: 100, height: 40 }, pointerId: 3 }
  placer.grab('dock', opts)
  const handle = new FakeEl('button', r.doc)
  r.host.fire('lostpointercapture', { pointerId: 3, target: handle })       // the handle lets go of the pointer the stage took
  assert.equal(r.space.grabs().length, 1)
  r.host.fire('pointercancel', { pointerId: 3 })
  assert.equal(r.space.grabs().length, 0)
  assert.equal(r.commits().length, 0)
  placer.grab('dock', opts)
  r.host.captured.clear()
  r.host.fire('lostpointercapture', { pointerId: 3 })
  assert.equal(r.space.grabs().length, 0)
  off()
})

test('with pointers off the stage captures nothing and the application drives the grab', () => {
  const r = rig(page([win('a')]))
  const off = start(r, { pointers: false })
  const g = r.placers.get('clock@space.a')!.grab('dock', { at: { x: 30, y: 110 }, rect: { x: 20, y: 100, width: 100, height: 40 }, pointerId: 4 })!
  assert.equal(r.host.hasPointerCapture(4), false)
  g.move({ x: 330, y: 110 })
  assert.equal(r.space.grabs()[0]!.detached, true)
  g.cancel()
  assert.equal(r.space.grabs().length, 0)
  off()
})

test('home puts a zone that is on the page back, and answers false for the others', () => {
  const r = rig(withZone())
  const off = start(r)
  const placer = r.placers.get('clock@space.a')!
  assert.equal(placer.home('bar'), false)
  assert.equal(placer.home('dock'), true)
  assert.equal(r.commits()[0].reason, 'attach')
  assert.equal(r.commits()[0].id, 'z')
  off()
})

test('attributes: the zone and its owner, the grab, and attach on the zone and its window', () => {
  const r = rig(withZone())
  const off = start(r)
  assert.equal(r.nodeOf('z').getAttribute('data-gos-zone'), 'dock')
  assert.equal(r.nodeOf('z').getAttribute('data-gos-owner'), 'a')
  assert.equal(r.nodeOf('a').getAttribute('data-gos-zone'), null)
  assert.equal(r.nodeOf('a').getAttribute('data-gos-attach'), null)
  r.nodeOf('z').rect = { left: 0, top: 0, width: 100, height: 40 }
  r.ro().fire(r.nodeOf('z'))
  r.host.fire('pointerdown', { pointerId: 2, clientX: 410, clientY: 305 })
  assert.equal(r.nodeOf('z').getAttribute('data-gos-grab'), 'move')
  r.host.fire('pointermove', { pointerId: 2, clientX: 150, clientY: 110 })
  assert.equal(r.nodeOf('z').getAttribute('data-gos-attach'), '')
  assert.equal(r.nodeOf('a').getAttribute('data-gos-attach'), '')
  r.host.fire('pointermove', { pointerId: 2, clientX: 700, clientY: 600 })
  assert.equal(r.nodeOf('z').getAttribute('data-gos-attach'), null)
  assert.equal(r.nodeOf('a').getAttribute('data-gos-attach'), null)
  r.host.fire('pointercancel', { pointerId: 2 })
  off()
})

test('during a detach grab the zone node exists with data-gos-grab detach and takes the size of its content', () => {
  const r = rig(page([win('a')]))
  const off = start(r)
  const g = r.placers.get('clock@space.a')!.grab('dock', { at: { x: 30, y: 110 }, rect: { x: 20, y: 100, width: 100, height: 40 }, pointerId: 5 })!
  assert.equal(r.nodeOf('z-1'), undefined)
  r.host.fire('pointermove', { pointerId: 5, clientX: 400, clientY: 110, altKey: true })
  const n = r.nodeOf('z-1')
  assert.ok(n)
  assert.equal(n.getAttribute('data-gos-grab'), 'detach')
  assert.equal(n.getAttribute('data-gos-zone'), 'dock')
  assert.equal(n.props.get('width'), undefined, 'its own size')
  assert.ok(r.ro().watched.has(n))
  assert.ok(r.log.includes('place clock@space.a dock node'))
  n.rect = { left: 0, top: 0, width: 132, height: 44 }
  r.ro().fire(n)
  assert.deepEqual(r.space.rectOf('z-1'), { x: 390, y: 100, width: 132, height: 44 })
  g.cancel()
  assert.equal(r.nodeOf('z-1'), undefined)
  assert.deepEqual(r.log.filter((l) => l.startsWith('place ')).at(-1), 'place clock@space.a dock null')
  off()
})

test('with the pointerId of an air pointer the stage takes it: the zone follows after the pressed element left the page', () => {
  const r = rig(page([win('a')]))
  const off = start(r)
  const send = (to: any, e: any) => { for (const fn of [...(to.listeners?.get(e.type) ?? [])]) fn(e) }
  // the handle of the application, in the host: it asks for the zone at its pointerdown, and the zone takes it away
  const handle: any = {
    isConnected: true, listeners: new Map(),
    dispatchEvent(e: any) { e.target ??= handle; send(handle, e); return true },
  }
  const air = createAirPointer({
    document: { elementFromPoint: () => (handle.isConnected ? handle : null) },
    event: (type, init) => ({ ...init, type, defaultPrevented: false, target: null, preventDefault() {} }) as never,
  })
  ;(r.host as any).isConnected = true
  ;(r.host as any).dispatchEvent = (e: any) => { e.target ??= r.host; send(r.host, e); return true }
  handle.listeners.set('pointerdown', [(e: any) => {
    r.placers.get('clock@space.a')!.grab('dock', { at: { x: e.clientX, y: e.clientY }, rect: { x: 20, y: 100, width: 100, height: 40 }, pointerId: e.pointerId })
    handle.isConnected = false
  }])
  air.move(30, 110)
  air.down()
  assert.equal(air.capture, r.host as never)
  air.move(320, 110)
  assert.equal(r.space.grabs()[0]!.detached, true)
  air.up()
  assert.equal(r.commits()[0].reason, 'detach')
  assert.equal(r.space.grabs().length, 0)
  off()
  air.destroy()
})
