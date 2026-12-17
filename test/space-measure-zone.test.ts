import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createSpace } from '../src/space/index.ts'
import type { Space, SpaceEvents, SpacePage } from '../src/space/index.ts'
import { control, page, win, zone } from './space-fixtures.ts'

const view = { width: 1000, height: 800 }
/** A host that accepts every commit (or none), and the commits it saw. */
const make = (p: SpacePage, o: { accept?: boolean; view?: { width: number; height: number } } = {}) => {
  const space = createSpace({ page: p, view: o.view ?? view })
  const commits: SpaceEvents['commit'][] = []
  space.on('commit', (e) => { commits.push(e); if (o.accept !== false) space.setPage(e.page) })
  return { space, commits }
}
const corner = (space: Space, id: string) => { const r = space.rectOf(id)!; return [r.x, r.y] }
const out = (extra = {}) => zone('z', 'a', { width: null, height: null, at: { to: 'page', corner: 'bottom-right', x: 40, y: 30 }, ...extra })

test('a zone out of its window keeps its top left corner when its measured size shrinks then grows', () => {
  const { space, commits } = make(page([win('a'), out()]))
  space.measure('z', { width: 200, height: 160 })
  assert.deepEqual(space.rectOf('z'), { x: 760, y: 610, width: 200, height: 160 })
  assert.equal(commits.length, 0, 'the first measure is no change of size')
  space.measure('z', { width: 200, height: 38 })
  assert.deepEqual(space.rectOf('z'), { x: 760, y: 610, width: 200, height: 38 })
  space.measure('z', { width: 120, height: 38 })
  assert.deepEqual(space.rectOf('z'), { x: 760, y: 610, width: 120, height: 38 })
  space.measure('z', { width: 200, height: 160 })
  assert.deepEqual(space.rectOf('z'), { x: 760, y: 610, width: 200, height: 160 })
  assert.deepEqual(commits.map((c) => [c.reason, c.id]), [['resize', 'z'], ['resize', 'z'], ['resize', 'z']])
  // the page itself carries the new anchor: the next resolve does not bring the jump back
  space.setPage(space.page)
  assert.deepEqual(corner(space, 'z'), [760, 610])
  space.measure('z', { width: 200, height: 160 })
  assert.equal(commits.length, 3, 'the same size says nothing')
})

test('a zone that grows past the page is brought back inside it', () => {
  const { space } = make(page([win('a'), out()]))
  space.measure('z', { width: 200, height: 160 })
  space.measure('z', { width: 200, height: 760 })
  const r = space.rectOf('z')!
  assert.ok(r.y >= 0 && r.y + r.height <= 800 && r.x + r.width <= 1000, JSON.stringify(r))
  assert.equal(r.height, 760)
})

test('a control anchored at the bottom keeps its anchor and a window is left alone', () => {
  const { space, commits } = make(page([win('a', { at: { to: 'page', corner: 'bottom-left', x: 10, y: 10 } }), control('c')]))
  space.measure('c', { width: 100, height: 40 })
  assert.equal(space.rectOf('c')!.y + 40, 800 - 8)
  space.measure('c', { width: 100, height: 90 })
  assert.equal(space.rectOf('c')!.y + 90, 800 - 8, 'it grows upwards')
  assert.equal(commits.length, 0)
})

test('a change of the view keeps the anchor of an out zone', () => {
  const { space, commits } = make(page([win('a'), out()]))
  space.measure('z', { width: 200, height: 160 })
  space.setView({ width: 1200, height: 900 })
  assert.deepEqual(space.rectOf('z'), { x: 960, y: 710, width: 200, height: 160 })
  assert.equal(commits.length, 0)
})

test('a host that refuses the proposal leaves today\'s behaviour: no loop, no exception', () => {
  const { space, commits } = make(page([win('a'), out()]), { accept: false })
  space.measure('z', { width: 200, height: 160 })
  space.measure('z', { width: 200, height: 38 })
  assert.equal(commits.length, 1)
  assert.deepEqual(space.rectOf('z'), { x: 760, y: 732, width: 200, height: 38 }, 'the anchor kept its bottom edge')
  space.measure('z', { width: 200, height: 38 })
  assert.equal(commits.length, 1)
})

test('a zone held by a grab, and a zone not yet on the page, are not re-anchored', () => {
  const { space, commits } = make(page([win('a')]))
  const grab = space.grabZone('a', 'dock', { at: { x: 30, y: 110 }, rect: { x: 20, y: 100, width: 100, height: 40 } })
  assert.ok(grab)
  grab!.move({ x: 700, y: 400 })
  const id = space.grabs()[0]!.id
  space.measure(id, { width: 100, height: 40 })
  space.measure(id, { width: 100, height: 90 })
  assert.equal(commits.length, 0)
  grab!.cancel()
})
