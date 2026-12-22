/// <reference types="node" />
import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { parseCard, type ProjectCard } from '../../../skill/card/card.mjs'
import { moduleDoc, moduleLabel, orderProjects } from './projects.ts'

const card = (id: string, name = id) => ({ id, name }) as ProjectCard
const ids = (cards: ProjectCard[]) => cards.map((c) => c.id)

test('the listed cards first, in the list’s order, then by name', () => {
  const cards = [card('zed', 'Zed'), card('b'), card('abc', 'abc'), card('a')]
  assert.deepEqual(ids(orderProjects(cards, ['b', 'a'])), ['b', 'a', 'abc', 'zed'])
  assert.deepEqual(ids(cards), ['zed', 'b', 'abc', 'a'])
})

test('a listed id with no card is an error', () => {
  assert.throws(() => orderProjects([card('a')], ['a', 'ghost']), /ghost/)
})

test('a module links to its page only when there is one', () => {
  assert.match(moduleDoc('panels')!, /\/docs\/panels\.md$/)
  assert.equal(moduleDoc('drag'), null)
  assert.equal(moduleDoc('constructor'), null)
  assert.equal(moduleLabel('panels', 'fr'), 'Fenêtres flottantes')
  assert.equal(moduleLabel('constructor', 'en'), 'constructor')
  for (const name of ['gestures', 'panels', 'layout', 'hands', 'apps', 'home', 'grid', 'pages', 'presence', 'handoff', 'relay', 'view'])
    assert.ok(existsSync(new URL(`../../../docs/${name}.md`, import.meta.url)), name)
})

test('our own cards all pass', () => {
  const folder = new URL('./projects/', import.meta.url)
  const order: string[] = JSON.parse(readFileSync(new URL('order.json', folder), 'utf8'))
  const cards = readdirSync(folder)
    .filter((file) => file !== 'order.json')
    .map((file) => {
      const result = parseCard(JSON.parse(readFileSync(new URL(file, folder), 'utf8')), { id: file.replace(/\.json$/, '') })
      assert.ok(result.ok, `${file}: ${result.ok ? '' : result.errors.join(', ')}`)
      assert.deepEqual(result.warnings, [])
      return result.card
    })
  assert.equal(orderProjects(cards, order).length, cards.length)
})
