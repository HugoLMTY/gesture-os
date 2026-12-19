import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createApps } from '../src/apps/index.ts'
import { elementBox } from '../src/apps/dom.ts'
import { createSpace, createSpaceStage } from '../src/space/index.ts'
import type { Space, SpacePage } from '../src/space/index.ts'
import { control, page, win, zone } from './space-fixtures.ts'
import { probeApp, tick } from './apps-fixtures.ts'

class FakeEl {
  attrs = new Map<string, string>()
  props = new Map<string, string>()
  writes: string[] = []
  children: FakeEl[] = []
  parentNode: FakeEl | null = null
  ownerDocument: any
  rect = { left: 0, top: 0, width: 0, height: 0 }
  clientWidth = 0
  clientHeight = 0
  listeners = new Map<string, Set<(e: any) => void>>()
  captured = new Set<number>()
  tag: string
  style = {
    setProperty: (n: string, v: string) => { this.writes.push(`style ${n}`); this.props.set(n, v) },
    removeProperty: (n: string) => { this.writes.push(`style- ${n}`); this.props.delete(n) },
  }
  constructor(tag = 'div', doc?: unknown) { this.tag = tag; this.ownerDocument = doc }
  setAttribute(n: string, v: string) { this.writes.push(`attr ${n}`); this.attrs.set(n, v) }
  getAttribute(n: string) { return this.attrs.get(n) ?? null }
  removeAttribute(n: string) { this.writes.push(`attr- ${n}`); this.attrs.delete(n) }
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
  count(prefix: string) { return this.writes.filter((w) => w.startsWith(prefix)).length }
}

class FakeObserver {
  static all: FakeObserver[] = []
  watched = new Set<unknown>()
  disconnected = false
  cb: (entries: { target: unknown }[]) => void
  constructor(cb: (entries: { target: unknown }[]) => void) { this.cb = cb; FakeObserver.all.push(this) }
  observe(el: unknown) { this.watched.add(el) }
  unobserve(el: unknown) { this.watched.delete(el) }
  disconnect() { this.disconnected = true; this.watched.clear() }
  fire(el: unknown) { this.cb([{ target: el }]) }
}

const view = { width: 1000, height: 800 }
/** Logs what is given to `attach` of every embed the registry makes: `<run>:el` or `<run>:null`. */
function spyAttach(apps: ReturnType<typeof createApps>) {
  const log: string[] = []
  const make = apps.embed.bind(apps)
  ;(apps as any).embed = (...args: Parameters<typeof make>) => {
    const embed = make(...args)
    const attach = embed.attach.bind(embed)
    ;(embed as any).attach = (el: unknown) => { log.push(`${embed.run}:${el === null ? 'null' : 'el'}`); attach(el as never) }
    return embed
  }
  return log
}

function rig(p: SpacePage, o: { profile?: 'desktop' | 'tablet' | 'phone'; withApps?: boolean } = {}) {
  FakeObserver.all = []
  const doc = { createElement: (tag: string) => new FakeEl(tag, doc) }
  const host = new FakeEl('div', doc)
  host.clientWidth = view.width
  host.clientHeight = view.height
  const win_: any = { document: doc, ResizeObserver: FakeObserver }
  const apps = createApps({ box: (run, el) => elementBox(run, el as never) })
  const log = spyAttach(apps)
  const probe = probeApp('clock')
  apps.register(probe.def)
  const space = createSpace({ page: p, profile: o.profile ?? 'desktop', view, apps: o.withApps === false ? null : apps })
  const nodeOf = (id: string) => host.children.find((c) => c.getAttribute('data-gos-space') === id)!
  return { doc, host, win: win_, apps, probe, space, log, nodeOf, ro: () => FakeObserver.all[0]! }
}
const start = (r: ReturnType<typeof rig>, o: Parameters<typeof createSpaceStage>[2] = {}) => createSpaceStage(r.host as never, r.space, { window: r.win, ...o })
const down = (r: ReturnType<typeof rig>, x: number, y: number, extra: Record<string, unknown> = {}) => r.host.fire('pointerdown', { clientX: x, clientY: y, ...extra })

test('one node per element, made once, never reordered, with the attributes and the geometry', () => {
  const r = rig(page([win('a'), win('b', { at: { to: 'page', corner: 'top-left', x: 400, y: 50 } }), control('c', { width: 40, height: 40 })]))
  const off = start(r)
  assert.deepEqual(r.host.children.map((c) => c.getAttribute('data-gos-space')), ['a', 'b', 'c'])
  const a = r.nodeOf('a')
  assert.equal(a.getAttribute('data-gos-kind'), 'window')
  assert.equal(a.getAttribute('data-gos-layer'), 'page')
  assert.equal(a.getAttribute('data-gos-mount'), 'animated')
  assert.equal(r.nodeOf('c').getAttribute('data-gos-layer'), 'view')
  assert.equal(r.nodeOf('c').getAttribute('data-gos-mount'), null)
  assert.equal(a.props.get('position'), 'absolute')
  assert.equal(a.props.get('width'), '300px')
  assert.equal(a.props.get('height'), '200px')
  assert.equal(a.props.get('transform'), 'translate3d(10px, 10px, 0)')
  assert.equal(r.nodeOf('b').props.get('transform'), 'translate3d(400px, 50px, 0)')
  assert.ok(Number(r.nodeOf('c').props.get('z-index')) > Number(r.nodeOf('b').props.get('z-index')), 'the view layer is above the page layer')
  // raising a window changes the order of the list, not the order of the nodes
  r.space.raise('a')
  r.space.setPage(r.space.page.elements.length ? { ...r.space.page, elements: [...r.space.page.elements].reverse() } : r.space.page)
  assert.deepEqual(r.host.children.map((c) => c.getAttribute('data-gos-space')), ['a', 'b', 'c'])
  off()
})

test('attributes and geometry are written only when they change', () => {
  const r = rig(page([win('a'), win('b', { at: { to: 'page', corner: 'top-left', x: 400, y: 50 } })]))
  start(r)
  const a = r.nodeOf('a')
  const before = a.writes.length
  r.space.setView({ width: 1000, height: 800 })
  r.space.setPage(r.space.page)
  assert.equal(a.writes.length, before, 'nothing changed, nothing written')
  r.space.setPage(page([win('a', { at: { to: 'page', corner: 'top-left', x: 30, y: 40 } }), win('b', { at: { to: 'page', corner: 'top-left', x: 400, y: 50 } })]))
  const after = a.writes.slice(before)
  assert.deepEqual(after, ['style transform'], 'only the transform moved')
  assert.equal(a.props.get('transform'), 'translate3d(30px, 40px, 0)')
})

test('an element that leaves the page loses its node; a hidden one has `hidden`; max is marked', () => {
  const r = rig(page([win('a'), win('b', { at: { to: 'page', corner: 'top-left', x: 400, y: 50 } })]))
  start(r)
  assert.equal(r.nodeOf('b').getAttribute('hidden'), null)
  r.space.setPage(page([win('a', { max: true }), win('b', { at: { to: 'page', corner: 'top-left', x: 400, y: 50 } })]))
  assert.equal(r.nodeOf('a').getAttribute('data-gos-max'), '')
  assert.equal(r.nodeOf('b').getAttribute('hidden'), '', 'behind a maximised window')
  r.space.setPage(page([win('a')]))
  assert.deepEqual(r.host.children.map((c) => c.getAttribute('data-gos-space')), ['a'])
  assert.equal(r.nodeOf('a').getAttribute('data-gos-max'), null)
  assert.equal(r.nodeOf('a').getAttribute('hidden'), null)
})

test('the body of a window is attached once, whatever the passes; a new registry gives a new embed, attached to the same body', async () => {
  const r = rig(page([win('a')]))
  const log = r.log
  start(r)
  await tick()
  assert.deepEqual(log, ['clock@space.a:el'])
  assert.equal(r.probe.probe.calls.filter((c) => c === 'mount').length, 1)
  r.space.setView({ width: 1200, height: 800 })
  r.space.raise('a')
  r.space.setPage(page([win('a', { at: { to: 'page', corner: 'top-left', x: 50, y: 50 } })]))
  assert.deepEqual(log, ['clock@space.a:el'], 'still once')
  const apps2 = createApps()
  const p2 = probeApp('clock')
  apps2.register(p2.def)
  const log2 = spyAttach(apps2)
  const first = r.space.embedOf('a')
  r.space.setApps(apps2)
  await tick()
  assert.notEqual(r.space.embedOf('a'), first)
  assert.deepEqual(log2, ['clock@space.a:el'])
  assert.equal(p2.probe.calls.filter((c) => c === 'mount').length, 1)
})

test('a window that becomes unmounted is detached, and attached again when it comes back; inert unless animated', async () => {
  const r = rig(page([win('a'), win('b', { at: { to: 'page', corner: 'top-left', x: 400, y: 50 } }), win('c', { at: { to: 'page', corner: 'top-left', x: 400, y: 300 } })]))
  r.space.setProfile({ ...r.space.profile, animated: 1, mounted: 2 })
  const log = r.log
  start(r)
  await tick()
  const mounts = () => ['a', 'b', 'c'].map((id) => r.nodeOf(id).getAttribute('data-gos-mount'))
  assert.deepEqual(mounts(), ['unmounted', 'frozen', 'animated'])
  assert.deepEqual(log, ['clock@space.b:el', 'clock@space.c:el'], 'an unmounted window has no embed yet: nothing to attach')
  assert.equal(r.nodeOf('c').attrs.has('inert'), false)
  assert.equal(r.nodeOf('b').attrs.has('inert'), true)
  assert.equal(r.nodeOf('a').attrs.has('inert'), true)
  // a is raised: b falls behind the ceiling of two mounted windows
  r.space.setPage(page([win('b', { at: { to: 'page', corner: 'top-left', x: 400, y: 50 } }), win('c', { at: { to: 'page', corner: 'top-left', x: 400, y: 300 } }), win('a')]))
  assert.equal(r.nodeOf('b').getAttribute('data-gos-mount'), 'unmounted')
  assert.equal(log.includes('clock@space.b:null'), true, 'b was detached when it left the ceiling')
  // and back
  r.space.setPage(page([win('a'), win('b', { at: { to: 'page', corner: 'top-left', x: 400, y: 50 } }), win('c', { at: { to: 'page', corner: 'top-left', x: 400, y: 300 } })]))
  await tick()
  assert.equal(r.nodeOf('b').getAttribute('data-gos-mount'), 'frozen')
  assert.equal(log.filter((l) => l === 'clock@space.b:el').length, 2, 'attached again')
})

test('`frame` is called once per node and gives the body; `update` at every pass for every element', async () => {
  const r = rig(page([win('a'), control('c', { width: 40, height: 40 })]))
  const frames: string[] = []
  const updates: string[] = []
  let bodyOfA: FakeEl | null = null
  start(r, {
    frame: (node, p) => {
      frames.push(p.id)
      const bar = r.doc.createElement('div')
      const body = r.doc.createElement('div')
      ;(node as unknown as FakeEl).appendChild(bar as FakeEl)
      ;(node as unknown as FakeEl).appendChild(body as FakeEl)
      if (p.id === 'a') bodyOfA = body as FakeEl
      return p.id === 'a' ? (body as never) : undefined
    },
    update: (_n, p) => { updates.push(p.id) },
  })
  await tick()
  assert.deepEqual(frames, ['a', 'c'])
  assert.equal(bodyOfA!.getAttribute('data-gos-space-body'), '')
  assert.equal(r.nodeOf('a').getAttribute('data-gos-space-body'), null, 'the marker is on the body only')
  assert.equal(bodyOfA!.attrs.has('inert'), false, 'animated: not inert')
  const n = updates.length
  r.space.raise('c')
  r.space.setPage(page([win('a'), control('c', { width: 40, height: 40 })]))
  assert.ok(updates.length >= n)
  assert.deepEqual(frames, ['a', 'c'], 'never framed again')
})

test('a control with no size is measured by the observer and given to space.measure', () => {
  const r = rig(page([win('a'), control('c')]))
  start(r)
  const c = r.nodeOf('c')
  assert.equal(c.props.has('width'), false)
  assert.equal(c.props.has('height'), false)
  assert.equal(r.space.rectOf('c')!.width, 0)
  c.rect = { left: 0, top: 0, width: 120, height: 30 }
  assert.equal(r.ro().watched.has(c), true)
  r.ro().fire(c)
  assert.equal(r.space.rectOf('c')!.width, 120)
  assert.equal(r.space.rectOf('c')!.height, 30)
  assert.equal(c.props.has('width'), false, 'still no size written')
})

test('the view follows the host: at creation and at every change of its size; `observe: false` leaves it alone', () => {
  const r = rig(page([win('a')]))
  r.host.clientWidth = 640
  r.host.clientHeight = 480
  start(r)
  assert.deepEqual(r.space.view, { width: 640, height: 480 })
  r.host.clientWidth = 900
  r.ro().fire(r.host)
  assert.deepEqual(r.space.view, { width: 900, height: 480 })
  const q = rig(page([win('a')]))
  q.host.clientWidth = 640
  start(q, { observe: false })
  assert.deepEqual(q.space.view, view)
})

test('pointers: a bar moves the window, one drop = one commit; the window follows the pointer live', () => {
  const r = rig(page([win('a')]))
  const commits: any[] = []
  r.space.on('commit', (e) => commits.push(e))
  start(r)
  const e = down(r, 100, 20)
  assert.equal(e.defaultPrevented, true)
  assert.equal(r.host.captured.has(1), true)
  assert.equal(r.nodeOf('a').getAttribute('data-gos-grab'), 'move')
  r.host.fire('pointermove', { clientX: 220, clientY: 120 })
  assert.equal(r.nodeOf('a').props.get('transform'), 'translate3d(130px, 110px, 0)')
  r.host.fire('pointerup', { clientX: 220, clientY: 120 })
  assert.equal(commits.length, 1)
  assert.equal(commits[0].reason, 'move')
  assert.equal(r.nodeOf('a').getAttribute('data-gos-grab'), null)
  assert.equal(r.host.captured.has(1), false)
})

test('pointers: a corner resizes; a body takes nothing but raises; data-gos-no-grab gives the press back', () => {
  const r = rig(page([win('a'), win('b', { at: { to: 'page', corner: 'top-left', x: 500, y: 300 }, width: 300, height: 200 })]))
  const commits: any[] = []
  r.space.on('commit', (e) => commits.push(e))
  start(r)
  // bottom-right corner of a: (310, 210)
  down(r, 307, 207)
  assert.equal(r.nodeOf('a').getAttribute('data-gos-grab'), 'resize')
  r.host.fire('pointermove', { clientX: 407, clientY: 307 })
  assert.equal(r.nodeOf('a').props.get('width'), '400px')
  r.host.fire('pointerup', { clientX: 407, clientY: 307 })
  assert.equal(commits.at(-1).reason, 'resize')
  // a body: raise only, the event is left alone
  const n = commits.length
  const ev = down(r, 600, 400)
  assert.equal(ev.defaultPrevented, false)
  assert.equal(r.host.captured.size, 0)
  assert.equal(commits.length, n, 'a raise is not a commit by itself')
  // a button in a bar: nothing
  const btn = new FakeEl('button', r.doc)
  btn.attrs.set('data-gos-no-grab', '')
  r.nodeOf('b').appendChild(btn)
  r.host.fire('pointerdown', { clientX: 520, clientY: 310, target: btn })
  assert.equal(r.host.captured.size, 0)
  assert.equal(r.nodeOf('b').getAttribute('data-gos-grab'), null)
})

test('pointers: a raise by a body press puts the window in front', () => {
  const r = rig(page([win('a'), win('b', { at: { to: 'page', corner: 'top-left', x: 100, y: 100 } })]))
  const commits: any[] = []
  r.space.on('commit', (e) => commits.push(e))
  start(r)
  down(r, 150, 250)   // body of a, under b? b starts at y 100, a is behind: the point is in both, b is in front
  down(r, 20, 150)    // only a
  assert.equal(commits.at(-1).reason, 'raise')
  assert.equal(commits.at(-1).id, 'a')
})

test('pointers: two pointers move two windows at once; a pointercancel and a lost capture cancel', () => {
  const r = rig(page([win('a'), win('b', { at: { to: 'page', corner: 'top-left', x: 500, y: 300 } })]))
  const commits: any[] = []
  r.space.on('commit', (e) => commits.push(e))
  start(r)
  down(r, 100, 20, { pointerId: 1 })
  down(r, 600, 320, { pointerId: 2 })
  assert.equal(r.space.grabs().length, 2)
  r.host.fire('pointermove', { pointerId: 1, clientX: 130, clientY: 60 })
  r.host.fire('pointermove', { pointerId: 2, clientX: 640, clientY: 360 })
  r.host.fire('pointerup', { pointerId: 1, clientX: 130, clientY: 60 })
  assert.equal(commits.length, 1)
  assert.equal(r.space.grabs().length, 1)
  r.host.fire('pointercancel', { pointerId: 2 })
  assert.equal(r.space.grabs().length, 0)
  assert.equal(commits.length, 1, 'a cancelled grab commits nothing')
  down(r, 100, 20, { pointerId: 3 })
  r.host.fire('lostpointercapture', { pointerId: 3 })
  assert.equal(r.space.grabs().length, 0)
})

test('pointers: Alt skips the magnet, the secondary button is ignored, a double click on a bar maximises', () => {
  const r = rig(page([win('a'), win('b', { at: { to: 'page', corner: 'top-left', x: 330, y: 10 } })]))
  start(r)
  down(r, 100, 20, { button: 2 })
  assert.equal(r.space.grabs().length, 0)
  down(r, 100, 20)
  r.host.fire('pointermove', { clientX: 118, clientY: 20 })     // 10 + 18 = 28 -> right edge 328, near b (gap 8, snap 16)
  const snapped = r.nodeOf('a').getAttribute('data-gos-magnet')
  r.host.fire('pointermove', { clientX: 118, clientY: 20, altKey: true })
  assert.equal(snapped, '')
  assert.equal(r.nodeOf('a').getAttribute('data-gos-magnet'), null, 'free: the magnet lets go')
  r.host.fire('pointerup', { clientX: 118, clientY: 20, altKey: true })
  r.host.fire('dblclick', { clientX: 400, clientY: 20 })
  assert.equal(r.nodeOf('b').getAttribute('data-gos-max'), null, 'a commit is only proposed; the host applies it')
  const commits: any[] = []
  r.space.on('commit', (e) => commits.push(e))
  r.host.fire('dblclick', { clientX: 400, clientY: 20 })
  assert.equal(commits.at(-1)?.reason, 'max')
  r.host.fire('dblclick', { clientX: 400, clientY: 200 })
  assert.equal(commits.length, 1, 'a body is not a bar')
})

test('hover: the host says the part under the pointer, and forgets it', () => {
  const r = rig(page([win('a')]))
  start(r)
  r.host.fire('pointermove', { clientX: 100, clientY: 20 })
  assert.equal(r.host.getAttribute('data-gos-hover'), 'bar')
  r.host.fire('pointermove', { clientX: 307, clientY: 207 })
  assert.equal(r.host.getAttribute('data-gos-hover'), 'se')
  r.host.fire('pointermove', { clientX: 100, clientY: 100 })
  assert.equal(r.host.getAttribute('data-gos-hover'), null)
  r.host.fire('pointermove', { clientX: 100, clientY: 20 })
  r.host.fire('pointerleave')
  assert.equal(r.host.getAttribute('data-gos-hover'), null)
})

test('pointers: false leaves the host alone', () => {
  const r = rig(page([win('a')]))
  start(r, { pointers: false })
  assert.equal(r.host.listeners.size, 0)
})

test('a frozen resize holds the application\'s resize until the end of the grab', async () => {
  const r = rig(page([win('a')]), { profile: 'tablet' })
  r.space.setPage({ ...r.space.page, layouts: { tablet: [win('a')] } })
  start(r)
  await tick()
  assert.equal(r.space.profile.resize, 'frozen')
  const sizes = () => r.probe.probe.calls.filter((c) => c.startsWith('resize'))
  // the body is the node itself: give it a size, as the browser would
  const a = r.nodeOf('a')
  a.rect = { left: 0, top: 0, width: 300, height: 200 }
  r.ro().fire(a)
  const base = sizes().length
  down(r, 307, 207)
  assert.equal(r.space.grabs()[0]!.mode, 'frozen')
  r.host.fire('pointermove', { clientX: 407, clientY: 307 })
  a.rect = { left: 0, top: 0, width: 400, height: 300 }
  r.ro().fire(a)
  assert.equal(sizes().length, base, 'held back while the grab holds the window')
  r.host.fire('pointerup', { clientX: 407, clientY: 307 })
  assert.equal(sizes().length, base + 1, 'sent once at the end')
})

test('the thumbnail is shown as a variable and a marker, and removed with the thumbnail', async () => {
  const r = rig(page([win('a')]))
  start(r)
  await tick()
  const a = r.nodeOf('a')
  assert.equal(a.getAttribute('data-gos-thumb'), null)
  const embed = r.space.embedOf('a')!
  const thumb = 'data:image/png;base64,AAAA'
  ;(embed as any).thumbnail = () => thumb
  r.space.setView({ width: 1001, height: 800 })   // any change of layout makes the controller read the thumbnails again
  assert.equal(a.getAttribute('data-gos-thumb'), '')
  assert.equal(a.props.get('--gos-space-thumb'), `url("${thumb}")`)
  ;(embed as any).thumbnail = () => null
  r.space.setView({ width: 1002, height: 800 })
  assert.equal(a.getAttribute('data-gos-thumb'), null)
  assert.equal(a.props.has('--gos-space-thumb'), false)
})

test('a zone and a control hang from their targets and are placed like windows', () => {
  const r = rig(page([win('a'), zone('z', 'a'), control('c', { width: 50, height: 20 })]))
  start(r)
  assert.equal(r.nodeOf('z').getAttribute('data-gos-kind'), 'zone')
  assert.equal(r.nodeOf('z').props.get('transform'), 'translate3d(10px, 210px, 0)')
  assert.equal(r.nodeOf('z').props.get('width'), '100px')
})

test('the undo removes everything: nodes, listeners, observers, embeds; the space lives on', async () => {
  const r = rig(page([win('a'), win('b', { at: { to: 'page', corner: 'top-left', x: 400, y: 50 } })]))
  const off = start(r)
  await tick()
  down(r, 100, 20)
  assert.equal(r.space.grabs().length, 1)
  off()
  off()
  assert.equal(r.host.children.length, 0)
  assert.equal(r.space.grabs().length, 0, 'the grab the stage held is cancelled')
  assert.equal([...r.host.listeners.values()].reduce((n, s) => n + s.size, 0), 0)
  assert.equal(FakeObserver.all[0]!.disconnected, true)
  r.space.setPage(page([win('a'), win('b'), win('c')]))
  assert.equal(r.host.children.length, 0, 'no longer listening')
  r.space.raise('a')
  assert.ok(r.space.page.elements.length === 3, 'the space is not destroyed')
  assert.equal(r.host.getAttribute('data-gos-hover'), null)
})

test('nothing throws without a document, a ResizeObserver, or after the space is destroyed', () => {
  const bare = new FakeEl('div')
  const space = createSpace({ page: page([win('a')]), view })
  assert.doesNotThrow(() => createSpaceStage(bare as never, space, { window: {} as never })())
  const r = rig(page([win('a')]))
  r.win.ResizeObserver = undefined
  const prev = (globalThis as any).ResizeObserver
  delete (globalThis as any).ResizeObserver
  try {
    const off = start(r)
    assert.equal(r.host.children.length, 1)
    off()
  } finally { if (prev) (globalThis as any).ResizeObserver = prev }
  const q = rig(page([win('a')]))
  const off = start(q)
  q.space.destroy()
  assert.doesNotThrow(() => { off(); down(q, 100, 20) })
  assert.equal(q.host.children.length, 0)
})

// ---- a press the layout does not allow is not a refusal

const refusals = (r: ReturnType<typeof rig>) => {
  const log: string[] = []
  r.space.on('refused', (e) => { log.push(`${e.what}:${e.id}:${e.reason}`) })
  return log
}

test('tiled layout: a body press, a bar press and a top-corner press say nothing refused; a bar press still reorders; no resize hover', async () => {
  const r = rig(page([win('a'), win('b')]), { profile: 'tablet' })
  start(r)
  await tick()
  const log = refusals(r)
  const a = r.space.rectOf('a')!
  const b = r.space.rectOf('b')!
  down(r, a.x + a.width / 2, a.y + 120)
  r.host.fire('pointerup', { clientX: a.x + a.width / 2, clientY: a.y + 120 })
  assert.deepEqual(log, [], 'a body press')
  // the border of a tile is no resize: no hover, no refusal
  r.host.fire('pointermove', { clientX: a.x + a.width - 2, clientY: a.y + a.height / 2 })
  assert.equal(r.host.getAttribute('data-gos-hover'), null)
  down(r, a.x + a.width - 2, a.y + a.height / 2)
  r.host.fire('pointerup', { clientX: a.x + a.width - 2, clientY: a.y + a.height / 2 })
  assert.deepEqual(log, [])
  // the top corner of a tile is the bar: a drag to the other tile reorders
  const sx = a.x + 2
  const sy = a.y + 2
  r.host.fire('pointermove', { clientX: sx, clientY: sy })
  assert.equal(r.host.getAttribute('data-gos-hover'), 'bar')
  const ev = down(r, sx, sy)
  assert.equal(r.space.grabs().length, 1)
  assert.equal(r.space.grabs()[0]!.kind, 'move')
  assert.ok(ev.defaultPrevented)
  const tx = b.x + b.width / 2
  const ty = b.y + b.height / 2
  r.host.fire('pointermove', { clientX: tx, clientY: ty })
  let commit: { page: SpacePage } | null = null
  r.space.on('commit', (c) => { commit = c as never })
  r.host.fire('pointerup', { clientX: tx, clientY: ty })
  assert.ok(commit, 'the drop proposes the new order')
  assert.deepEqual((commit as unknown as { page: SpacePage }).page.elements.map((e) => e.id), ['b', 'a'])
  assert.deepEqual(log, [])
})

test('a double click on the bar of a maximised window restores it with no refusal', async () => {
  const r = rig(page([win('a', { max: true })]))
  start(r)
  await tick()
  const log = refusals(r)
  const commits: string[] = []
  r.space.on('commit', (c) => { commits.push(c.reason) })
  const a = r.space.rectOf('a')!
  const x = a.x + 100
  const y = a.y + 10
  const e1 = down(r, x, y)
  assert.equal(e1.defaultPrevented, false, 'nothing to grab, nothing prevented')
  r.host.fire('pointerup', { clientX: x, clientY: y })
  down(r, x, y)
  r.host.fire('pointerup', { clientX: x, clientY: y })
  r.host.fire('dblclick', { clientX: x, clientY: y })
  assert.deepEqual(log, [])
  assert.deepEqual(commits, ['max'])
  assert.equal(r.space.grabs().length, 0)
})

test('a stack: a bar press raises or does nothing, and never says refused', async () => {
  const r = rig(page([win('a'), win('b')]), { profile: 'phone' })
  start(r)
  await tick()
  const log = refusals(r)
  const top = r.space.resolved.elements.filter((p) => p.shown)[0]!
  const x = top.rect.x + 50
  const y = top.rect.y + 10
  const ev = down(r, x, y)
  r.host.fire('pointerup', { clientX: x, clientY: y })
  down(r, x, top.rect.y + 200)
  r.host.fire('pointerup', { clientX: x, clientY: top.rect.y + 200 })
  assert.deepEqual(log, [])
  assert.equal(ev.defaultPrevented, false)
  assert.equal(r.space.grabs().length, 0)
})

test('a free window still moves by its bar and resizes by its corner, with their hovers', async () => {
  const r = rig(page([win('a')]))
  start(r)
  await tick()
  const log = refusals(r)
  const a = r.space.rectOf('a')!
  r.host.fire('pointermove', { clientX: a.x + a.width - 2, clientY: a.y + a.height - 2 })
  assert.equal(r.host.getAttribute('data-gos-hover'), 'se')
  r.host.fire('pointermove', { clientX: a.x + 100, clientY: a.y + 10 })
  assert.equal(r.host.getAttribute('data-gos-hover'), 'bar')
  down(r, a.x + a.width - 2, a.y + a.height - 2)
  assert.equal(r.space.grabs()[0]!.kind, 'resize')
  r.host.fire('pointerup', { clientX: a.x + a.width - 2, clientY: a.y + a.height - 2 })
  down(r, a.x + 100, a.y + 10)
  assert.equal(r.space.grabs()[0]!.kind, 'move')
  r.host.fire('pointerup', { clientX: a.x + 100, clientY: a.y + 10 })
  assert.deepEqual(log, [])
})

test('setActive changes data-gos-mount and inert of an animated window and the stage follows', async () => {
  const r = rig(page([win('a')]))
  start(r)
  await tick()
  const body = r.nodeOf('a')
  assert.equal(body.getAttribute('data-gos-mount'), 'animated')
  assert.equal(body.attrs.has('inert'), false)
  r.space.setActive(false)
  assert.equal(body.getAttribute('data-gos-mount'), 'frozen')
  assert.equal(body.attrs.has('inert'), true)
  r.space.setActive(true)
  assert.equal(body.getAttribute('data-gos-mount'), 'animated')
  assert.equal(body.attrs.has('inert'), false)
})

test('a maximised window follows setInsets', () => {
  const r = rig(page([win('a', { max: true })]), { profile: 'phone' })
  start(r)
  const a = r.nodeOf('a')
  assert.equal(a.props.get('height'), '800px')
  r.space.setInsets({ bottom: 48, top: 12 })
  assert.equal(a.props.get('height'), '740px')
  assert.equal(a.props.get('transform'), 'translate3d(0px, 12px, 0)')
  r.space.setInsets({})
  assert.equal(a.props.get('height'), '800px')
  assert.equal(a.props.get('transform'), 'translate3d(0px, 0px, 0)')
})

test('an element held from elsewhere carries data-gos-held, is not grabbed by a press, and loses it at the end', () => {
  const r = rig(page([win('a'), win('b', { at: { to: 'page', corner: 'top-left', x: 400, y: 50 } })]))
  const off = start(r)
  const a = r.nodeOf('a')
  assert.equal(a.getAttribute('data-gos-held'), null)
  assert.ok(r.space.hold('a', { by: 'u1', at: { to: 'page', corner: 'top-left', x: 100, y: 120 } }))
  assert.equal(a.getAttribute('data-gos-held'), 'u1')
  assert.equal(r.nodeOf('b').getAttribute('data-gos-held'), null)
  assert.equal(a.props.get('transform'), 'translate3d(100px, 120px, 0)')
  r.space.hold('a', { by: 'u2', at: { to: 'page', corner: 'top-left', x: 140, y: 120 } })
  assert.equal(a.getAttribute('data-gos-held'), 'u2')
  // a press on its bar starts nothing; no hover on its edge or bar
  down(r, 150, 130)
  assert.deepEqual(r.space.grabs(), [])
  r.host.fire('pointermove', { clientX: 150, clientY: 130 })
  assert.equal(r.host.getAttribute('data-gos-hover'), null)
  r.host.fire('pointerup', { clientX: 150, clientY: 130 })
  r.space.hold('a', null)
  assert.equal(a.getAttribute('data-gos-held'), null)
  assert.equal(a.props.get('transform'), 'translate3d(10px, 10px, 0)')
  off()
})

test('pointers: a press on a bar without moving only raises, even 6 px from a neighbour', () => {
  const r = rig(page([win('a'), win('b', { at: { to: 'page', corner: 'top-left', x: 316, y: 10 } })]))
  const commits: any[] = []
  r.space.on('commit', (e) => commits.push(e))
  start(r)
  down(r, 100, 20)
  r.host.fire('pointerup', { clientX: 100, clientY: 20 })
  assert.equal(commits.length, 1)
  assert.equal(commits[0].reason, 'raise')
  assert.deepEqual(commits[0].page.elements.find((e: any) => e.id === 'a').at, { to: 'page', corner: 'top-left', x: 10, y: 10 })
  assert.deepEqual(r.space.rectOf('a'), { x: 10, y: 10, width: 300, height: 200 })
})
