import { test, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { createCommands } from '../src/commands.ts'
import { resolveBindings } from '../src/bindings.ts'
import { checkLayout, createLayout, createLayoutCore, parseLayout, type LayoutEvent } from '../src/layout/index.ts'
import type { PressConfig } from '../src/types.ts'

const spec = (over: Record<string, unknown> = {}) => ({
  version: 1,
  narrow: 600,
  zones: { bottom: { kind: 'dock', items: ['send', 'plain', 'locked', 'ghost'] } },
  items: {
    send: { type: 'action', icon: 'x', label: 'Send', drag: true },
    plain: { type: 'action', icon: 'x', label: 'Plain' },
    locked: { type: 'action', icon: 'x', label: 'Locked', drag: true, when: 'open' },
    ghost: { type: 'action', icon: 'x', label: 'Ghost', drag: true, show: 'open' },
    ...over,
  },
})
const seq = (layout: { emit: Function }, item: string, id?: string | number) => {
  const base = id === undefined ? {} : { id }
  return {
    start: (dx = 0, dy = 0) => layout.emit(item, 'drag', { ...base, phase: 'start', dx, dy, at: { x: 10 + dx, y: 10 + dy } }),
    move: (dx: number, dy: number) => layout.emit(item, 'drag', { ...base, phase: 'move', dx, dy, at: { x: 10 + dx, y: 10 + dy } }),
    end: (dx: number, dy: number, cancelled = false) => layout.emit(item, 'drag', { ...base, phase: 'end', dx, dy, cancelled }),
  }
}

test('the spec reads drag, validates it, and the view exposes it', () => {
  const core = createLayoutCore(spec())
  const items = core.view().zones[0].entries.flatMap((e) => (e.type === 'item' ? [e.item] : e.type === 'group' ? e.items : []))
  assert.deepEqual(items.map((i) => [i.id, i.drag]), [['send', true], ['plain', false], ['locked', true]])
  assert.equal(parseLayout(spec()).items.send.drag, true)
  assert.equal(parseLayout(spec()).items.plain.drag, undefined)
  const bad = checkLayout(spec({ plain: { type: 'action', icon: 'x', label: 'P', drag: 'yes' } }))
  assert.ok(bad.errors.some((m) => m.includes('items.plain.drag')))
  assert.equal(checkLayout(spec()).warnings.length, 0)
  core.destroy()
})

test('the taker of start owns the stream: move and end go to it only', () => {
  const core = createLayoutCore(spec())
  const a: LayoutEvent[] = [], b: LayoutEvent[] = []
  core.on('send:drag', (e) => { a.push(e); return e.phase === 'start' ? undefined : undefined })
  core.on('*:drag', (e) => { b.push(e) }, { priority: -1 })
  const s = seq(core, 'send')
  assert.equal(s.start(), true)
  assert.equal(s.move(5, 7), true)
  assert.equal(s.end(8, 9), true)
  assert.deepEqual(a.map((e) => [e.phase, e.dx, e.dy, e.cancelled]), [['start', 0, 0, undefined], ['move', 5, 7, undefined], ['end', 8, 9, false]])
  assert.deepEqual(a[1].at, { x: 15, y: 17 })
  assert.equal(a[0].trigger, 'send:drag')
  assert.equal(a[0].zone, 'bottom')
  assert.equal(b.length, 0, 'a lower handler hears nothing of a stream it did not take')
  assert.equal(s.move(1, 1), false, 'nothing follows an ended stream')
  core.destroy()
})

test('a handler that passes on start does not own the stream; the next one does', () => {
  const core = createLayoutCore(spec())
  const first: string[] = [], second: string[] = []
  core.on('send:drag', (e) => { first.push(e.phase!); return false }, { priority: 1 })
  core.on('send:drag', (e) => { second.push(e.phase!) })
  const s = seq(core, 'send')
  s.start(); s.move(3, 3); s.end(3, 3)
  assert.deepEqual(first, ['start'])
  assert.deepEqual(second, ['start', 'move', 'end'])
  core.destroy()
})

test('no taker: nothing follows and the item can still be tapped', () => {
  const core = createLayoutCore(spec())
  const s = seq(core, 'send')
  assert.equal(s.start(), false)
  assert.equal(s.move(4, 4), false)
  assert.equal(s.end(4, 4), false)
  const taps: string[] = []
  core.on('send:tap', (e) => { taps.push(e.gesture) })
  assert.equal(core.emit('send', 'tap'), true)
  assert.deepEqual(taps, ['tap'])
  core.destroy()
})

test('cancelled is carried by end, and mods too', () => {
  const core = createLayoutCore(spec())
  const seen: LayoutEvent[] = []
  core.on('send:drag', (e) => { seen.push(e) })
  core.emit('send', 'drag', { phase: 'start', mods: { shift: true } })
  core.emit('send', 'drag', { phase: 'end', cancelled: true, dx: 2, dy: 3 })
  assert.equal(seen[0].mods.shift, true)
  assert.deepEqual([seen[1].phase, seen[1].cancelled, seen[1].dx], ['end', true, 2])
  core.destroy()
})

test('a drag needs a phase, and an item with drag: true', () => {
  const core = createLayoutCore(spec())
  const seen: string[] = []
  core.on('*:drag', (e) => { seen.push(e.item) })
  assert.equal(core.emit('send', 'drag'), false)
  assert.equal(core.emit('send', 'drag', { phase: 'bogus' as never }), false)
  assert.equal(core.emit('plain', 'drag', { phase: 'start' }), false)
  assert.equal(core.emit('nope', 'drag', { phase: 'start' }), false)
  assert.deepEqual(seen, [])
  core.destroy()
})

test('a disabled or hidden item emits no drag', () => {
  let open = false
  const core = createLayoutCore(spec(), { state: () => ({ open }) })
  const seen: string[] = []
  core.on('*:drag', (e) => { seen.push(e.item) })
  assert.equal(core.emit('locked', 'drag', { phase: 'start' }), false)
  assert.equal(core.emit('ghost', 'drag', { phase: 'start' }), false)
  assert.deepEqual(seen, [])
  open = true
  core.refresh()
  assert.equal(core.emit('locked', 'drag', { phase: 'start' }), true)
  assert.equal(core.emit('ghost', 'drag', { phase: 'start' }), true)
  core.destroy()
})

test('a stream that started still ends when its item gets disabled', () => {
  let open = true
  const core = createLayoutCore(spec(), { state: () => ({ open }) })
  const seen: string[] = []
  core.on('locked:drag', (e) => { seen.push(e.phase!) })
  core.emit('locked', 'drag', { phase: 'start' })
  open = false
  core.refresh()
  core.emit('locked', 'drag', { phase: 'end' })
  assert.deepEqual(seen, ['start', 'end'])
  core.destroy()
})

test('two streams at once do not mix, by id and by item', () => {
  const core = createLayoutCore(spec({ other: { type: 'action', icon: 'x', label: 'O', drag: true } }))
  const seen: string[] = []
  core.on('*:drag', (e) => { seen.push(`${e.item}/${e.id ?? ''}/${e.phase}/${e.dx}`) })
  const p1 = seq(core, 'send', 1), p2 = seq(core, 'send', 2)
  p1.start(); p2.start(); p1.move(1, 0); p2.move(9, 0); p2.end(9, 0); p1.end(1, 0)
  assert.deepEqual(seen, [
    'send/1/start/0', 'send/2/start/0', 'send/1/move/1', 'send/2/move/9', 'send/2/end/9', 'send/1/end/1',
  ])
  seen.length = 0
  seq(core, 'send').start()
  assert.equal(seq(core, 'send', 3).move(1, 1), false, 'an id that never started has no stream')
  core.destroy()
})

test('a second start on the same stream cancels the first', () => {
  const core = createLayoutCore(spec())
  const seen: string[] = []
  core.on('send:drag', (e) => { seen.push(`${e.phase}${e.cancelled === undefined ? '' : e.cancelled ? '!' : ''}`) })
  const s = seq(core, 'send')
  s.start(); s.start()
  assert.deepEqual(seen, ['start', 'end!', 'start'])
  core.destroy()
})

test('destroy ends the open streams as cancelled', () => {
  const core = createLayoutCore(spec())
  const seen: string[] = []
  core.on('send:drag', (e) => { seen.push(`${e.phase}:${e.cancelled}`) })
  core.emit('send', 'drag', { phase: 'start' })
  core.destroy()
  assert.deepEqual(seen, ['start:undefined', 'end:true'])
})

test('a throwing handler is logged and does not break the stream', () => {
  const core = createLayoutCore(spec())
  const original = console.error
  const logged: unknown[] = []
  console.error = (e: unknown) => { logged.push(e) }
  try {
    let n = 0
    core.on('send:drag', (e) => { if (e.phase === 'move') throw new Error('boom'); n++ })
    const s = seq(core, 'send')
    assert.equal(s.start(), true)
    assert.equal(s.move(1, 1), true)
    assert.equal(s.end(1, 1), true)
    assert.equal(n, 2)
    assert.equal(logged.length, 1)
  } finally { console.error = original }
  core.destroy()
})

test('a command bound to <item>:drag is a ContinuousCommand with its own stream per id', () => {
  const log: string[] = []
  const os = createCommands({ mac: false, bindings: resolveBindings({ pull: ['send:drag'] }) })
  const core = createLayoutCore(spec(), { commands: os })
  os.command('pull', {
    start: (e) => { log.push(`start ${e.phase} ${e.args.item} ${e.args.zone}`) },
    move: (e) => { log.push(`move ${e.args.dx},${e.args.dy} ${e.at?.x}`) },
    end: (e) => { log.push(`end ${e.cancelled}`) },
  })
  const a = seq(core, 'send', 1), b = seq(core, 'send', 2)
  assert.equal(a.start(), true)
  assert.equal(b.start(), true)
  a.move(4, 5); b.move(1, 2)
  a.end(4, 5); b.end(1, 2, true)
  assert.deepEqual(log, [
    'start start send bottom', 'start start send bottom', 'move 4,5 14', 'move 1,2 11', 'end false', 'end true',
  ])
  core.destroy()
})

test('a handler wins over a bound command; a bound command that refuses start leaves no stream', () => {
  const os = createCommands({ mac: false, bindings: resolveBindings({ pull: ['send:drag'] }) })
  const core = createLayoutCore(spec(), { commands: os })
  const log: string[] = []
  os.command('pull', { start: () => false, move: () => { log.push('move') }, end: () => { log.push('end') } })
  const s = seq(core, 'send')
  assert.equal(s.start(), false)
  assert.equal(s.move(1, 1), false)
  assert.deepEqual(log, [])
  core.on('send:drag', () => {})
  assert.equal(s.start(), true)
  s.move(1, 1); s.end(1, 1)
  assert.deepEqual(log, [], 'the handler owns the stream, the command hears nothing')
  core.destroy()
})

test('activate() on a draggable item emits tap only', () => {
  const core = createLayoutCore(spec())
  const seen: string[] = []
  core.on('send:*', (e) => { seen.push(e.gesture) })
  core.focusStart()
  assert.equal(core.activate(), true)
  assert.deepEqual(seen, ['tap'])
  core.destroy()
})

// ---- DOM ----

type Fn = (ev: any) => void
class FakeEl {
  listeners = new Map<string, Set<Fn>>()
  rect = { left: 0, top: 0, width: 0, height: 0 }
  clientWidth = 0
  addEventListener(type: string, fn: Fn) { (this.listeners.get(type) ?? this.listeners.set(type, new Set()).get(type)!).add(fn) }
  removeEventListener(type: string, fn: Fn) { this.listeners.get(type)?.delete(fn) }
  count() { return [...this.listeners.values()].reduce((n, s) => n + s.size, 0) }
  getBoundingClientRect() { return { ...this.rect, right: this.rect.left + this.rect.width, bottom: this.rect.top + this.rect.height } }
  setPointerCapture() {}
  dispatch(type: string, props: Record<string, unknown> = {}) {
    const ev = {
      type, target: this, pointerId: 1, pointerType: 'mouse', button: 0, clientX: 5, clientY: 5,
      shiftKey: false, ctrlKey: false, altKey: false, metaKey: false,
      stopPropagation() {}, preventDefault() {}, key: '', ...props,
    }
    for (const fn of [...(this.listeners.get(type) ?? [])]) fn(ev)
  }
}
class FakeObserver { observe() {} unobserve() {} disconnect() {} constructor(_cb: () => void) {} }
const original = (globalThis as any).ResizeObserver
beforeEach(() => { (globalThis as any).ResizeObserver = FakeObserver })
afterEach(() => { (globalThis as any).ResizeObserver = original })

const press: PressConfig = { tapPx: 5, touchFactor: 2.4, clickMs: 450, holdMs: 60, doubleMs: 30, doublePx: 40, multiTapMs: 450, multiTapPx: 14 }
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

function rig() {
  const host = new FakeEl()
  host.clientWidth = 800
  host.rect = { left: 0, top: 0, width: 800, height: 600 }
  const window = new FakeEl()
  const layout = createLayout(host as never, spec(), { press, frame: () => () => {}, window: window as never, attach: { window: window as never } })
  return { layout, window }
}

test('DOM: a press that moves past the slop drags: start, move, end with travel, source and mods', () => {
  const { layout } = rig()
  const seen: LayoutEvent[] = []
  layout.on('send:drag', (e) => { seen.push(e) })
  const el = new FakeEl()
  layout.item(el as never, 'send', 'bottom')
  el.dispatch('pointerdown', { clientX: 10, clientY: 10 })
  el.dispatch('pointermove', { clientX: 12, clientY: 10 })
  assert.equal(seen.length, 0, 'inside the tolerance nothing starts')
  el.dispatch('pointermove', { clientX: 30, clientY: 14, shiftKey: true })
  el.dispatch('pointermove', { clientX: 40, clientY: 20 })
  el.dispatch('pointerup', { clientX: 40, clientY: 20 })
  assert.deepEqual(seen.map((e) => e.phase), ['start', 'move', 'end'])
  assert.deepEqual([seen[0].source, seen[0].zone, seen[0].at], ['mouse', 'bottom', { x: 30, y: 14 }])
  assert.deepEqual([seen[0].dx, seen[0].dy, seen[0].mods.shift], [20, 4, true])
  assert.deepEqual([seen[1].dx, seen[1].dy], [30, 10])
  assert.equal(seen[2].cancelled, false)
  layout.destroy()
})

test('DOM: Escape and pointercancel end with cancelled', () => {
  const { layout, window } = rig()
  const seen: LayoutEvent[] = []
  layout.on('send:drag', (e) => { seen.push(e) })
  const el = new FakeEl()
  layout.item(el as never, 'send')
  el.dispatch('pointerdown', { clientX: 10, clientY: 10 })
  el.dispatch('pointermove', { clientX: 40, clientY: 10 })
  window.dispatch('keydown', { key: 'Escape' })
  assert.deepEqual(seen.map((e) => [e.phase, e.cancelled]), [['start', undefined], ['end', true]])
  seen.length = 0
  el.dispatch('pointerdown', { clientX: 10, clientY: 10 })
  el.dispatch('pointermove', { clientX: 40, clientY: 10 })
  el.dispatch('pointercancel')
  assert.deepEqual(seen.map((e) => [e.phase, e.cancelled]), [['start', undefined], ['end', true]])
  layout.destroy()
})

test('DOM: a plain tap on a draggable item is still a tap, and nothing starts', async () => {
  const { layout } = rig()
  const seen: string[] = []
  layout.on('send:*', (e) => { seen.push(`${e.gesture}${e.phase ? ':' + e.phase : ''}`) })
  const el = new FakeEl()
  layout.item(el as never, 'send')
  el.dispatch('pointerdown', { clientX: 10, clientY: 10 })
  el.dispatch('pointermove', { clientX: 11, clientY: 11 })
  el.dispatch('pointerup', { clientX: 11, clientY: 11 })
  await sleep(80)
  assert.deepEqual(seen, ['tap'])
  layout.destroy()
})

test('DOM: when nobody takes start, nothing follows (no move, no end)', () => {
  const { layout } = rig()
  const seen: string[] = []
  layout.on('send:drag', (e) => { seen.push(e.phase!); return false })
  const el = new FakeEl()
  layout.item(el as never, 'send')
  el.dispatch('pointerdown', { clientX: 10, clientY: 10 })
  el.dispatch('pointermove', { clientX: 40, clientY: 10 })
  el.dispatch('pointermove', { clientX: 50, clientY: 10 })
  el.dispatch('pointerup')
  assert.deepEqual(seen, ['start'])
  layout.destroy()
})

test('DOM: an item without drag: true gets no drag, and the same listeners as before', () => {
  const { layout } = rig()
  const seen: string[] = []
  layout.on('*:drag', (e) => { seen.push(e.item) })
  const plain = new FakeEl(), send = new FakeEl()
  layout.item(plain as never, 'plain')
  layout.item(send as never, 'send')
  assert.equal(plain.count(), send.count())
  plain.dispatch('pointerdown', { clientX: 10, clientY: 10 })
  plain.dispatch('pointermove', { clientX: 60, clientY: 10 })
  plain.dispatch('pointerup')
  assert.deepEqual(seen, [])
  layout.destroy()
})

test('DOM: the stream id is the pointer id', () => {
  const { layout } = rig()
  const seen: string[] = []
  layout.on('*:drag', (e) => { seen.push(`${e.item}/${e.id}/${e.phase}`) })
  const a = new FakeEl()
  layout.item(a as never, 'send')
  a.dispatch('pointerdown', { pointerId: 1, pointerType: 'touch', clientX: 0, clientY: 0 })
  a.dispatch('pointermove', { pointerId: 1, pointerType: 'touch', clientX: 40, clientY: 0 })
  a.dispatch('pointerup', { pointerId: 1, pointerType: 'touch', clientX: 40, clientY: 0 })
  assert.deepEqual(seen, ['send/1/start', 'send/1/end'], 'the move that leaves the slop is the start')
  layout.destroy()
})

test('DOM: removing the element mid-drag ends the stream as cancelled', () => {
  const { layout } = rig()
  const seen: LayoutEvent[] = []
  layout.on('send:drag', (e) => { seen.push(e) })
  const el = new FakeEl()
  const off = layout.item(el as never, 'send', 'bottom')
  el.dispatch('pointerdown', { clientX: 10, clientY: 10 })
  el.dispatch('pointermove', { clientX: 40, clientY: 10 })
  off()
  assert.deepEqual(seen.map((e) => [e.phase, e.cancelled]), [['start', undefined], ['end', true]])
  assert.equal(el.count(), 0)
  layout.destroy()
})

test('DOM: a command bound to <item>:drag follows the pointer', () => {
  const log: string[] = []
  const os = createCommands({ mac: false, bindings: resolveBindings({ pull: ['send:drag'] }) })
  os.command('pull', {
    start: (e) => { log.push(`start ${e.source}`) },
    move: (e) => { log.push(`move ${e.args.dx}`) },
    end: (e) => { log.push(`end ${e.cancelled}`) },
  })
  const host = new FakeEl()
  host.clientWidth = 800
  const window = new FakeEl()
  const layout = createLayout(host as never, spec(), { press, commands: os, frame: () => () => {}, window: window as never, attach: { window: window as never } })
  const el = new FakeEl()
  layout.item(el as never, 'send')
  el.dispatch('pointerdown', { clientX: 10, clientY: 10 })
  el.dispatch('pointermove', { clientX: 40, clientY: 10 })
  el.dispatch('pointermove', { clientX: 50, clientY: 10 })
  el.dispatch('pointerup', { clientX: 50, clientY: 10 })
  assert.deepEqual(log, ['start mouse', 'move 40', 'end false'])
  layout.destroy()
})

test('DOM: a press held and then moved is a drag too', async () => {
  const { layout } = rig()
  const seen: string[] = []
  layout.on('send:*', (e) => { seen.push(`${e.gesture}:${e.phase ?? ''}`) })
  const el = new FakeEl()
  layout.item(el as never, 'send')
  el.dispatch('pointerdown', { clientX: 10, clientY: 10 })
  await sleep(100)
  el.dispatch('pointermove', { clientX: 60, clientY: 10 })
  el.dispatch('pointerup', { clientX: 60, clientY: 10 })
  assert.deepEqual(seen, ['drag:start', 'drag:end'])
  layout.destroy()
})
