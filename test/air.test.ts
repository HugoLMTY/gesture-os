import { test } from 'node:test'
import assert from 'node:assert/strict'
import { AIR_CONTROLS, AIR_TAP_PX, airLabel, capturePointer, createAirPointer, holdsPointer, releasePointer } from '../src/air.ts'
import type { AirPointer, AirPointerOptions } from '../src/air.ts'
import { attach } from '../src/dom.ts'
import { createGestures } from '../src/gestures.ts'
import { createLayout } from '../src/layout/index.ts'
import type { LayoutEvent } from '../src/layout/index.ts'
import { createVirtualPointer } from '../src/virtual.ts'
import type { VirtualPointer } from '../src/virtual.ts'

type Fn = (ev: any) => void
type Box = [left: number, top: number, width: number, height: number]

// ---- a tiny DOM: enough of `matches` for the selectors of the air pointer

const FORM = ['button', 'input', 'select', 'textarea']
/** Splits on commas outside brackets and parentheses. */
const list = (sel: string): string[] => sel.match(/(?:\[[^\]]*\]|\([^)]*\)|[^,[(])+/g)!.map((s) => s.trim())

function simple(el: FakeEl, sel: string): boolean {
  const parts = sel.match(/^[a-zA-Z]+|\[[^\]]*\]|:not\([^)]*\)|:disabled|\.[\w-]+|#[\w-]+/g)!
  return parts.every((p) => {
    if (p.startsWith('[')) {
      const [, name, , value] = /^\[([\w-]+)(="([^"]*)")?\]$/.exec(p)!
      return value === undefined ? el.attrs.has(name) : el.attrs.get(name) === value
    }
    if (p.startsWith(':not(')) return !simple(el, p.slice(5, -1))
    if (p === ':disabled') {
      if (el.tag === 'fieldset') return el.attrs.has('disabled')
      if (!FORM.includes(el.tag)) return false
      if (el.attrs.has('disabled')) return true
      for (let e = el.parentElement; e; e = e.parentElement) if (e.tag === 'fieldset' && e.attrs.has('disabled')) return true
      return false
    }
    if (p.startsWith('.')) return (el.attrs.get('class') ?? '').split(' ').includes(p.slice(1))
    if (p.startsWith('#')) return el.attrs.get('id') === p.slice(1)
    return el.tag === p.toLowerCase()
  })
}

class FakeEl {
  tag: string
  attrs = new Map<string, string>()
  children: FakeEl[] = []
  parentElement: FakeEl | null = null
  listeners = new Map<string, Set<Fn>>()
  writes: string[] = []        // setAttribute / removeAttribute calls
  focused = 0
  text = ''
  rect: Box
  value = ''; min = ''; max = ''; step = ''
  attached = false             // is the root of the page
  type = ''
  constructor(tag: string, rect: Box = [0, 0, 0, 0], attrs: Record<string, string> = {}) {
    this.tag = tag
    this.rect = rect
    for (const [k, v] of Object.entries(attrs)) this.attrs.set(k, v)
    this.type = attrs.type ?? ''
  }
  get tagName() { return this.tag.toUpperCase() }
  get id() { return this.attrs.get('id') ?? this.tag }
  get isConnected(): boolean { return this.attached || (this.parentElement?.isConnected ?? false) }
  get textContent(): string { return this.text + this.children.map((c) => c.textContent).join('') }
  get clientWidth() { return this.rect[2] }
  add<T extends FakeEl>(child: T): T { child.parentElement = this; this.children.push(child); return child }
  remove() { const p = this.parentElement; if (p) p.children.splice(p.children.indexOf(this), 1); this.parentElement = null }
  matches(sel: string) { return list(sel).some((s) => simple(this, s)) }
  closest(sel: string): FakeEl | null {
    for (let e: FakeEl | null = this; e; e = e.parentElement) if (e.matches(sel)) return e
    return null
  }
  getAttribute(n: string) { return this.attrs.get(n) ?? null }
  setAttribute(n: string, v: string) { this.writes.push(`${n}=${v}`); this.attrs.set(n, v) }
  removeAttribute(n: string) { this.writes.push(`-${n}`); this.attrs.delete(n) }
  focus() { this.focused++ }
  setPointerCapture() { throw new Error('NotFoundError') }
  getBoundingClientRect() {
    const [left, top, width, height] = this.rect
    return { left, top, width, height, right: left + width, bottom: top + height }
  }
  addEventListener(type: string, fn: Fn) { (this.listeners.get(type) ?? this.listeners.set(type, new Set()).get(type)!).add(fn) }
  removeEventListener(type: string, fn: Fn) { this.listeners.get(type)?.delete(fn) }
  dispatchEvent(e: any) {
    e.target ??= this
    for (let n: FakeEl | null = this; n; n = e.bubbles ? n.parentElement : null) {
      for (const fn of [...(n.listeners.get(e.type) ?? [])]) fn(e)
      if (e.stopped) break
    }
    return !e.defaultPrevented
  }
}

interface Sent { type: string; on: string; kind: string; e: any }

/** A page: html > body, hit tested by the rectangles (the last and deepest one wins), and every event sent. */
function page() {
  const html = new FakeEl('html', [0, 0, 1000, 1000])
  html.attached = true
  const body = html.add(new FakeEl('body', [0, 0, 1000, 1000]))
  const sent: Sent[] = []
  const inside = (el: FakeEl, x: number, y: number) =>
    x >= el.rect[0] && x < el.rect[0] + el.rect[2] && y >= el.rect[1] && y < el.rect[1] + el.rect[3]
  const at = (el: FakeEl, x: number, y: number): FakeEl | null => {
    for (let i = el.children.length - 1; i >= 0; i--) { const hit = at(el.children[i], x, y); if (hit) return hit }
    return inside(el, x, y) ? el : null
  }
  const docLog: string[] = []
  const doc = {
    elementFromPoint: (x: number, y: number) => at(html, x, y),
    dispatchEvent: (e: any) => { docLog.push(e.type); return true },
  }
  const event = (type: string, init: any, kind: string) => {
    const e = {
      ...init, type, kind, defaultPrevented: false, stopped: false, target: null as any,
      preventDefault() { if (e.cancelable) e.defaultPrevented = true },
      stopPropagation() { e.stopped = true },
    }
    return e as any
  }
  let clock = 1000
  const make = (opts: Partial<AirPointerOptions> = {}): AirPointer => createAirPointer({
    document: doc as never, now: () => clock,
    event: (type, init, kind) => event(type, init, kind) as Event,
    ...opts,
  })
  // one log line per event, on the element it was sent to
  const wrap = FakeEl.prototype.dispatchEvent
  const patch = (el: FakeEl) => {
    el.dispatchEvent = function (this: FakeEl, e: any) {
      sent.push({ type: e.type, on: this.id, kind: e.kind, e })
      return wrap.call(this, e)
    }
  }
  const add = (parent: FakeEl, tag: string, rect: Box, attrs: Record<string, string> = {}) => {
    const el = parent.add(new FakeEl(tag, rect, attrs))
    patch(el)
    return el
  }
  patch(html); patch(body)
  return {
    html, body, sent, docLog, make, add,
    tick: (ms: number) => { clock += ms },
    /** The events sent since the last call, as `type@element`, without the mouse twins unless asked. */
    log(filter: (s: Sent) => boolean = (s) => s.kind !== 'mouse') {
      const out = sent.filter(filter).map((s) => `${s.type}@${s.on}`)
      sent.length = 0
      return out
    },
    clear() { sent.length = 0 },
  }
}

/** body > nav > (a: button, b: button > span), and a plain div. */
function bar() {
  const p = page()
  const nav = p.add(p.body, 'nav', [0, 0, 400, 100], { id: 'nav' })
  const a = p.add(nav, 'button', [0, 0, 100, 100], { id: 'a' })
  const b = p.add(nav, 'button', [100, 0, 100, 100], { id: 'b' })
  const span = p.add(b, 'span', [120, 20, 40, 40], { id: 'span' })
  const empty = p.add(p.body, 'div', [500, 500, 100, 100], { id: 'empty' })
  return { p, nav, a, b, span, empty }
}

test('hover: out, leave, over, enter, move; the common ancestor is not left', () => {
  const { p, a, b, span } = bar()
  const air = p.make()
  air.move(10, 10)
  assert.deepEqual(p.log(), ['pointerover@a', 'pointerenter@html', 'pointerenter@body', 'pointerenter@nav', 'pointerenter@a', 'pointermove@a'])
  air.move(20, 20)
  assert.deepEqual(p.log(), ['pointermove@a'])
  air.move(130, 30)
  assert.deepEqual(p.log(), ['pointerout@a', 'pointerleave@a', 'pointerover@span', 'pointerenter@b', 'pointerenter@span', 'pointermove@span'])
  assert.equal(air.over, span as never)
  assert.equal(air.control, b as never)
  air.move(10, 10)
  assert.deepEqual(p.log(), ['pointerout@span', 'pointerleave@span', 'pointerleave@b', 'pointerover@a', 'pointerenter@a', 'pointermove@a'])
  assert.equal(air.control, a as never)
})

test('each mouse event follows its pointer event; boundary events do not bubble', () => {
  const { p } = bar()
  const air = p.make()
  air.move(10, 10)
  p.clear()
  air.move(130, 30)
  const all = p.sent.map((s) => `${s.type}@${s.on}`)
  assert.deepEqual(all, [
    'pointerout@a', 'mouseout@a', 'pointerleave@a', 'mouseleave@a', 'pointerover@span', 'mouseover@span',
    'pointerenter@b', 'mouseenter@b', 'pointerenter@span', 'mouseenter@span', 'pointermove@span', 'mousemove@span',
  ])
  for (const s of p.sent) assert.equal(s.e.bubbles, !/(enter|leave)$/.test(s.type), s.type)
  const move = p.sent.find((s) => s.type === 'pointermove')!.e
  assert.equal(move.buttons, 0)
  assert.equal(move.pressure, 0)
  assert.equal(move.pointerType, 'mouse')
  assert.equal(move.isPrimary, true)
  assert.equal(move.clientX, 130)
  assert.equal(move.screenY, 30)
  assert.equal(move.width, 1)
  assert.equal(move.composed, true)
  assert.equal(p.sent[0].e.relatedTarget, p.sent.find((s) => s.type === 'pointerover')!.e.target)
})

test('pointer ids are their own, one per air pointer', () => {
  const { p } = bar()
  const one = p.make()
  const two = p.make()
  assert.ok(one.pointerId >= 9500)
  assert.equal(two.pointerId, one.pointerId + 1)
  assert.equal(p.make({ pointerId: 77 }).pointerId, 77)
})

test('press: capture holds the target, and the release away from it clicks the common ancestor', () => {
  const { p, a } = bar()
  const air = p.make()
  air.move(10, 10)
  p.clear()
  air.down()
  assert.equal(air.isDown, true)
  assert.equal(air.target, a as never)
  assert.deepEqual(p.sent.map((s) => s.type), ['pointerdown', 'mousedown'])
  assert.equal(p.sent[0].e.button, 0)
  assert.equal(p.sent[0].e.buttons, 1)
  assert.equal(p.sent[0].e.pressure, 0.5)
  p.clear()
  air.move(130, 30)   // over b: still a
  assert.deepEqual(p.log(), ['pointermove@a'])
  air.up()
  const out = p.log()
  assert.deepEqual(out.slice(0, 2), ['pointerup@a', 'click@nav'])
  assert.deepEqual(out.slice(2), ['pointerout@a', 'pointerleave@a', 'pointerover@span', 'pointerenter@b', 'pointerenter@span'])
  assert.equal(air.isDown, false)
  assert.equal(air.target, null)
})

test('a click on the pressed element, with detail 1', () => {
  const { p } = bar()
  const air = p.make()
  air.move(10, 10)
  air.down()
  p.clear()
  air.up()
  const click = p.sent.find((s) => s.type === 'click')!
  assert.equal(click.on, 'a')
  assert.equal(click.kind, 'pointer')
  assert.equal(click.e.detail, 1)
  assert.equal(click.e.button, 0)
  assert.equal(click.e.buttons, 0)
})

test('no click when released over nothing, a skipped element or a through element', () => {
  const run = (opts: (p: ReturnType<typeof page>) => Partial<AirPointerOptions>) => {
    const { p } = bar()
    const air = p.make(opts(p))
    air.move(10, 10)
    air.down()
    p.clear()
    air.move(550, 550)
    air.up()
    return p.sent.map((s) => s.type)
  }
  // nothing under the point
  const { p } = bar()
  const air = p.make()
  air.move(10, 10); air.down(); p.clear(); air.move(2000, 2000); air.up()
  assert.ok(p.sent.some((s) => s.type === 'pointerup'))
  assert.ok(!p.sent.some((s) => s.type === 'click'))
  assert.ok(!run(() => ({ skip: '#empty' })).includes('click'))
  assert.ok(!run(() => ({ through: (el) => el.id === 'empty' })).includes('click'))
})

test('slop: a trembling still press moves nothing and clicks where it began', () => {
  const { p } = bar()
  const air = p.make({ slop: 8 })
  air.move(10, 10)
  air.down()
  p.clear()
  air.move(14, 12)
  air.move(8, 9)
  assert.equal(air.x, 8)
  assert.equal(p.sent.length, 0)
  air.up()
  const sent = p.sent.filter((s) => s.type === 'pointerup' || s.type === 'click')
  assert.deepEqual(sent.map((s) => [s.type, s.e.clientX, s.e.clientY]), [['pointerup', 10, 10], ['click', 10, 10]])
  assert.ok(!p.sent.some((s) => s.type === 'pointermove'))
})

test('past slop every move is sent at the real point, also back near the start', () => {
  const { p } = bar()
  const air = p.make({ slop: 8 })
  air.move(10, 10)
  air.down()
  p.clear()
  air.move(40, 10)
  air.move(11, 10)
  air.up()
  assert.deepEqual(p.sent.filter((s) => s.type === 'pointermove').map((s) => s.e.clientX), [40, 11])
  assert.equal(p.sent.find((s) => s.type === 'pointerup')!.e.clientX, 11)
})

test('double click: detail 2 and dblclick, then back to 1; too late or too far is 1', () => {
  const { p } = bar()
  const air = p.make()
  const click = () => { air.down(); air.up() }
  air.move(10, 10)
  click()
  p.tick(200)
  p.clear()
  click()
  assert.deepEqual(p.log((s) => s.type.endsWith('click')), ['click@a', 'dblclick@a'])
  p.tick(100)
  click()
  assert.deepEqual(p.sent.filter((s) => s.type.endsWith('click')).map((s) => s.e.detail), [1])
  p.tick(800)
  p.clear()
  click()
  assert.deepEqual(p.sent.filter((s) => s.type.endsWith('click')).map((s) => s.e.detail), [1])
  p.tick(100)
  air.move(40, 10)
  p.clear()
  click()
  assert.deepEqual(p.sent.filter((s) => s.type.endsWith('click')).map((s) => s.e.detail), [1])
})

test('mousedown and mouseup carry the rank of the click', () => {
  const { p } = bar()
  const air = p.make()
  air.move(10, 10)
  air.down(); air.up()
  p.clear()
  air.down(); air.up()
  assert.deepEqual(p.sent.filter((s) => s.type === 'mousedown' || s.type === 'mouseup').map((s) => s.e.detail), [2, 2])
})

test('right button: contextmenu then auxclick, no click; middle: auxclick only', () => {
  const { p } = bar()
  const air = p.make()
  air.move(10, 10)
  air.down({ button: 'right', mods: { shift: true } })
  assert.equal(p.sent.find((s) => s.type === 'pointerdown')!.e.button, 2)
  assert.equal(p.sent.find((s) => s.type === 'pointerdown')!.e.buttons, 2)
  assert.equal(p.sent.find((s) => s.type === 'pointerdown')!.e.shiftKey, true)
  p.clear()
  air.up()
  assert.deepEqual(p.log((s) => /click|menu/.test(s.type)), ['contextmenu@a', 'auxclick@a'])
  air.down({ button: 'middle' })
  p.clear()
  air.up()
  assert.deepEqual(p.log((s) => /click|menu/.test(s.type)), ['auxclick@a'])
})

test('a prevented pointerdown sends no mouse events and gives no focus', () => {
  const { p, a } = bar()
  a.addEventListener('pointerdown', (e) => e.preventDefault())
  const air = p.make()
  air.move(10, 10)
  p.clear()
  air.down()
  air.move(30, 30)
  air.up()
  assert.ok(!p.sent.some((s) => /^mouse(down|up|move)$/.test(s.type)))
  assert.equal(a.focused, 0)
  assert.ok(p.sent.some((s) => s.type === 'click'))
})

test('a prevented mousedown gives no focus', () => {
  const { p, a } = bar()
  a.addEventListener('mousedown', (e) => e.preventDefault())
  const air = p.make()
  air.move(10, 10)
  air.down()
  assert.equal(a.focused, 0)
})

test('focus goes to the nearest focusable ancestor; focus: false gives none; disabled is not focused', () => {
  const { p, b } = bar()
  const air = p.make()
  air.move(130, 30)
  air.down()
  assert.equal(b.focused, 1)
  air.up()
  const off = p.make({ focus: false })
  off.move(130, 30)
  off.down()
  assert.equal(b.focused, 1)
  off.up()
  b.attrs.set('disabled', '')
  air.down()
  assert.equal(b.focused, 1)
})

test('a press over nothing or a skipped element: nothing sent, isDown false, up silent', () => {
  const { p } = bar()
  const air = p.make({ skip: '#empty' })
  for (const [x, y] of [[550, 550], [2000, 2000]]) {
    air.move(x, y)
    p.clear()
    air.down()
    assert.equal(air.isDown, false)
    air.down()
    air.up()
    assert.equal(p.sent.length, 0)
  }
  air.move(550, 550)
  assert.equal(air.over, null)
})

test('a press over nothing never released does not block the next one', () => {
  const { p } = bar()
  const air = p.make()
  air.move(2000, 2000)
  air.down()
  air.move(10, 10)
  p.clear()
  air.down()
  assert.equal(air.isDown, true)
  assert.ok(p.sent.some((s) => s.type === 'pointerdown'))
})

test('down finds the element again: the page may have changed', () => {
  const { p, a, b } = bar()
  const air = p.make()
  air.move(10, 10)
  a.rect = [300, 0, 10, 10]
  b.rect = [0, 0, 100, 100]
  p.clear()
  air.down()
  assert.equal(air.target, b as never)
  assert.deepEqual(p.sent.map((s) => s.type).slice(0, 2), ['pointerout', 'mouseout'])
})

test('through + fallback: the press goes to the fallback, nothing to the page; every move reaches it', () => {
  const { p, empty } = bar()
  const calls: string[] = []
  let down = false
  const fallback: VirtualPointer = {
    move: (x, y) => calls.push(`move ${x},${y}`),
    down: (o) => { down = true; calls.push(`down ${o?.button ?? 'left'}`) },
    up: () => { down = false; calls.push('up') },
    cancel: () => { down = false; calls.push('cancel') },
    leave: () => calls.push('leave'),
    x: 0, y: 0,
    get isDown() { return down },
  }
  const air = p.make({ through: (el) => el === (empty as never), fallback })
  const seen: string[] = []
  air.on('down', (e) => seen.push(`down ${e.fallback} ${e.target}`))
  air.on('up', (e) => seen.push(`up ${e.fallback}`))
  air.on('click', () => seen.push('click'))
  air.on('cancel', (e) => seen.push(`cancel ${e.fallback}`))
  air.move(550, 550)
  assert.equal(air.over, null)
  p.clear()
  air.down()
  assert.equal(air.isDown, true)
  assert.equal(air.target, null)
  air.move(560, 560)
  air.move(10, 10)          // over a button, still the fallback's press
  assert.equal(p.sent.length, 0)
  air.up()
  assert.equal(air.isDown, false)
  assert.deepEqual(calls, ['move 550,550', 'move 550,550', 'down left', 'move 560,560', 'move 10,10', 'up'])
  assert.deepEqual(seen, ['down true null', 'up true'])
  assert.ok(!p.sent.some((s) => s.type === 'click' || s.type === 'pointerup'))

  air.move(550, 550); air.down({ button: 'right' })
  calls.length = 0
  air.cancel()
  assert.deepEqual(calls, ['cancel'])
  assert.equal(air.isDown, false)
  air.down()
  calls.length = 0
  air.leave()
  assert.deepEqual(calls, ['cancel', 'leave'])
  assert.equal(seen.at(-1), 'cancel true')
})

test('a fallback press that ended on its own does not block the next one', () => {
  const g = createGestures({ now: () => 0, setTimer: () => 0, clearTimer: () => {} })
  const { p, empty } = bar()
  const air = p.make({ through: (el) => el === (empty as never), fallback: createVirtualPointer(g) })
  air.move(550, 550)
  air.down()
  assert.equal(air.isDown, true)
  g.cancel('escape')
  assert.equal(air.isDown, false)
  air.down()
  assert.equal(air.isDown, true)
})

test('through without a fallback is like nothing', () => {
  const { p, empty } = bar()
  const air = p.make({ through: (el) => el === (empty as never) })
  air.move(550, 550)
  p.clear()
  air.down()
  assert.equal(air.isDown, false)
  air.up()
  assert.equal(p.sent.length, 0)
})

test('cancel: pointercancel on the target, no mouseup, no click, hover recomputed', () => {
  const { p, span } = bar()
  const air = p.make()
  air.move(10, 10)
  air.down()
  air.move(130, 30)
  p.clear()
  let cancelled = 0
  air.on('cancel', () => cancelled++)
  air.cancel()
  const types = p.sent.map((s) => s.type)
  assert.equal(types[0], 'pointercancel')
  assert.equal(p.sent[0].on, 'a')
  assert.ok(!types.includes('mouseup') && !types.includes('click') && !types.includes('pointerup'))
  assert.equal(air.over, span as never)
  assert.equal(cancelled, 1)
  air.cancel()
  assert.equal(cancelled, 1)
})

test('leave: cancels, sends the way out, takes the marks; the next move starts from nothing', () => {
  const { p, a, nav } = bar()
  const air = p.make()
  air.move(10, 10)
  air.down()
  const overs: (string | null)[] = []
  air.on('over', (now) => overs.push(now.el ? (now.el as unknown as FakeEl).id : null))
  p.clear()
  air.leave()
  assert.deepEqual(p.log(), ['pointercancel@a', 'pointerout@a', 'pointerleave@a', 'pointerleave@nav', 'pointerleave@body', 'pointerleave@html'])
  assert.equal(air.over, null)
  assert.equal(air.control, null)
  assert.equal(air.isDown, false)
  assert.equal(a.getAttribute('data-gos-air'), null)
  assert.equal(nav.getAttribute('data-gos-air'), null)
  assert.deepEqual(overs, [null])
  air.move(10, 10)
  assert.equal(p.log()[0], 'pointerover@a')
})

test('leave from a click handler is not undone by the hover after the release', () => {
  const { p, a } = bar()
  const air = p.make()
  a.addEventListener('click', () => air.leave())
  air.move(10, 10)
  air.down()
  air.up()
  assert.equal(air.over, null)
  assert.equal(a.getAttribute('data-gos-air'), null)
})

test('destroy: leaves, then answers nothing', () => {
  const { p, a } = bar()
  const air = p.make()
  let overs = 0
  air.on('over', () => overs++)
  air.move(10, 10)
  air.destroy()
  assert.equal(a.getAttribute('data-gos-air'), null)
  assert.equal(overs, 2)
  p.clear()
  air.move(130, 30); air.down(); air.up(); air.cancel(); air.leave(); air.destroy()
  air.on('over', () => overs++)
  assert.equal(p.sent.length, 0)
  assert.equal(overs, 2)
  assert.equal(air.isDown, false)
})

test('a target removed during the press: the rest goes to the document', () => {
  const { p, a } = bar()
  const air = p.make()
  air.move(10, 10)
  air.down()
  a.remove()
  p.clear()
  air.move(30, 30)
  air.up()
  assert.deepEqual(p.docLog, ['pointermove', 'mousemove', 'pointerup', 'mouseup'])
  assert.ok(!p.sent.some((s) => s.type === 'click'))
})

test('marks: the chain up to body, down while pressed, only differences are written', () => {
  const { p, nav, a, b, span } = bar()
  const air = p.make()
  air.move(10, 10)
  assert.equal(a.getAttribute('data-gos-air'), 'over')
  assert.equal(nav.getAttribute('data-gos-air'), 'over')
  assert.equal(p.body.getAttribute('data-gos-air'), null)
  assert.equal(p.html.getAttribute('data-gos-air'), null)
  nav.writes.length = 0
  air.move(130, 30)
  assert.equal(a.getAttribute('data-gos-air'), null)
  assert.equal(b.getAttribute('data-gos-air'), 'over')
  assert.equal(span.getAttribute('data-gos-air'), 'over')
  assert.deepEqual(nav.writes, [])
  air.down()
  assert.deepEqual([span, b, nav].map((e) => e.getAttribute('data-gos-air')), ['down', 'down', 'down'])
  air.up()
  assert.deepEqual([span, b, nav].map((e) => e.getAttribute('data-gos-air')), ['over', 'over', 'over'])
  const off = bar()
  const none = off.p.make({ marks: false })
  none.move(10, 10)
  none.down()
  assert.deepEqual(off.a.writes, [])
})

test('marks: two pointers on one element, one leaving does not switch the other off', () => {
  const { p, a, nav } = bar()
  const one = p.make()
  const two = p.make()
  one.move(10, 10)
  two.move(20, 20)
  two.down()
  assert.equal(a.getAttribute('data-gos-air'), 'down')
  two.leave()
  assert.equal(a.getAttribute('data-gos-air'), 'over')
  assert.equal(nav.getAttribute('data-gos-air'), 'over')
  one.leave()
  assert.equal(a.getAttribute('data-gos-air'), null)
})

function range(rect: Box, attrs: Record<string, string> = {}) {
  const p = page()
  const input = p.add(p.body, 'input', rect, { type: 'range', id: 'r', ...attrs })
  const values: string[] = []
  input.addEventListener('input', () => values.push(`input ${input.value}`))
  input.addEventListener('change', () => values.push(`change ${input.value}`))
  return { p, input, values }
}

test('a range input follows the point, lying, with a step, and says change at the end', () => {
  const { p, input, values } = range([100, 0, 200, 20])
  input.min = '0'; input.max = '10'; input.step = '2'
  const air = p.make()
  air.move(150, 10)          // a quarter: 2.5, rounded to 2
  air.down()
  assert.equal(input.value, '2')
  air.move(255, 10)          // 0.775: 7.75, rounded to 8
  air.move(1000, 10)         // out of the element: the capture keeps it, clamped
  air.up()
  assert.deepEqual(values, ['input 2', 'input 8', 'input 10', 'change 10'])
})

test('a standing range counts from the bottom; rtl mirrors a lying one; defaults are 0 to 100', () => {
  const up = range([0, 0, 20, 200])
  const air = up.p.make()
  air.move(10, 50)
  air.down()
  assert.equal(up.input.value, '75')
  const rtl = range([0, 0, 200, 20], { dir: 'rtl' })
  const b = rtl.p.make()
  b.move(50, 10)
  b.down()
  assert.equal(rtl.input.value, '75')
})

test('a disabled range, native: false and a right press drive nothing', () => {
  const off = range([0, 0, 200, 20], { disabled: '' })
  const air = off.p.make()
  air.move(50, 10); air.down(); air.up()
  assert.deepEqual(off.values, [])
  const no = range([0, 0, 200, 20])
  const b = no.p.make({ native: false })
  b.move(50, 10); b.down(); b.up()
  assert.deepEqual(no.values, [])
  const right = range([0, 0, 200, 20])
  const c = right.p.make()
  c.move(50, 10); c.down({ button: 'right' }); c.up()
  assert.deepEqual(right.values, [])
})

test('a disabled control is no control and takes no click', () => {
  const { p, a, b, span } = bar()
  const air = p.make()
  a.attrs.set('disabled', '')
  air.move(10, 10)
  assert.equal(air.control, null)
  p.clear()
  air.down(); air.up()
  assert.ok(!p.sent.some((s) => s.type === 'click'))
  b.attrs.set('disabled', '')
  air.move(130, 30)
  assert.equal(air.over, span as never)
  p.clear()
  air.down(); air.up()
  assert.ok(!p.sent.some((s) => s.type === 'click'))
})

test('aria-disabled and a disabled fieldset give no control', () => {
  const p = page()
  const soft = p.add(p.body, 'div', [0, 0, 50, 50], { role: 'button', 'aria-disabled': 'true' })
  const set = p.add(p.body, 'fieldset', [100, 0, 100, 100], { disabled: '' })
  p.add(set, 'div', [110, 10, 20, 20], { role: 'button' })
  const air = p.make()
  air.move(10, 10)
  assert.equal(air.over, soft as never)
  assert.equal(air.control, null)
  air.move(115, 15)
  assert.equal(air.control, null)
})

test('over fires only when the element or the control changes; off unregisters', () => {
  const { p, a } = bar()
  const air = p.make()
  const seen: [string | null, string | null][] = []
  const off = air.on('over', (now, was) => seen.push([now.el ? 'el' : null, was.el ? 'el' : null]))
  air.move(10, 10)
  air.move(11, 11)
  assert.equal(seen.length, 1)
  a.attrs.set('disabled', '')
  air.move(12, 12)
  assert.equal(seen.length, 2)      // same element, the control went
  off()
  air.move(2000, 2000)
  assert.equal(seen.length, 2)
})

test('down, up and click listeners are told where and on what', () => {
  const { p, a } = bar()
  const air = p.make()
  const seen: string[] = []
  for (const type of ['down', 'up', 'click'] as const) air.on(type, (e) => seen.push(`${type} ${e.x},${e.y} ${(e.target as unknown as FakeEl).id} ${e.button} ${e.fallback}`))
  air.move(10, 10)
  air.down()
  air.up()
  assert.deepEqual(seen, ['down 10,10 a left false', 'up 10,10 a left false', 'click 10,10 a left false'])
  assert.ok(a)
})

test('touch: no mouse events, and a click only under AIR_TAP_PX', () => {
  const { p } = bar()
  const air = p.make({ kind: 'touch' })
  air.move(10, 10)
  air.down()
  air.move(10 + AIR_TAP_PX, 10)
  air.up()
  assert.ok(p.sent.some((s) => s.type === 'click'))
  assert.ok(!p.sent.some((s) => s.type.startsWith('mouse')))
  p.tick(1000)
  p.clear()
  air.move(10, 10)
  air.down()
  air.move(30, 10)
  air.move(10, 10)           // back home: it did travel
  air.up()
  assert.ok(!p.sent.some((s) => s.type === 'click'))
})

test('open shadow roots are looked into, and their host is the parent', () => {
  const p = page()
  const host = p.add(p.body, 'div', [0, 0, 100, 100], { id: 'host' })
  const root = { nodeType: 11, host, elementFromPoint: () => inner }
  const inner = new FakeEl('button', [0, 0, 100, 100], { id: 'inner' }) as FakeEl & { parentNode?: unknown }
  inner.parentNode = root
  ;(host as unknown as { shadowRoot: unknown }).shadowRoot = root
  const air = p.make()
  air.move(10, 10)
  assert.equal(air.over, inner as never)
  assert.equal(host.getAttribute('data-gos-air'), 'over')
})

test('airLabel: aria-label, else title, else the control text, no further than the control', () => {
  const p = page()
  const nav = p.add(p.body, 'nav', [0, 0, 100, 100], { 'aria-label': 'Rooms' })
  const button = p.add(nav, 'button', [0, 0, 50, 50])
  const icon = p.add(button, 'span', [0, 0, 10, 10])
  icon.text = '  Kitchen \n  with a very long name that goes on and on  '
  assert.equal(airLabel(icon as never), 'Kitchen with a very long name that goes')
  button.attrs.set('title', 'Open')
  assert.equal(airLabel(icon as never), 'Open')
  button.attrs.set('aria-label', 'Open the kitchen')
  assert.equal(airLabel(icon as never), 'Open the kitchen')
  assert.equal(airLabel(nav as never), 'Rooms')
  assert.equal(airLabel(p.add(p.body, 'div', [200, 0, 1, 1]) as never), '')
  assert.equal(airLabel(null), '')
  assert.match(AIR_CONTROLS, /data-gos-air-target/)
})

// ---- the capture

/** Pressed on a, with the log emptied. */
function pressed(opts: Partial<AirPointerOptions> = {}) {
  const s = bar()
  const air = s.p.make(opts)
  air.move(10, 10)
  air.down()
  s.p.clear()
  return { ...s, air, id: air.pointerId }
}
const capture = (el: FakeEl, id: number) => capturePointer(el as never, id)
const release = (el: FakeEl, id: number) => releasePointer(el as never, id)
const holds = (el: FakeEl, id: number) => holdsPointer(el as never, id)

test('capture: from the next event on, moves and the release go to the captor, told in the order of a browser', () => {
  const { p, air, empty, id } = pressed()
  assert.equal(capture(empty, id), true)
  assert.equal(holds(empty, id), true)
  assert.equal(air.capture, empty as never)
  assert.deepEqual(p.log(() => true), [], 'nothing is sent in the call')
  air.move(30, 30)
  assert.deepEqual(p.log(() => true), ['gotpointercapture@empty', 'pointermove@empty', 'mousemove@empty'])
  air.move(40, 40)
  assert.deepEqual(p.log(), ['pointermove@empty'])
  air.up()
  // no common ancestor under body: the click is on it
  assert.deepEqual(p.log().slice(0, 3), ['pointerup@empty', 'lostpointercapture@empty', 'click@body'])
  assert.equal(air.capture, null)
  assert.equal(holds(empty, id), false)
})

test('capture events bubble, are not cancelable and carry the pointer', () => {
  const { p, air, nav, id } = pressed()
  capture(nav, id)
  air.move(30, 30)
  air.up()
  const sent = p.sent.filter((s) => s.type.endsWith('pointercapture'))
  assert.deepEqual(sent.map((s) => [s.type, s.e.bubbles, s.e.cancelable, s.e.pointerId, s.e.buttons]),
    [['gotpointercapture', true, false, id, 1], ['lostpointercapture', true, false, id, 0]])
})

test('capture: asked and released just before the release or a cancel, the pending events come first', () => {
  const up = pressed()
  capture(up.empty, up.id)
  up.air.up()
  assert.deepEqual(up.p.log().slice(0, 3), ['gotpointercapture@empty', 'pointerup@empty', 'lostpointercapture@empty'])
  const cut = pressed()
  capture(cut.empty, cut.id)
  cut.air.cancel()
  assert.deepEqual(cut.p.log().slice(0, 3), ['gotpointercapture@empty', 'pointercancel@empty', 'lostpointercapture@empty'])
  const gone = pressed()
  capture(gone.empty, gone.id)
  gone.air.move(30, 30)
  gone.p.clear()
  gone.air.leave()
  assert.deepEqual(gone.p.log().slice(0, 2), ['pointercancel@empty', 'lostpointercapture@empty'])
  assert.equal(holds(gone.empty, gone.id), false)
})

test('capture: another captor, and a release, take effect before the next event', () => {
  const { p, air, nav, empty, id } = pressed()
  capture(empty, id)
  air.move(20, 20)
  p.clear()
  capture(nav, id)
  assert.equal(holds(empty, id), false)
  air.move(30, 30)
  assert.deepEqual(p.log(), ['lostpointercapture@empty', 'gotpointercapture@nav', 'pointermove@nav'])
  release(nav, id)
  assert.equal(air.capture, null)
  air.move(40, 40)
  assert.deepEqual(p.log(), ['lostpointercapture@nav', 'pointermove@a'])
})

test('capture then release with no event between: nothing is told; a release by another element does nothing', () => {
  const { p, air, nav, empty, id } = pressed()
  capture(empty, id)
  release(empty, id)
  air.move(20, 20)
  assert.deepEqual(p.log(), ['pointermove@a'])
  capture(empty, id)
  release(nav, id)
  assert.equal(holds(empty, id), true)
  air.move(30, 30)
  assert.deepEqual(p.log(), ['gotpointercapture@empty', 'pointermove@empty'])
})

test('capture: during pointerup it still holds, a release there changes nothing, the click stays with the captor', () => {
  const { p, air, nav, b, id } = pressed()
  capture(nav, id)
  air.move(130, 30)
  const seen: boolean[] = []
  nav.addEventListener('pointerup', () => { seen.push(holds(nav, id)); release(nav, id); seen.push(holds(nav, id), capture(b, id)) })
  nav.addEventListener('click', () => seen.push(holds(nav, id)))
  p.clear()
  air.up()
  assert.deepEqual(seen, [true, false, false, false])
  assert.deepEqual(p.log().slice(0, 3), ['pointerup@nav', 'lostpointercapture@nav', 'click@nav'])
})

test('capture: none outside a press, on a press over nothing, on the fallback press, or after destroy', () => {
  const { p, empty } = bar()
  const g = createGestures({ now: () => 0, setTimer: () => 0, clearTimer: () => {} })
  const air = p.make({ through: (el) => el.id === 'empty', fallback: createVirtualPointer(g) })
  const id = air.pointerId
  const none = () => {
    p.clear()
    assert.equal(capture(empty, id), false)
    assert.equal(holds(empty, id), false)
    release(empty, id)
    assert.equal(air.capture, null)
    assert.equal(p.sent.length, 0)
  }
  air.move(10, 10)
  none()
  air.move(2000, 2000)
  air.down()
  none()
  air.up()
  air.move(550, 550)
  air.down()
  assert.equal(air.isDown, true)
  none()
  air.up()
  air.destroy()
  none()                     // the id is unknown again: the browser refuses it
})

test('capture: an element outside the page cannot take it', () => {
  const { air, id } = pressed()
  const loose = new FakeEl('div')
  assert.equal(capture(loose, id), false)
  assert.equal(air.capture, null)
})

test('capture: a captor that left the page loses it, untold; then the pressed element, then the document', () => {
  const { p, air, a, empty, id } = pressed()
  capture(empty, id)
  air.move(20, 20)
  p.clear()
  empty.remove()
  assert.equal(holds(empty, id), false)
  assert.equal(air.capture, null)
  air.move(30, 30)
  assert.deepEqual(p.log(() => true), ['pointermove@a', 'mousemove@a'])
  a.remove()
  air.move(40, 40)
  air.up()
  assert.deepEqual(p.docLog, ['pointermove', 'mousemove', 'pointerup', 'mouseup'])
})

test('capture: the pressed element leaves the page, the captor goes on; no click', () => {
  const { p, air, a, empty, id } = pressed()
  capture(empty, id)
  a.remove()
  p.clear()
  air.move(30, 30)
  air.up()
  assert.deepEqual(p.log().slice(0, 4), ['gotpointercapture@empty', 'pointermove@empty', 'pointerup@empty', 'lostpointercapture@empty'])
  assert.deepEqual(p.docLog, [])
  assert.ok(!p.sent.some((s) => s.type === 'click'))
})

test('click with a capture: the common ancestor of the pressed element and the captor, whatever is under the release', () => {
  const run = (to: (s: ReturnType<typeof pressed>) => FakeEl, at: [number, number]) => {
    const s = pressed()
    capture(to(s), s.id)
    s.air.move(...at)
    s.p.clear()
    s.air.up()
    return s.p.log((x) => x.type === 'click')
  }
  assert.deepEqual(run((s) => s.a, [2000, 2000]), ['click@a'], 'over nothing')
  assert.deepEqual(run((s) => s.nav, [10, 10]), ['click@nav'], 'retargeted')
  assert.deepEqual(run((s) => s.b, [10, 10]), ['click@nav'])
  assert.deepEqual(run(() => new FakeEl('div'), [10, 10]), ['click@a'], 'a capture that was refused changes nothing')
  // no common ancestor
  const s = pressed()
  const other = new FakeEl('div')
  other.attached = true
  capture(other, s.id)
  s.air.up()
  assert.ok(!s.p.sent.some((x) => x.type === 'click'))
})

test('capture: an id of no air pointer goes to the browser, which may refuse', () => {
  const calls: string[] = []
  let held = false
  const el = {
    setPointerCapture: (id: number) => { calls.push(`set ${id}`); held = true },
    releasePointerCapture: (id: number) => { calls.push(`release ${id}`); held = false },
    hasPointerCapture: (id: number) => { calls.push(`has ${id}`); return held },
  }
  assert.equal(capturePointer(el as never, 3), true)
  assert.equal(holdsPointer(el as never, 3), true)
  releasePointer(el as never, 3)
  assert.equal(holdsPointer(el as never, 3), false)
  assert.deepEqual(calls, ['set 3', 'has 3', 'release 3', 'has 3'])
  const no = () => { throw new Error('NotFoundError') }
  const refuses = { setPointerCapture: no, releasePointerCapture: no, hasPointerCapture: no }
  assert.equal(capturePointer(refuses as never, 3), false)
  assert.equal(holdsPointer(refuses as never, 3), false)
  assert.doesNotThrow(() => releasePointer(refuses as never, 3))
  assert.equal(capturePointer({} as never, 3), false)
  assert.equal(holdsPointer({} as never, 3), false)
})

test('capture: each air pointer has its own; of one id the last created answers', () => {
  const { p, a, nav, empty } = bar()
  const one = p.make()
  const two = p.make()
  one.move(10, 10); one.down()
  two.move(130, 30); two.down()
  capture(empty, one.pointerId)
  capture(nav, two.pointerId)
  assert.equal(one.capture, empty as never)
  assert.equal(two.capture, nav as never)
  one.up(); two.up()
  const first = p.make({ pointerId: 4242 })
  const last = p.make({ pointerId: 4242 })
  first.move(10, 10); first.down()
  assert.equal(capture(a, 4242), false, 'the last one is not pressed')
  last.move(10, 10); last.down()
  assert.equal(capture(a, 4242), true)
  assert.equal(last.capture, a as never)
  assert.equal(first.capture, null)
  last.destroy()
  assert.equal(capture(a, 4242), true, 'the earlier one answers again')
  assert.equal(first.capture, a as never)
  first.destroy()
})

// ---- end to end

function engine() {
  let now = 0
  const timers: { at: number; fn: () => void }[] = []
  const g = createGestures({ now: () => now, setTimer: (fn, ms) => timers.push({ at: now + ms, fn }), clearTimer: () => {} })
  const pass = (ms: number) => { now += ms; for (const t of timers.splice(0)) t.at <= now ? t.fn() : timers.push(t) }
  return { g, pass }
}

test('end to end with attach: tap, and a hold then a move is a holdDrag', () => {
  const { p, a } = bar()
  const { g, pass } = engine()
  const win = new FakeEl('window')
  attach(a as never, g, { window: win as never })
  const seen: string[] = []
  g.on('tap', (e) => { seen.push(`tap ${e.x},${e.y}`); return true })
  g.on('held', () => { seen.push('held') })
  g.on('holdDrag', (e) => { seen.push(`holdDrag ${e.phase} ${e.x}`); return true })
  const air = p.make()
  air.move(10, 10)
  air.down()
  air.up()
  assert.deepEqual(seen, ['tap 10,10'])
  seen.length = 0
  p.tick(1000)
  air.down()
  pass(400)
  air.move(60, 10)
  air.move(150, 10)        // over another button: the press stays with a
  air.up()
  assert.deepEqual(seen, ['held', 'holdDrag start 60', 'holdDrag move 150', 'holdDrag end 150'])
})

test('end to end with createLayout: an item gets one tap from one press', () => {
  const p = page()
  const item = p.add(p.body, 'button', [0, 0, 50, 50], { id: 'item' })
  const window = new FakeEl('window')
  const host = new FakeEl('div', [0, 0, 800, 600])
  const layout = createLayout(host as never, {
    version: 1,
    zones: { bar: { kind: 'dock', items: ['a'] } },
    items: { a: { type: 'action', icon: 'x', label: 'A' } },
  }, { frame: () => () => {}, window: window as never, attach: { window: window as never } })
  const seen: LayoutEvent[] = []
  layout.on('a:*', (e) => { seen.push(e) })
  layout.item(item as never, 'a', 'bar')
  const air = p.make()
  air.move(10, 10)
  air.down()
  air.up()
  assert.deepEqual(seen.map((e) => e.gesture), ['tap'])
  layout.destroy()
})
