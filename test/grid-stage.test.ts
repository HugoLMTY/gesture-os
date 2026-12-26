import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createGestures } from '../src/gestures.ts'
import { createGrid, createGridStage, DEFAULT_GRID, type GridLimits, type GridStageOptions, type GridTile } from '../src/grid/index.ts'
import type { PressConfig } from '../src/types.ts'
import { fakeDom, FakeObserver, type FakeEl } from './stage-fixtures.ts'

const cfg: PressConfig = { tapPx: 5, touchFactor: 2.4, clickMs: 450, holdMs: 300, doubleMs: 320, doublePx: 40, multiTapMs: 450, multiTapPx: 14 }
// 4 columns, 6 rows in a host of 344 x 520 at (0, 0): cells of 80 x 80, gap 8.
const LIMITS: GridLimits = { columns: 4, rows: 6, sizeOf: () => ({ min: { w: 1, h: 1 }, max: { w: 4, h: 4 } }) }
const tile = (id: string, col: number, row: number, width = 1, height = 1): GridTile => ({ id, col, row, width, height })

function build(options: GridStageOptions = {}, size = { width: 344, height: 520 }, keys = false) {
  const { host, win } = fakeDom()
  host.clientWidth = size.width
  host.clientHeight = size.height
  host.rect = { left: 0, top: 0, ...size }
  const g = createGestures({ config: cfg, now: () => 0, setTimer: () => 0, clearTimer: () => undefined, ticker: () => () => undefined })
  const grid = createGrid({
    limits: LIMITS, tiles: [tile('a', 0, 0), tile('b', 2, 0, 2, 1)], gestures: g, window: win, config: DEFAULT_GRID, keys,
    frame: () => () => undefined, setTimeout: () => 0, clearTimeout: () => undefined,
  })
  const stage = createGridStage(host as never, grid, options)
  const el = (id: string) => stage.el(id) as unknown as FakeEl
  const ghost = () => host.children.find((c) => c.attrs.has('data-gos-grid-ghost'))
  const down = (from: FakeEl, x: number, y: number) => from.dispatch('pointerdown', { clientX: x, clientY: y })
  const move = (x: number, y: number) => win.dispatch('pointermove', { clientX: x, clientY: y })
  const up = (x: number, y: number) => win.dispatch('pointerup', { clientX: x, clientY: y })
  return { host, win, grid, stage, el, ghost, down, move, up }
}

test('one element per tile of the plan, mounted and placed, following setTiles', () => {
  const calls: string[] = []
  const r = build({ tile: (_el, t) => { calls.push(`make ${t.id}`); return () => calls.push(`gone ${t.id}`) } })
  assert.deepEqual(r.host.children.map((c) => c.getAttribute('data-gos-grid-tile')), ['a', 'b'])
  assert.equal(r.el('a').getAttribute('data-gos-tile'), 'a', 'mounted on the grid')
  assert.equal(r.el('b').style.position, 'absolute')
  assert.equal(r.el('b').style.transform, 'translate(176px, 0px)')
  assert.equal(r.el('b').style.width, '168px')
  assert.equal(r.el('b').style.height, '80px')
  const b = r.el('b')
  r.grid.setTiles([tile('b', 0, 1), tile('c', 1, 0)])
  assert.equal(r.el('b'), b, 'kept, not made again')
  assert.equal(b.style.transform, 'translate(0px, 88px)')
  assert.equal(r.stage.el('a'), undefined)
  assert.deepEqual(r.host.children.map((c) => c.getAttribute('data-gos-grid-tile')), ['b', 'c'])
  assert.deepEqual(calls, ['make a', 'make b', 'gone a', 'make c'])
})

test('a dragged tile follows the pointer, the others show the preview, and the commit is applied', () => {
  const r = build()
  r.down(r.el('a'), 40, 40)
  r.move(60, 40)
  r.move(218, 40)
  assert.equal(r.el('a').style.transform, 'translate(178px, 0px)', 'under the pointer, not on its cell')
  assert.equal(r.el('b').style.transform, 'translate(176px, 88px)', 'pushed in the preview')
  r.up(218, 40)
  assert.equal(r.el('a').style.transform, 'translate(176px, 0px)')
  assert.equal(r.grid.tiles.find((t) => t.id === 'a')!.col, 2)
})

test('apply: false leaves the plan to the application', () => {
  const r = build({ apply: false })
  let asked: GridTile[] = []
  r.grid.on('commit', ({ tiles }) => { asked = tiles })
  r.down(r.el('a'), 40, 40); r.move(60, 40); r.move(218, 40); r.up(218, 40)
  assert.equal(asked.find((t) => t.id === 'a')!.col, 2)
  assert.equal(r.grid.tiles.find((t) => t.id === 'a')!.col, 0)
  assert.equal(r.el('a').style.transform, 'translate(0px, 0px)', 'back on its cell until setTiles')
  r.grid.setTiles(asked)
  assert.equal(r.el('a').style.transform, 'translate(176px, 0px)')
})

test('resize: a handle per tile, after the content', () => {
  const r = build({ resize: true, tile: (el) => { el.appendChild((el.ownerDocument as { createElement(t: string): FakeEl }).createElement('p') as never) } })
  const kids = r.el('a').children
  assert.equal(kids.length, 2)
  const handle = kids[1]!
  assert.equal(handle.attrs.has('data-gos-grid-resize'), true)
  r.down(handle, 80, 80); r.move(100, 100); r.move(168, 168)
  assert.equal(r.el('a').style.width, '168px')
  r.up(168, 168)
  assert.deepEqual(r.grid.tiles.find((t) => t.id === 'a'), tile('a', 0, 0, 2, 2))
})

test('a tile dragged in from a tray has a ghost until it is dropped', () => {
  const r = build()
  const source = fakeDom().host
  assert.equal(r.grid.beginPlace('n', { width: 1, height: 1 }, { button: 0, pointerId: 1, isPrimary: true, clientX: 500, clientY: 500, pointerType: 'mouse', currentTarget: source } as never), true)
  assert.equal(r.ghost()!.getAttribute('data-gos-grid-ghost'), 'n')
  r.move(40, 216)
  assert.equal(r.ghost()!.style.transform, 'translate(0px, 176px)')
  assert.equal(r.stage.el('n'), undefined)
  r.up(40, 216)
  assert.equal(r.ghost(), undefined)
  assert.equal(r.el('n').style.transform, 'translate(0px, 176px)')
})

test('a host with no size: tiles are placed once it has one', () => {
  const r = build({}, { width: 0, height: 0 })
  assert.equal(r.el('b').style.transform, undefined)
  r.host.clientWidth = 344; r.host.clientHeight = 520
  r.grid.setLimits(LIMITS)
  assert.equal(r.el('b').style.transform, 'translate(176px, 0px)')
})

test('a tile callback that throws does not stop the others; the undo removes everything', (t) => {
  t.mock.method(console, 'error', () => undefined)
  const gone: string[] = []
  const r = build({ tile: (_el, x) => { if (x.id === 'a') throw new Error('no'); return () => gone.push(x.id) } })
  assert.equal(r.host.children.length, 2)
  assert.equal(r.el('a').style.width, '80px')
  r.stage()
  r.stage()
  assert.deepEqual(gone, ['b'])
  assert.equal(r.host.children.length, 0)
  assert.equal(r.host.count(), 0)
  assert.equal(r.win.count(), 0)
  r.grid.setTiles([tile('z', 0, 0)])
  assert.equal(r.host.children.length, 0)
})

test('the tiles event: only when the plan really changes', () => {
  const r = build()
  const seen: number[] = []
  r.grid.on('tiles', (tiles) => seen.push(tiles.length))
  r.grid.setTiles([tile('b', 2, 0, 2, 1), tile('a', 0, 0)])
  assert.deepEqual(seen, [], 'the same plan in another order')
  const plan = [tile('a', 0, 0), tile('b', 2, 0, 2, 1)]
  r.grid.setTiles(plan)
  plan[0]!.col = 1
  r.grid.setTiles(plan)
  assert.deepEqual(seen, [2], 'edited in place and given back')
})

test('the resize observer is the given window’s', () => {
  const r = build()
  const mine = FakeObserver.all.find((o) => o.watched.has(r.host))
  assert.ok(mine, 'the host is watched by the window’s ResizeObserver')
  r.host.clientWidth = 696
  FakeObserver.fire(r.host)
  assert.equal(r.el('a').style.width, '168px')
})

test('grip: none by default, the stage’s own with true, the caller’s with a function', () => {
  assert.equal(build().el('a').children.length, 0)
  assert.equal(build({ grip: false }).el('a').children.length, 0)
  const own = build({ grip: true }).el('a').children
  assert.equal(own.length, 1)
  assert.equal(own[0]!.attrs.has('data-gos-grid-grip'), true)
  const r = build({ grip: (el) => (el.ownerDocument as { createElement(t: string): FakeEl }).createElement('button') as never })
  const grip = r.el('a').children[0]!
  assert.equal(grip.tag, 'button')
  assert.equal(grip.attrs.has('data-gos-grid-grip'), true)
  assert.equal(grip.attrs.has('tabindex'), false, 'the caller’s element is left as it is')
  r.down(grip, 40, 40); r.move(60, 40); r.move(128, 40); r.up(128, 40)
  assert.equal(r.grid.tiles.find((t) => t.id === 'a')!.col, 1, 'it drags')
})

test('the stage’s grips are named, and focusable when the grid reads keys', () => {
  const quiet = build({ grip: true, resize: true }).el('a').children
  assert.deepEqual(quiet.map((c) => [c.getAttribute('aria-label'), c.getAttribute('role'), c.getAttribute('tabindex')]),
    [['Move a', 'button', null], ['Resize a', 'button', null]])
  const r = build({ grip: true, resize: true }, undefined, true)
  const [grip, handle] = r.el('a').children
  assert.deepEqual([grip!.getAttribute('tabindex'), handle!.getAttribute('tabindex')], ['0', '0'])
  handle!.dispatch('keydown', { key: 'ArrowRight' })
  assert.equal(r.grid.tiles.find((t) => t.id === 'a')!.width, 2)
  grip!.dispatch('keydown', { key: 'ArrowDown' })
  assert.equal(r.grid.tiles.find((t) => t.id === 'a')!.row, 1)
})
