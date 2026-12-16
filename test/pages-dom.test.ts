import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createPages, type PagesOptions } from '../src/pages/core.ts'
import { attachPager, type PagerOptions } from '../src/pages/dom.ts'

type Fn = (ev: any) => void

class FakeEl {
  listeners = new Map<string, Set<Fn>>()
  attrs = new Map<string, string>()
  style: Record<string, string> = {}
  parentElement: FakeEl | null = null
  captured: number[] = []
  released: number[] = []
  nodeType = 1
  clientWidth = 400
  clientHeight = 300
  scrollWidth = 400
  scrollHeight = 300
  overflowX = 'visible'
  overflowY = 'visible'
  tag: string
  constructor(tag = 'div', attrs: Record<string, string> = {}) { this.tag = tag; for (const [k, v] of Object.entries(attrs)) this.attrs.set(k, v) }
  append(c: FakeEl) { c.parentElement = this; return c }
  addEventListener(t: string, f: Fn) { (this.listeners.get(t) ?? this.listeners.set(t, new Set()).get(t)!).add(f) }
  removeEventListener(t: string, f: Fn) { this.listeners.get(t)?.delete(f) }
  count() { return [...this.listeners.values()].reduce((n, s) => n + s.size, 0) }
  contains(n: unknown) { for (let x = n as FakeEl | null; x; x = x.parentElement) if (x === this) return true; return false }
  matches(sel: string) {
    return sel.split(',').map((s) => s.trim()).some((p) => {
      const m = /^\[([\w-]+)(?:="([^"]*)")?\]$/.exec(p)
      if (m) return this.attrs.has(m[1]!) && (m[2] === undefined || this.attrs.get(m[1]!) === m[2])
      return p.startsWith('.') ? this.attrs.get('class') === p.slice(1) : this.tag === p
    })
  }
  closest(sel: string) { for (let x: FakeEl | null = this; x; x = x.parentElement) if (x.matches(sel)) return x; return null }
  setPointerCapture(id: number) { this.captured.push(id) }
  releasePointerCapture(id: number) { this.released.push(id) }
  dispatch(type: string, props: Record<string, unknown> = {}) {
    let stopped = false
    const ev: any = { type, target: this, prevented: false, pointerId: 1, pointerType: 'touch', button: 0, isPrimary: true, clientX: 0, clientY: 0, timeStamp: 0,
      stopPropagation() { stopped = true }, preventDefault() { ev.prevented = true }, ...props }
    for (let x: FakeEl | null = this; x && !stopped; x = x.parentElement) { ev.currentTarget = x; for (const fn of [...(x.listeners.get(type) ?? [])]) fn(ev) }
    return ev
  }
}

function rig(o: PagesOptions = {}, pager: PagerOptions = {}) {
  const pages = createPages({ pages: [{ id: 'a' }, { id: 'b' }, { id: 'c' }], current: 'b', setTimer: () => 0, clearTimer: () => undefined, ...o })
  const win: any = new FakeEl('window')
  win.getComputedStyle = (el: FakeEl) => ({ overflowX: el.overflowX, overflowY: el.overflowY })
  win.performance = { now: () => 0 }
  const el = new FakeEl('div')
  const detach = attachPager(el as never, pages, { window: win, ...pager })
  const body = el.append(new FakeEl('div'))
  const touches: number[] = []
  const orig = pages.touch.bind(pages)
  pages.touch = () => { touches.push(1); orig() }
  const down = (target: FakeEl, x: number, y: number, props: Record<string, unknown> = {}) => target.dispatch('pointerdown', { clientX: x, clientY: y, ...props })
  const move = (x: number, y: number, t = 0, props: Record<string, unknown> = {}) => win.dispatch('pointermove', { clientX: x, clientY: y, timeStamp: t, ...props })
  const up = (x: number, y: number, t = 0, props: Record<string, unknown> = {}) => win.dispatch('pointerup', { clientX: x, clientY: y, timeStamp: t, ...props })
  const log: [string, any][] = []
  pages.on('drag', (e) => { log.push(['drag', e]) })
  return { pages, win, el, body, detach, down, move, up, touches, log }
}

test('a drag past dragPx follows the finger in pages and a third of a page changes it', () => {
  const r = rig()
  assert.equal(r.el.style.touchAction, 'pan-y')
  r.down(r.body, 200, 100)
  assert.equal(r.touches.length, 1, 'a press counts as activity')
  r.move(195, 100, 10)
  assert.equal(r.pages.drag.active, false, 'under the threshold nothing moves')
  r.move(180, 102, 20)   // 20 px along: starts, the origin is where it started
  assert.equal(r.pages.drag.active, true)
  assert.deepEqual(r.el.captured, [1])
  assert.equal(r.pages.drag.offset, 0, 'no jump at the start')
  r.move(80, 102, 400)   // 100 px left of the start = a quarter page to the next
  assert.ok(Math.abs(r.pages.drag.offset - 0.25) < 1e-9)
  r.up(80, 102, 800)
  assert.equal(r.pages.current, 'c')
  assert.equal(r.pages.drag.active, false)
  assert.deepEqual(r.el.released, [1])
})

test('dragging right goes to the previous page; a short slow drag springs back', () => {
  const r = rig()
  r.down(r.body, 100, 100); r.move(130, 100, 10); r.move(250, 100, 600); r.up(250, 100, 1200)
  assert.equal(r.pages.current, 'a')
  const s = rig()
  s.down(s.body, 100, 100); s.move(115, 100, 10); s.move(130, 100, 700); s.up(130, 100, 1400)
  assert.equal(s.pages.current, 'b')
})

test('a fast release flicks the page', () => {
  const r = rig()
  r.down(r.body, 300, 100); r.move(280, 100, 0); r.move(260, 100, 20); r.move(240, 100, 40); r.up(240, 100, 40)   // 40 px in 20..40 ms: far over 0.5 pages/s
  assert.equal(r.pages.current, 'c')
})

test('the vertical axis, and a custom size', () => {
  const r = rig({}, { axis: 'y', size: () => 200 })
  assert.equal(r.el.style.touchAction, 'pan-x')
  r.down(r.body, 100, 100); r.move(100, 80, 0); r.move(100, 60, 10)
  assert.ok(Math.abs(r.pages.drag.offset - 0.1) < 1e-9, '20 px of 200')
  r.up(100, 20, 3000)
  assert.equal(r.pages.current, 'c')
})

test('the other axis dominating gives the gesture up', () => {
  const r = rig()
  r.down(r.body, 200, 100); r.move(204, 130, 10)
  assert.equal(r.pages.drag.active, false)
  r.move(100, 140, 20)   // later horizontal travel is not ours any more
  assert.equal(r.pages.drag.active, false)
  r.up(100, 140, 30)
  assert.equal(r.pages.current, 'b')
  assert.equal(r.win.listeners.get('pointermove')?.size ?? 0, 0)
})

test('it never starts from a control, a scroller or data-gos-no-drag', () => {
  const r = rig()
  for (const target of [
    r.body.append(new FakeEl('button')), r.body.append(new FakeEl('a')), r.body.append(new FakeEl('input')), r.body.append(new FakeEl('select')),
    r.body.append(new FakeEl('textarea')), r.body.append(new FakeEl('label')), r.body.append(new FakeEl('canvas')),
    r.body.append(new FakeEl('div', { role: 'slider' })), r.body.append(new FakeEl('div', { role: 'switch' })), r.body.append(new FakeEl('div', { 'data-gos-no-drag': '' })),
  ]) {
    r.down(target, 200, 100); r.move(100, 100, 10); r.up(100, 100, 20)
    assert.equal(r.pages.current, 'b', target.tag + ' ' + [...target.attrs.keys()])
  }
  assert.equal(r.touches.length, 0)
  const inner = r.body.append(new FakeEl('span'))
  const scroller = r.body.append(new FakeEl('div'))
  scroller.overflowX = 'auto'; scroller.scrollWidth = 900
  const child = scroller.append(new FakeEl('p'))
  r.down(child, 200, 100); r.move(100, 100, 10); r.move(0, 100, 20); r.up(0, 100, 30)
  assert.equal(r.pages.current, 'b', 'a scrolling element keeps its gesture')
  scroller.scrollWidth = 400   // it does not actually overflow
  r.down(child, 200, 100); r.move(180, 100, 10); r.move(60, 100, 20); r.up(60, 100, 30)
  assert.equal(r.pages.current, 'c')
  inner.parentElement = null
})

test('noGrab adds selectors; grab restricts the start to matching elements', () => {
  const r = rig({}, { noGrab: '.keep' })
  const keep = r.body.append(new FakeEl('div', { class: 'keep' }))
  r.down(keep, 200, 100); r.move(100, 100, 10); r.move(0, 100, 20); r.up(0, 100, 30)
  assert.equal(r.pages.current, 'b')
  const g = rig({}, { grab: '.handle' })
  const handle = g.body.append(new FakeEl('div', { class: 'handle' }))
  const inside = handle.append(new FakeEl('span'))
  g.down(g.body, 200, 100); g.move(100, 100, 10); g.move(0, 100, 20); g.up(0, 100, 30)
  assert.equal(g.pages.current, 'b', 'outside the grab')
  g.down(inside, 300, 100); g.move(280, 100, 10); g.move(100, 100, 20); g.up(100, 100, 30)
  assert.equal(g.pages.current, 'c')
})

test('a secondary button or a second pointer does not start a drag', () => {
  const r = rig()
  r.down(r.body, 200, 100, { button: 2 }); r.move(100, 100, 10); r.move(0, 100, 20)
  assert.equal(r.pages.drag.active, false)
  r.up(0, 100, 30)
  r.down(r.body, 200, 100, { isPrimary: false })
  r.move(100, 100, 10)
  assert.equal(r.pages.drag.active, false)
  r.down(r.body, 200, 100)
  r.down(r.body, 300, 100, { pointerId: 2, isPrimary: false })
  r.move(180, 100, 10, { pointerId: 2 })
  assert.equal(r.pages.drag.active, false, 'another pointer is not followed')
  r.up(180, 100, 20, { pointerId: 2 })
  r.move(170, 100, 30); r.move(120, 100, 40)
  assert.equal(r.pages.drag.active, true)
  r.up(120, 100, 50)
})

test('a cancelled pointer ends the drag without changing page', () => {
  const r = rig()
  r.down(r.body, 300, 100); r.move(280, 100, 10); r.move(100, 100, 50)
  assert.equal(r.pages.drag.active, true)
  r.win.dispatch('pointercancel', { pointerId: 1 })
  assert.equal(r.pages.current, 'b')
  assert.equal(r.pages.drag.active, false)
})

test('the click after a drag is swallowed once; a tap keeps its click', () => {
  const r = rig()
  r.down(r.body, 300, 100); r.up(300, 100, 10)
  assert.equal(r.win.listeners.get('click')?.size ?? 0, 0, 'a tap leaves the click alone')
  r.down(r.body, 300, 100); r.move(280, 100, 10); r.move(100, 100, 20); r.up(100, 100, 30)
  const click = r.win.dispatch('click')
  assert.equal(click.prevented, true)
  assert.equal(r.win.listeners.get('click')?.size ?? 0, 0, 'swallowed once')
  assert.equal(r.win.dispatch('click').prevented, false)
})

test('the pager reads the live config: dragPx', () => {
  const r = rig({ config: { dragPx: 40 } })
  r.down(r.body, 300, 100); r.move(270, 100, 10)
  assert.equal(r.pages.drag.active, false)
  r.move(255, 100, 20)
  assert.equal(r.pages.drag.active, true)
  r.up(255, 100, 30)
})

test('detach removes every listener, restores touch-action and cancels a drag in progress', () => {
  const r = rig()
  r.el.style.touchAction = 'auto'   // as before attachPager? it was set by it: check restore below
  const r2 = rig()
  r2.down(r2.body, 300, 100); r2.move(280, 100, 10); r2.move(100, 100, 20)
  assert.equal(r2.pages.drag.active, true)
  r2.detach()
  assert.equal(r2.pages.drag.active, false)
  assert.equal(r2.pages.current, 'b')
  assert.equal(r2.el.count(), 0)
  assert.equal(r2.win.count(), 0)
  assert.equal(r2.el.style.touchAction, '')
  r.detach()
})
