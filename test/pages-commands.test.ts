import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createPages } from '../src/pages/core.ts'
import { pageCommands } from '../src/pages/commands.ts'
import { createCommands } from '../src/commands.ts'
import { resolveBindings } from '../src/bindings.ts'

const NO = { shift: false, ctrl: false, alt: false, meta: false }

function setup(layer = {}) {
  const pages = createPages({ pages: [{ id: 'a' }, { id: 'b' }, { id: 'c' }], config: { loop: false } })
  const os = createCommands({ bindings: resolveBindings(layer), mac: false, ticker: () => () => {} })
  return { pages, os }
}

test('registers next, prev and go; no default binding', () => {
  const { pages, os } = setup()
  const off = pageCommands(pages, os)
  const names = os.describe().map((c) => c.name)
  for (const n of ['pages.next', 'pages.prev', 'pages.go']) assert.ok(names.includes(n), n)
  assert.ok(!names.includes('pages.page'))
  assert.equal(os.run('pages.next'), true)
  assert.equal(pages.current, 'b')
  assert.equal(os.run('pages.prev'), true)
  assert.equal(pages.current, 'a')
  assert.equal(os.run('pages.prev'), false, 'cannot move: not taken')
  assert.equal(os.run('pages.go', { id: 'c' }), true)
  assert.equal(pages.current, 'c')
  assert.equal(os.run('pages.go', { id: 'zz' }), false)
  assert.equal(os.run('pages.go'), false)
  assert.equal(os.run('pages.go', { id: 3 }), false)
  off()
  assert.equal(os.run('pages.next'), false)
})

test('a binding from the config reaches the page change', () => {
  const { pages, os } = setup({ 'pages.next': ['key:Alt+L'] })
  pageCommands(pages, os)
  assert.equal(os.key({ key: 'l', mods: { ...NO, alt: true } }), true)
  assert.equal(pages.current, 'b')
})

test('a prefix, and a choice that follows the live list', () => {
  const { pages, os } = setup()
  const off = pageCommands(pages, os, { prefix: 'wall', choice: true })
  const find = (n: string) => os.describe().find((c) => c.name === n)
  assert.ok(find('wall.next'))
  assert.equal(find('wall.page')?.kind, 'choice')
  assert.deepEqual(find('wall.page')?.options, ['a', 'b', 'c'])
  assert.equal(os.get<string>('wall.page'), 'a')
  os.restore({ choices: { 'wall.page': 'c' } })
  assert.equal(pages.current, 'c')
  pages.setPages([{ id: 'x' }, { id: 'c' }])
  assert.deepEqual(find('wall.page')?.options, ['x', 'c'])
  off()
  assert.equal(find('wall.next'), undefined)
  assert.equal(find('wall.page'), undefined)
})

test('a host without choice() still gets the commands', () => {
  const { pages } = setup()
  const names: string[] = []
  const off = pageCommands(pages, { command: (n) => { names.push(n); return () => undefined } }, { choice: true })
  assert.deepEqual(names, ['pages.next', 'pages.prev', 'pages.go'])
  off()
})
