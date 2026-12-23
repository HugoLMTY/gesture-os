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
  attached = false             // is the root of the page
  get isConnected(): boolean { return this.attached || (this.parentNode?.isConnected ?? false) }
  dispatchEvent(e: any) {
    e.target ??= this
    for (let n: FakeEl | null = this; n; n = e.bubbles ? n.parentNode : null) {
      for (const fn of [...(n.listeners.get(e.type) ?? [])]) fn(e)
    }
    return !e.defaultPrevented
  }
  constructor(tag = 'div', doc?: unknown) { this.tag = tag; this.ownerDocument = doc }
  get tagName() { return this.tag.toUpperCase() }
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
function rig(p: SpacePage) {
  FakeObserver.all = []
  const doc = { createElement: (tag: string) => new FakeEl(tag, doc) }
  const host = new FakeEl('div', doc)
  host.clientWidth = view.width
  host.clientHeight = view.height
  const apps = createApps({ box: (run, el) => elementBox(run, el as never) })
  apps.register(probeApp('clock').def)
  const space = createSpace({ page: p, profile: 'desktop', view, apps })
  const events: { type: string; e: any }[] = []
  for (const t of ['commit', 'refused'] as const) space.on(t, (e: SpaceEvents[typeof t]) => { events.push({ type: t, e }) })
  const nodeOf = (id: string) => host.children.find((c) => c.getAttribute('data-gos-space') === id)!
  const win_: any = { document: doc, ResizeObserver: FakeObserver }
  return { doc, host, win: win_, space, events, nodeOf }
}
type Rig = ReturnType<typeof rig>
/** A frame with a handle at the top left of the node (`attrs` on it), `h` px high, in a node of a window or a zone. */
function start(r: Rig, handle: { y: number; h: number; attrs?: string[] } | null, inner: string[] = []) {
  const handles = new Map<string, FakeEl>()
  const inners = new Map<string, FakeEl>()
  const off = createSpaceStage(r.host as never, r.space, {
    window: r.win,
    frame: (node, p) => {
      if (p.element.kind !== 'window' && p.element.kind !== 'zone') return undefined
      const body = new FakeEl('div', r.doc)
      node.appendChild(body as never)
      if (handle) {
        const hd = new FakeEl('span', r.doc)
        for (const a of handle.attrs ?? ['data-gos-handle']) hd.setAttribute(a, '')
        node.appendChild(hd as never)
        handles.set(p.id, hd)
        const child = new FakeEl('i', r.doc)
        for (const a of inner) child.setAttribute(a, '')
        hd.appendChild(child)
        inners.set(p.id, child)
      }
      return body as never
    },
  })
  return { off, handles, inners }
}
const down = (r: Rig, x: number, y: number, target?: FakeEl, extra: Record<string, unknown> = {}) => r.host.fire('pointerdown', { clientX: x, clientY: y, ...(target ? { target } : {}), ...extra })
const refusals = (r: Rig) => r.events.filter((x) => x.type === 'refused')
// window a: page (10, 10), 300 x 200; its bar is the 36 px of the top.

test('a press on a handle below the bar starts a move, and the window follows', () => {
  const r = rig(page([win('a')]))
  const { off, handles } = start(r, { y: 100, h: 50 })
  const ev = down(r, 100, 120, handles.get('a'))
  assert.equal(ev.defaultPrevented, true)
  assert.equal(r.host.captured.has(1), true)
  assert.equal(r.nodeOf('a').getAttribute('data-gos-grab'), 'move')
  r.host.fire('pointermove', { clientX: 220, clientY: 220 })
  assert.equal(r.nodeOf('a').props.get('transform'), 'translate3d(130px, 110px, 0)')
  r.host.fire('pointerup', { clientX: 220, clientY: 220 })
  assert.equal(r.events.filter((x) => x.type === 'commit').at(-1)!.e.reason, 'move')
  off()
})

test('the same press without the attribute moves nothing', () => {
  const r = rig(page([win('a')]))
  const { off, handles } = start(r, { y: 100, h: 50, attrs: [] })
  const ev = down(r, 100, 120, handles.get('a'))
  assert.equal(ev.defaultPrevented, false)
  assert.equal(r.nodeOf('a').getAttribute('data-gos-grab'), null)
  assert.equal(r.host.captured.size, 0)
  off()
})

test('the target decides the element, not the geometry', () => {
  const r = rig(page([win('a'), win('b', { at: { to: 'page', corner: 'top-left', x: 100, y: 60 }, width: 200, height: 150 })]))
  const { off, handles } = start(r, { y: 0, h: 10 })
  down(r, 150, 100, handles.get('a'))                      // over b geometrically
  assert.equal(r.nodeOf('a').getAttribute('data-gos-grab'), 'move')
  assert.equal(r.nodeOf('b').getAttribute('data-gos-grab'), null)
  off()
})

test('the nearest of data-gos-handle and data-gos-no-grab wins', () => {
  const r = rig(page([win('a')]))
  const { off, handles, inners } = start(r, { y: 100, h: 50 }, ['data-gos-no-grab'])
  down(r, 100, 120, inners.get('a'))
  assert.equal(r.nodeOf('a').getAttribute('data-gos-grab'), null, 'a no-grab button in a handle')
  r.host.fire('pointerup', { clientX: 100, clientY: 120 })
  // a handle inside a no-grab body
  handles.get('a')!.removeAttribute('data-gos-handle')
  inners.get('a')!.removeAttribute('data-gos-no-grab')
  inners.get('a')!.setAttribute('data-gos-handle', '')
  handles.get('a')!.setAttribute('data-gos-no-grab', '')
  down(r, 100, 120, inners.get('a'))
  assert.equal(r.nodeOf('a').getAttribute('data-gos-grab'), 'move', 'a handle in a no-grab body')
  off()
})

test('a native control (or a data-gos-no-drag) in a handle is no press on the handle', () => {
  for (const tag of ['button', 'a', 'input', 'select', 'textarea']) {
    const r = rig(page([win('a')]))
    const { off, handles, inners } = start(r, { y: 100, h: 50 })
    inners.get('a')!.tag = tag
    const ev = down(r, 100, 120, inners.get('a'))
    assert.equal(r.nodeOf('a').getAttribute('data-gos-grab'), null, tag)
    assert.equal(ev.defaultPrevented, false, tag)
    assert.equal(r.host.captured.size, 0, tag)
    // the handle itself still moves it
    down(r, 100, 120, handles.get('a'))
    assert.equal(r.nodeOf('a').getAttribute('data-gos-grab'), 'move', tag)
    off()
  }
  const r = rig(page([win('a')]))
  const { off, inners } = start(r, { y: 100, h: 50 }, ['data-gos-no-drag'])
  down(r, 100, 120, inners.get('a'))
  assert.equal(r.nodeOf('a').getAttribute('data-gos-grab'), null, 'data-gos-no-drag')
  off()
})

test('a control only counts when it comes before the handle on the way up', () => {
  const r = rig(page([win('a')]))
  const { off, handles, inners } = start(r, { y: 100, h: 50 })
  // a handle inside a button: the handle is met first, it moves
  handles.get('a')!.tag = 'button'
  inners.get('a')!.setAttribute('data-gos-handle', '')
  down(r, 100, 120, inners.get('a'))
  assert.equal(r.nodeOf('a').getAttribute('data-gos-grab'), 'move')
  off()
})

test('a handle in the band of an edge moves instead of resizing', () => {
  const r = rig(page([win('a')]))
  const { off, handles } = start(r, { y: 100, h: 50 })
  // (307, 207) is the bottom-right corner: a resize without the handle
  down(r, 307, 207, handles.get('a'))
  assert.equal(r.nodeOf('a').getAttribute('data-gos-grab'), 'move')
  off()
})

test('an element that cannot move: no grab, no refusal, only a raise', () => {
  const r = rig(page([win('a', { max: true })]))
  const { off, handles } = start(r, { y: 100, h: 50 })
  const ev = down(r, 100, 120, handles.get('a'))
  assert.equal(ev.defaultPrevented, false)
  assert.equal(r.host.captured.size, 0)
  assert.equal(r.space.grabs().length, 0)
  assert.deepEqual(refusals(r), [])
  r.host.fire('pointermove', { clientX: 100, clientY: 120, target: handles.get('a') })
  assert.equal(r.host.getAttribute('data-gos-hover'), null)
  off()
})

test('hover says bar on a handle, a double click maximises', () => {
  const r = rig(page([win('a')]))
  const { off, handles } = start(r, { y: 100, h: 50 })
  r.host.fire('pointermove', { clientX: 100, clientY: 150, target: handles.get('a') })
  assert.equal(r.host.getAttribute('data-gos-hover'), 'bar')
  r.host.fire('pointermove', { clientX: 100, clientY: 150 })
  assert.equal(r.host.getAttribute('data-gos-hover'), null, 'the body, without the handle')
  const commits: string[] = []
  r.space.on('commit', (c) => { commits.push(c.reason) })
  r.host.fire('dblclick', { clientX: 100, clientY: 150 })
  assert.deepEqual(commits, [])
  r.host.fire('dblclick', { clientX: 100, clientY: 150, target: handles.get('a') })
  assert.deepEqual(commits, ['max'])
  off()
})

test('with pointers: false the handle does nothing', () => {
  const r = rig(page([win('a')]))
  const handles = new Map<string, FakeEl>()
  const off = createSpaceStage(r.host as never, r.space, {
    window: r.win,
    pointers: false,
    frame: (node) => { const h = new FakeEl('span', r.doc); h.setAttribute('data-gos-handle', ''); node.appendChild(h as never); handles.set('a', h); return undefined },
  })
  down(r, 100, 120, handles.get('a'))
  assert.equal(r.space.grabs().length, 0)
  off()
})

test('a detached zone is moved by a tall handle, pressed at its bottom', () => {
  const r = rig(page([win('a'), zone('z', 'a', { width: 100, height: 120, at: { to: 'page', corner: 'top-left', x: 500, y: 300 } })]))
  const { off, handles } = start(r, { y: 0, h: 120 })
  assert.ok(handles.get('z'))
  // 110 px under the top of the zone: past the 36 px of the bar
  const ev = down(r, 505, 410, handles.get('z'))
  assert.equal(ev.defaultPrevented, true)
  assert.equal(r.nodeOf('z').getAttribute('data-gos-grab'), 'move')
  r.host.fire('pointermove', { clientX: 555, clientY: 440 })
  assert.equal(r.nodeOf('z').props.get('transform'), 'translate3d(550px, 330px, 0)')
  r.host.fire('pointerup', { clientX: 555, clientY: 440 })
  assert.equal(r.events.filter((x) => x.type === 'commit').at(-1)!.e.reason, 'move')
  off()
})

// An air pointer sends its events to an element, and `setPointerCapture` refuses its id: the stage takes it with `capturePointer`.
test('an air pointer goes on moving the window when the handle it pressed leaves the page', () => {
  const r = rig(page([win('a')]))
  r.host.attached = true
  const { off, handles } = start(r, { y: 100, h: 50 })
  const handle = handles.get('a')!
  const stray: string[] = []
  r.doc.createElement = ((tag: string) => new FakeEl(tag, r.doc))
  ;(r.doc as any).dispatchEvent = (e: any) => { stray.push(e.type); return true }
  let under: FakeEl | null = handle
  const air = createAirPointer({
    document: { elementFromPoint: () => under as never },
    event: (type, init) => {
      const e = { ...init, type, defaultPrevented: false, target: null, preventDefault() { e.defaultPrevented = true } }
      return e as never
    },
  })
  air.move(100, 120)
  air.down()
  assert.equal(r.nodeOf('a').getAttribute('data-gos-grab'), 'move')
  assert.equal(air.capture, r.host as never)
  handle.parentNode!.removeChild(handle)
  under = null
  air.move(220, 220)
  assert.equal(r.nodeOf('a').props.get('transform'), 'translate3d(130px, 110px, 0)')
  air.up()
  assert.equal(r.events.filter((x) => x.type === 'commit').at(-1)!.e.reason, 'move')
  assert.equal(r.nodeOf('a').getAttribute('data-gos-grab'), null)
  const at = r.nodeOf('a').props.get('transform')
  air.move(400, 400)
  assert.equal(r.nodeOf('a').props.get('transform'), at, 'the grab is over')
  assert.deepEqual(stray, [], 'nothing was left to the document')
  off()
  air.destroy()
})
