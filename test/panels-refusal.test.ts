import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createPanelsCore, type PanelRefusal } from '../src/panels/store.ts'

// Host 800 x 600, margin 8, config maxSize / minWidth / minHeight from DEFAULT_PANELS.
const rig = (def: Record<string, unknown> = {}) => {
  const core = createPanelsCore({ autosave: false })
  core.setHostBox({ width: 800, height: 600 })
  const panel = core.define({ id: 'a', width: 200, ...def })
  core.reportGeometry('a', { width: 200, height: 100 })
  const seen: PanelRefusal[] = []
  core.on('refused', (r) => seen.push(r))
  const max = core.config.maxSize
  // The DOM controller measures the root after every change: do the same.
  core.on('change', () => {
    const s = panel.state
    const r = panel.rect
    core.reportGeometry('a', { width: s.width ?? r.width, height: s.height ?? r.height })
  })
  return { core, panel, seen, max }
}

test('nothing is reported when a request is granted', () => {
  const { panel, seen } = rig()
  panel.moveTo(100, 100)
  panel.resizeTo(300, 150)
  panel.grow(10, 10)
  assert.deepEqual(seen, [])
})

test('a move past the left / top edge reports the edge, what was asked and what was given', () => {
  const { panel, seen } = rig()
  panel.moveTo(40, 30)
  panel.moveTo(-20, -5, { source: 'pointer' })
  assert.deepEqual(panel.rect.x, 8)
  assert.equal(seen.length, 2)
  assert.deepEqual(seen[0], { id: 'a', kind: 'move', edge: 'left', reason: 'edge', source: 'pointer', requested: 60, granted: 32, fresh: true })
  assert.deepEqual(seen[1], { id: 'a', kind: 'move', edge: 'top', reason: 'edge', source: 'pointer', requested: 35, granted: 22, fresh: true })
})

test('a move past the right / bottom edge', () => {
  const { panel, seen } = rig()
  panel.moveTo(592, 492)
  panel.moveTo(700, 600)
  assert.deepEqual(seen.map((r) => [r.edge, r.requested, r.granted]), [['right', 108, 0], ['bottom', 108, 0]])
  assert.deepEqual([panel.rect.x, panel.rect.y], [592, 492])
})

test('a pointer drag held against an edge is fresh once, again after it left the edge', () => {
  const { panel, seen } = rig()
  panel.moveTo(20, 20)
  for (const x of [-5, -10, -30]) panel.moveTo(x, 20, { source: 'pointer' })
  assert.deepEqual(seen.map((r) => r.fresh), [true, false, false])
  panel.moveTo(50, 20, { source: 'pointer' }) // left the edge
  panel.moveTo(-5, 20, { source: 'pointer' })
  assert.deepEqual(seen.map((r) => r.fresh), [true, false, false, true])
})

test('a new gesture is fresh again even when the previous one ended against the edge', () => {
  const { panel, seen } = rig()
  panel.moveTo(-5, 20, { source: 'pointer' })
  panel.setStatus({ dragging: true })
  panel.setStatus({ dragging: false })
  panel.setStatus({ dragging: true })
  panel.moveTo(-5, 20, { source: 'pointer' })
  assert.deepEqual(seen.map((r) => r.fresh), [true, true])
})

test('keyboard steps are always fresh', () => {
  const { panel, seen } = rig()
  panel.moveTo(8, 8)
  panel.moveBy(-10, 0, { source: 'key' })
  panel.moveBy(-10, 0, { source: 'key' })
  assert.deepEqual(seen.map((r) => [r.source, r.edge, r.requested, r.granted, r.fresh]), [
    ['key', 'left', 10, 0, true],
    ['key', 'left', 10, 0, true],
  ])
})

test('a move that is only snapped is not a refusal', () => {
  const { panel, seen } = rig()
  panel.moveTo(14, 14, { snap: true })
  assert.deepEqual(seen, [])
  assert.deepEqual([panel.rect.x, panel.rect.y], [8, 8])
})

test('what the engine allows does not change: moves and resizes land where they did', () => {
  const { panel } = rig()
  panel.moveTo(-50, 9999)
  assert.deepEqual([panel.rect.x, panel.rect.y], [8, 492])
  panel.moveTo(300, 100)
  panel.resizeTo(5000, 5000)
  assert.deepEqual([panel.rect.width, panel.rect.height], [800 - 300 - 8, 600 - 100 - 8])
})

test('resize past the host edge: reason edge, right and bottom', () => {
  const { panel, seen } = rig()
  panel.moveTo(300, 100)
  panel.resizeTo(600, 600)
  assert.deepEqual(seen.map((r) => [r.kind, r.edge, r.reason, r.requested, r.granted]), [
    ['resize', 'right', 'edge', 400, 292],
    ['resize', 'bottom', 'edge', 500, 392],
  ])
})

test('resize past maxSize: reason max', () => {
  const core = createPanelsCore({ autosave: false, config: { ...createPanelsCore().config, maxSize: 400 } })
  core.setHostBox({ width: 2000, height: 2000 })
  const p = core.define({ id: 'a', width: 200 })
  core.reportGeometry('a', { width: 200, height: 100 })
  const seen: PanelRefusal[] = []
  core.on('refused', (r) => seen.push(r))
  core.on('change', () => core.reportGeometry('a', { width: p.state.width ?? 200, height: p.state.height ?? 100 }))
  p.resizeTo(500, 450)
  assert.deepEqual(seen.map((r) => [r.edge, r.reason, r.requested, r.granted]), [['right', 'max', 300, 200], ['bottom', 'max', 350, 300]])
  assert.deepEqual([p.rect.width, p.rect.height], [400, 400])
})

test('resize under the minimum: reason min, and the minimum of the caller counts', () => {
  const { panel, seen, core } = rig()
  panel.resizeTo(core.config.minWidth - 50, core.config.minHeight - 20)
  assert.deepEqual(seen.map((r) => [r.edge, r.reason]), [['right', 'min'], ['bottom', 'min']])
  seen.length = 0
  panel.resizeTo(300)
  panel.resizeTo(150, undefined, { minWidth: 260, source: 'pointer' })
  assert.equal(panel.rect.width, 260)
  assert.deepEqual(seen.map((r) => [r.edge, r.reason, r.requested, r.granted]), [['right', 'min', 150, 40]])
})

test('grow: a refused height step reports kind grow, and a granted one nothing', () => {
  const { panel, seen } = rig()
  panel.moveTo(100, 100)
  panel.resizeTo(300, 492 - 0) // the whole height available: 600 - 100 - 8
  assert.equal(panel.rect.height, 492)
  assert.equal(panel.state.canGrow.bottom, false)
  assert.equal(panel.state.canGrow.right, true)
  panel.grow(0, 40, { source: 'key' })
  assert.equal(panel.rect.height, 492)
  assert.deepEqual(seen.filter((r) => r.kind === 'grow'), [
    { id: 'a', kind: 'grow', edge: 'bottom', reason: 'edge', source: 'key', requested: 40, granted: 0, fresh: true },
  ])
  seen.length = 0
  panel.grow(-100, -100) // shrinking is granted
  assert.deepEqual(seen, [])
})

test('grow cut short reports what was given', () => {
  const { panel, seen } = rig()
  panel.moveTo(100, 100)
  panel.resizeTo(300, 480)
  seen.length = 0
  panel.grow(0, 40)
  assert.deepEqual(seen.map((r) => [r.kind, r.edge, r.requested, r.granted]), [['grow', 'bottom', 40, 12]])
})

test('canGrow follows the host, the place and maxSize', () => {
  const { panel, core } = rig()
  assert.deepEqual(panel.state.canGrow, { right: true, bottom: true })
  panel.moveTo(592, 492)
  panel.resizeTo(200, 100)
  assert.deepEqual(panel.state.canGrow, { right: false, bottom: false })
  core.setHostBox({ width: 1200, height: 900 })
  assert.deepEqual(panel.state.canGrow, { right: true, bottom: true })
})

test('canGrow changes are announced as a change of the panel', () => {
  const { panel, core } = rig()
  const states: boolean[] = []
  panel.on('change', (s) => states.push(s.canGrow.bottom))
  panel.moveTo(100, 100)
  panel.resizeTo(300, 492)
  assert.equal(states.at(-1), false)
  core.setHostBox({ width: 800, height: 900 })
  assert.equal(states.at(-1), true)
})

test('a non-finite request is ignored and reports nothing', () => {
  const { panel, seen } = rig()
  panel.moveTo(Number.NaN, 5)
  panel.grow(Number.NaN)
  assert.deepEqual(seen, [])
})
