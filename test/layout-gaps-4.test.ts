import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createLayoutCore } from '../src/layout/index.ts'

const spec = {
  version: 1,
  zones: { rail: { kind: 'rail', items: ['a'] }, dock: { kind: 'dock', side: 'bottom', items: ['x'] } },
  items: { a: { type: 'action', icon: 'circle', label: 'a' }, x: { type: 'action', icon: 'circle', label: 'x' } },
}
const make = () => {
  const layout = createLayoutCore(spec)
  layout.setHostSize(400, 700)
  layout.setZoneRect('rail', { x: 340, y: 100, width: 60, height: 500 })
  return layout
}

test('a band floating just above a bottom bar covers the bottom by default', () => {
  const layout = make()
  layout.setObstacle('band', { x: 0, y: 560, width: 400, height: 56 })
  assert.equal(layout.insets().bottom, 140)
  assert.equal(layout.insets().top, 0)
  assert.equal(layout.room('rail'), 560)
})

test('a wrapper taller than the band it draws is taken for a top one unless edge says bottom', () => {
  const layout = make()
  // the element's box reaches far above the visible band: its centre is in the top half
  const box = { x: 0, y: 60, width: 400, height: 560 }
  layout.setObstacle('band', box)
  assert.equal(layout.insets().top, 620)
  assert.equal(layout.insets().bottom, 0)
  assert.equal(layout.room('rail'), 80)
  layout.setObstacle('band', box, { edge: 'bottom' })
  assert.equal(layout.insets().top, 0)
  assert.equal(layout.insets().bottom, 640)
  assert.equal(layout.room('rail'), 60)
})

test('a band floating above a bottom bar with edge: bottom takes room from the bottom only', () => {
  const layout = make()
  layout.setObstacle('band', { x: 0, y: 440, width: 400, height: 180 }, { edge: 'bottom' })
  assert.equal(layout.insets().bottom, 260)
  assert.equal(layout.room('rail'), 440)
})
