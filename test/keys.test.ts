import { test } from 'node:test'
import assert from 'node:assert/strict'
import { attachKeys } from '../src/keys.ts'
import { createCommands } from '../src/commands.ts'
import type { CommandsOptions } from '../src/commands.ts'
import { resolveBindings } from '../src/bindings.ts'
import type { BindingsLayer } from '../src/bindings.ts'

/** A target with only add/removeEventListener, like the fake elements of dom.test.ts. */
function fakeTarget() {
  const l = new Map<string, Set<EventListener>>()
  const t = {
    addEventListener(type: string, fn: EventListener) { (l.get(type) ?? l.set(type, new Set()).get(type)!).add(fn) },
    removeEventListener(type: string, fn: EventListener) { l.get(type)?.delete(fn) },
    count: (type: string) => l.get(type)?.size ?? 0,
  }
  const press = (init: Record<string, unknown>) => {
    const ev = { type: 'keydown', key: '', code: '', repeat: false, isComposing: false, shiftKey: false, ctrlKey: false, altKey: false, metaKey: false,
      target: null as unknown, prevented: 0, preventDefault() { this.prevented++ }, ...init }
    for (const fn of [...(l.get('keydown') ?? [])]) fn(ev as unknown as Event)
    return ev
  }
  return { t: t as unknown as EventTarget & { count(type: string): number }, press }
}
function rig(layer: BindingsLayer, o: CommandsOptions = {}) {
  const os = createCommands({ bindings: resolveBindings(layer), mac: false, ...o })
  const log: string[] = []
  const reg = (n: string, ret?: boolean) => os.command(n, (e) => { log.push(`${n} ${e.trigger} ${e.source}`); return ret })
  return { os, log, reg }
}

test('a bound key calls the command, preventDefault when taken, and detach removes the listener', () => {
  const { os, log, reg } = rig({ explode: ['key:E'], undo: ['key:Mod+Z'], esc: ['key:Escape'] })
  reg('explode'); reg('undo'); reg('esc')
  const f = fakeTarget()
  const off = attachKeys(f.t, os)
  assert.equal(f.t.count('keydown'), 1)
  const a = f.press({ key: 'e' })
  assert.equal(a.prevented, 1)
  f.press({ key: 'Z', ctrlKey: true })
  f.press({ key: 'Escape' })
  const none = f.press({ key: 'q' })
  assert.equal(none.prevented, 0)
  assert.deepEqual(log, ['explode key:E key', 'undo key:Mod+Z key', 'esc key:Escape key'])
  off()
  assert.equal(f.t.count('keydown'), 0)
  f.press({ key: 'e' })
  assert.equal(log.length, 3)
})

test('preventDefault: false leaves the event alone', () => {
  const { os, reg } = rig({ a: ['key:E'] })
  reg('a')
  const f = fakeTarget()
  attachKeys(f.t, os, { preventDefault: false })
  assert.equal(f.press({ key: 'e' }).prevented, 0)
})

test('Mod is Meta on a Mac and Ctrl elsewhere; the binding text stays Mod', () => {
  for (const mac of [false, true]) {
    const { os, log, reg } = rig({ undo: ['key:Mod+Z'] }, { mac })
    reg('undo')
    const f = fakeTarget()
    attachKeys(f.t, os)
    f.press({ key: 'z', ctrlKey: true })
    f.press({ key: 'z', metaKey: true })
    assert.equal(log.length, 1, `mac=${mac}`)
    assert.equal(log[0], 'undo key:Mod+Z key')
    f.press({ key: 'z', metaKey: true, ctrlKey: true })    // extra modifier: not exact
    assert.equal(log.length, 1)
  }
})

test('modifiers are exact: Shift+E and E are different; unlisted modifiers do not match', () => {
  const { os, log, reg } = rig({ a: ['key:E'], b: ['key:Shift+E'], c: ['key:Alt+L'] })
  reg('a'); reg('b'); reg('c')
  const f = fakeTarget()
  attachKeys(f.t, os)
  f.press({ key: 'e' })
  f.press({ key: 'E', shiftKey: true })
  f.press({ key: 'e', ctrlKey: true })
  f.press({ key: 'l' })
  f.press({ key: 'l', altKey: true })
  f.press({ key: 'l', altKey: true, shiftKey: true })
  assert.deepEqual(log, ['a key:E key', 'b key:Shift+E key', 'c key:Alt+L key'])
})

test('Shift is ignored for printable symbols, not for letters or named keys', () => {
  const { os, log, reg } = rig({ help: ['key:?'], find: ['key:/'], plus: ['key:+'], tab: ['key:Tab'] })
  reg('help'); reg('find'); reg('plus'); reg('tab')
  const f = fakeTarget()
  attachKeys(f.t, os)
  f.press({ key: '?', shiftKey: true })       // '?' needs Shift on a US keyboard
  f.press({ key: '?' })
  f.press({ key: '/' })
  f.press({ key: '+', shiftKey: true })
  f.press({ key: 'Tab', shiftKey: true })     // named key: Shift counts
  f.press({ key: 'Tab' })
  assert.deepEqual(log, ['help key:? key', 'help key:? key', 'find key:/ key', 'plus key:+ key', 'tab key:Tab key'])
  // a binding written with Shift on a symbol matches both ways
  const b = rig({ help: ['key:Shift+?'] })
  b.reg('help')
  const g = fakeTarget()
  attachKeys(g.t, b.os)
  g.press({ key: '?', shiftKey: true })
  g.press({ key: '?' })
  assert.equal(b.log.length, 2)
})

test('named keys: Space, arrows, function keys', () => {
  const { os, log, reg } = rig({ a: ['key:Space'], b: ['key:Up'], c: ['key:Shift+F10'] })
  reg('a'); reg('b'); reg('c')
  const f = fakeTarget()
  attachKeys(f.t, os)
  f.press({ key: ' ' })
  f.press({ key: 'ArrowUp' })
  f.press({ key: 'F10', shiftKey: true })
  assert.deepEqual(log, ['a key:Space key', 'b key:ArrowUp key', 'c key:Shift+F10 key'])
})

test('AZERTY: a digit typed as a symbol is read from the physical key (code DigitN)', () => {
  const { os, log, reg } = rig({ one: ['key:1'], two: ['key:2'] })
  reg('one'); reg('two')
  const f = fakeTarget()
  attachKeys(f.t, os)
  f.press({ key: '&', code: 'Digit1' })
  f.press({ key: 'é', code: 'Digit2' })
  f.press({ key: '2', code: 'Digit2' })
  f.press({ key: '&', code: 'KeyA' })        // not a digit key: left alone
  assert.deepEqual(log, ['one key:1 key', 'two key:2 key', 'two key:2 key'])
  // os.key tolerates the same raw input
  assert.equal(os.key({ key: '&', code: 'Digit1', mods: { shift: false, ctrl: false, alt: false, meta: false } }), true)
})

test('repeat: commands fire on repeat only with repeat: true; value steps unless repeat: false', () => {
  const { os, log, reg } = rig({
    plain: ['key:P'], again: [{ trigger: 'key:A', repeat: true }],
    level: [{ trigger: 'key:L', step: 0.1 }, { trigger: 'key:K', step: 0.1, repeat: false }],
  })
  reg('plain'); reg('again')
  let v = 0
  os.value('level', { range: [0, 10], get: () => v, set: (n) => { v = n } })
  const f = fakeTarget()
  attachKeys(f.t, os)
  assert.equal(f.press({ key: 'p', repeat: true }).prevented, 0)
  f.press({ key: 'a', repeat: true })
  f.press({ key: 'l', repeat: true }); f.press({ key: 'l', repeat: true })
  f.press({ key: 'k', repeat: true })
  f.press({ key: 'p' })
  assert.deepEqual(log, ['again key:A key', 'plain key:P key'])
  assert.ok(Math.abs(v - 0.2) < 1e-9)
})

test('ignored: composing, bare modifiers, editable targets, filter', () => {
  const { os, log, reg } = rig({ a: ['key:E'], s: ['key:Shift+E'] })
  reg('a'); reg('s')
  const f = fakeTarget()
  attachKeys(f.t, os, { filter: (ev) => ev.key !== 'x' })
  f.press({ key: 'e', isComposing: true })
  f.press({ key: 'Shift', shiftKey: true })
  f.press({ key: 'Control', ctrlKey: true })
  f.press({ key: 'Alt', altKey: true })
  f.press({ key: 'Meta', metaKey: true })
  f.press({ key: 'e', target: { tagName: 'INPUT' } })
  f.press({ key: 'e', target: { tagName: 'textarea' } })
  f.press({ key: 'e', target: { tagName: 'DIV', isContentEditable: true } })
  f.press({ key: 'e', target: { tagName: 'SELECT' } })
  assert.deepEqual(log, [])
  f.press({ key: 'e', target: { tagName: 'DIV' } })
  assert.equal(log.length, 1)
  // editable: true opts in
  const g = fakeTarget()
  attachKeys(g.t, os, { editable: true })
  g.press({ key: 'e', target: { tagName: 'INPUT' } })
  assert.equal(log.length, 2)
  // a filter that refuses
  const h = fakeTarget()
  attachKeys(h.t, os, { filter: () => false })
  h.press({ key: 'e' })
  assert.equal(log.length, 2)
})

test('a key skipped by when is not taken and not prevented', () => {
  const { os, reg } = rig({ a: [{ trigger: 'key:E', when: 'ready' }] }, { state: () => ({ ready: false }) })
  reg('a')
  const f = fakeTarget()
  attachKeys(f.t, os)
  assert.equal(f.press({ key: 'e' }).prevented, 0)
})
