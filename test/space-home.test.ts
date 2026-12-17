import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createApps } from '../src/apps/index.ts'
import { createHome } from '../src/home/index.ts'
import { connectSpace, createSpace, spaceKind } from '../src/space/index.ts'
import { rules, tile } from './home-fixtures.ts'
import { page, win } from './space-fixtures.ts'

const doc = () => ({
  pages: [
    { id: 'g', tiles: [tile('t', 0, 0)] },
    { id: 's', kind: 'space', data: page([win('a'), win('b', { at: { to: 'page', corner: 'top-left', x: 400, y: 10 } })]) },
  ],
})
const rig = (o: { apply?: boolean; apps?: boolean } = {}) => {
  const apps = o.apps === false ? undefined : createApps()
  apps?.register({ id: 'clock', name: 'clock' })
  const home = createHome({ doc: doc(), rules: rules({ kinds: { space: spaceKind() } }), ...(apps ? { apps } : {}) })
  if (o.apply !== false) home.on('commit', (e) => home.setDoc(e.doc))
  const space = createSpace({ view: { width: 1000, height: 800 } })
  const off = connectSpace(space, home, 's')
  return { home, space, off, apps }
}
const dataOf = (home: ReturnType<typeof createHome>): any => home.doc.pages.find((p) => p.id === 's')!.data

test('the page of the home is the space page, and the space is inactive until its page is shown', () => {
  const { space, home } = rig()
  assert.deepEqual(space.page.elements.map((e) => e.id), ['a', 'b'])
  assert.equal(space.active, home.pages.current === 's')
  assert.equal(space.active, false)
  home.pages.go('s')
  assert.equal(space.active, true)
  home.pages.go('g')
  assert.equal(space.active, false)
})

test('moving a window reaches the document and comes back in the space', () => {
  const { space, home } = rig()
  assert.equal(space.moveTo('a', { x: 200, y: 300 }), true)
  const a = dataOf(home).elements.find((e: any) => e.id === 'a')
  assert.deepEqual(a.at, { to: 'page', corner: 'top-left', x: 200, y: 300 })
  assert.deepEqual(space.rectOf('a'), { x: 200, y: 300, width: 300, height: 200 })
  assert.deepEqual(space.page.elements.find((e) => e.id === 'a')!.at, a.at)
})

test('a host that does not apply the commit keeps the page; setPage(space.page) forgets the kept rectangle', () => {
  const { space, home } = rig({ apply: false })
  assert.equal(space.moveTo('a', { x: 200, y: 300 }), true)
  assert.equal(dataOf(home).elements[0].at.x, 10)
  assert.equal(space.rectOf('a')!.x, 200)       // kept since the drop
  space.setPage(space.page)
  assert.equal(space.rectOf('a')!.x, 10)
})

test('a document changed by the host reaches the space; no such page gives an empty one', () => {
  const { space, home } = rig()
  home.setDoc({ pages: [{ id: 'g', tiles: [] }, { id: 's', kind: 'space', data: page([win('z')]) }] })
  assert.deepEqual(space.page.elements.map((e) => e.id), ['z'])
  home.setDoc({ pages: [{ id: 'g', tiles: [] }] })
  assert.deepEqual(space.page.elements, [])
})

test('the registry of the home is the registry of the space, and undo stops listening', () => {
  const { space, home, apps, off } = rig()
  assert.equal(space.apps, apps)
  assert.ok(space.embedOf('a'))
  off()
  home.setDoc({ pages: [{ id: 's', kind: 'space', data: page([win('q')]) }] })
  assert.deepEqual(space.page.elements.map((e) => e.id), ['a', 'b'])
  const none = rig({ apps: false })
  assert.equal(none.space.apps, null)
})

test('a commit with the page gone proposes nothing', () => {
  const { space, home } = rig({ apply: false })
  let n = 0
  home.on('commit', () => { n++ })
  home.setDoc({ pages: [{ id: 'g', tiles: [] }] })
  space.propose(page([win('a')]))
  assert.equal(n, 0)
})
