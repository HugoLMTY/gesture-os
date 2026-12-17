import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createPointerField } from '../src/field.ts'
import { connectSpaceField, createSpace, spaceTargetAt } from '../src/space/index.ts'
import type { SpaceFieldTarget } from '../src/space/index.ts'
import { page, win } from './space-fixtures.ts'

const rig = () => {
  const space = createSpace({
    page: page([win('a'), win('b', { at: { to: 'page', corner: 'top-left', x: 500, y: 10 } })]),
    view: { width: 1000, height: 800 },
  })
  let now = 0
  const field = createPointerField<SpaceFieldTarget>({ now: () => now, setTimer: () => 0, clearTimer: () => {}, targetAt: spaceTargetAt(space) })
  const off = connectSpaceField(space, field)
  const commits: any[] = []
  space.on('commit', (e) => { commits.push(e) })
  const refused: string[] = []
  space.on('refused', (e) => { refused.push(`${e.what}:${e.id}:${e.reason}`) })
  return { space, field, off, commits, refused, tick: (ms = 16) => { now += ms } }
}

test('two actors move two windows by their bars at once', () => {
  const r = rig()
  r.field.move('ann', 100, 20); r.field.move('bob', 600, 20)
  r.field.down('ann'); r.field.down('bob')
  r.tick()
  r.field.move('ann', 160, 120); r.field.move('bob', 640, 220)
  r.tick()
  assert.equal(r.space.grabs().length, 2)
  r.field.move('ann', 200, 300); r.field.move('bob', 700, 320)
  r.field.up('ann'); r.field.up('bob')
  assert.equal(r.space.grabs().length, 0)
  const moves = r.commits.filter((c) => c.reason === 'move')
  assert.equal(moves.length, 2)
  assert.deepEqual(r.space.rectOf('a')!.x, 110)
  assert.deepEqual(r.space.rectOf('b')!.x, 600)
})

test('an actor cannot take the window another one holds: busy, and the drag is left unclaimed', () => {
  const r = rig()
  r.field.move('ann', 100, 20); r.field.down('ann'); r.tick()
  r.field.move('ann', 150, 60)
  r.field.move('bob', 120, 70)
  r.field.down('bob'); r.tick()
  r.field.move('bob', 200, 200)
  assert.ok(r.refused.some((x) => x === 'grab:a:busy'))
  assert.equal(r.space.grabs().length, 1)
  r.field.up('bob'); r.field.up('ann')
  assert.equal(r.space.grabs().length, 0)
})

test('a tap raises, a tap on the body of the front window changes nothing, off stops listening', () => {
  const r = rig()
  r.field.move('ann', 100, 100); r.field.down('ann'); r.field.up('ann')
  assert.equal(r.commits.at(-1)?.reason, 'raise')
  const n = r.commits.length
  r.field.down('ann'); r.field.up('ann')
  assert.equal(r.commits.length, n)
  r.off()
  r.field.move('bob', 600, 100); r.field.down('bob'); r.field.up('bob')
  assert.equal(r.commits.length, n)
})

test('a window is resized by its edge', () => {
  const r = rig()
  r.field.move('ann', 309, 100)
  r.field.down('ann'); r.tick()
  r.field.move('ann', 340, 100); r.tick()
  r.field.move('ann', 360, 100)
  r.field.up('ann')
  assert.equal(r.commits.at(-1)?.reason, 'resize')
  assert.ok(r.space.rectOf('a')!.width > 300)
})
