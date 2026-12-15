import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  cellAt, clampTile, edgeScrollSpeed, firstFreeSpot, fitSize, gridMetrics, maxHeightFor, maxWidthFor, moveTile, placeTile,
  positionRefusals, removeTile, resizeTile, resolveGrid, rowsToShow, sameLayout, sanitizeGrid, sizeLabel, sizeRefusals,
  snapOrigin, snapSize, tileAtCell, tileBounds, tileBox, tilesOverlap, transposed, transposedRange, usedRows,
  type GridLimits, type GridTile,
} from '../src/grid/geometry.ts'

// A small grid: 4 columns, 6 rows, a tile at most 4 high.
const LIMITS: GridLimits = { columns: 4, rows: 6, sizeOf: () => ({ min: { w: 1, h: 1 }, max: { w: 4, h: 4 } }) }

function tile(id: string, col: number, row: number, width = 1, height = 1): GridTile {
  return { id, col, row, width, height }
}
function cell(tiles: GridTile[] | null, id: string) {
  const found = tiles?.find((other) => other.id === id)
  return found ? [found.col, found.row, found.width, found.height] : null
}

test('tilesOverlap sees tiles that share a cell', () => {
  assert.equal(tilesOverlap(tile('a', 0, 0, 2, 2), tile('b', 1, 1)), true)
  assert.equal(tilesOverlap(tile('a', 0, 0, 2, 2), tile('b', 2, 0)), false)
  assert.equal(tilesOverlap(tile('a', 0, 0, 2, 2), tile('b', 0, 2)), false)
})

test('clampTile brings the tile whole into the grid and keeps its size in range', () => {
  assert.deepEqual(clampTile(tile('a', 3, 0, 2, 1), LIMITS), tile('a', 2, 0, 2, 1))
  assert.deepEqual(clampTile(tile('a', 0, 5, 1, 3), LIMITS), tile('a', 0, 3, 1, 3))
  assert.deepEqual(clampTile(tile('a', -2, -1), LIMITS), tile('a', 0, 0))
  assert.deepEqual(clampTile(tile('a', 0, 0, 9, 9), LIMITS), tile('a', 0, 0, 4, 4))
  assert.deepEqual(clampTile(tile('a', 0, 0, 0, 0), LIMITS), tile('a', 0, 0, 1, 1))
  const ranged: GridLimits = { columns: 6, rows: 12, sizeOf: () => ({ min: { w: 3, h: 2 }, max: { w: 5, h: 8 } }) }
  assert.deepEqual(clampTile(tile('a', 5, 11, 1, 1), ranged), tile('a', 3, 10, 3, 2))
  assert.deepEqual(clampTile(tile('a', 0, 0, 6, 12), ranged), tile('a', 0, 0, 5, 8))
  assert.deepEqual(clampTile(tile('a', 0, 0, 9, 99), { columns: 6, rows: 12 }), tile('a', 0, 0, 6, 12), 'no sizeOf: as big as the grid')
})

test('resolveGrid leaves a clean layout alone, pushes what is covered down and cascades', () => {
  const clean = [tile('a', 0, 0), tile('b', 1, 0), tile('c', 0, 1, 2)]
  assert.deepEqual(resolveGrid(clean, 'a', LIMITS), clean)
  const pushed = resolveGrid([tile('a', 0, 0, 2, 2), tile('b', 1, 1)], 'a', LIMITS)
  assert.deepEqual(cell(pushed, 'a'), [0, 0, 2, 2])
  assert.deepEqual(cell(pushed, 'b'), [1, 2, 1, 1])
  const cascade = resolveGrid([tile('a', 0, 0, 1, 2), tile('b', 0, 1), tile('c', 0, 2)], 'a', LIMITS)
  assert.deepEqual(cell(cascade, 'b'), [0, 2, 1, 1])
  assert.deepEqual(cell(cascade, 'c'), [0, 3, 1, 1])
})

test('resolveGrid keeps the array order, and gives null when a tile would leave by the bottom', () => {
  assert.deepEqual(resolveGrid([tile('z', 0, 3), tile('a', 0, 0, 1, 4)], 'a', LIMITS)?.map((t) => t.id), ['z', 'a'])
  assert.equal(resolveGrid([tile('a', 0, 4, 1, 2), tile('b', 0, 5)], 'a', LIMITS), null)
})

test('placeTile, moveTile, resizeTile, removeTile', () => {
  const placed = placeTile([tile('a', 0, 0)], tile('b', 2, 1), LIMITS)
  assert.deepEqual(cell(placed, 'a'), [0, 0, 1, 1])
  assert.deepEqual(cell(placed, 'b'), [2, 1, 1, 1])
  assert.deepEqual(placeTile([tile('a', 0, 0)], tile('a', 3, 3), LIMITS), [tile('a', 3, 3)], 'same id: replaced')
  assert.equal(placeTile([tile('a', 0, 5, 4, 1)], tile('b', 0, 5, 4, 1), LIMITS), null, 'b is pinned, a is pushed out')

  const moved = moveTile([tile('a', 0, 0), tile('b', 2, 0)], 'a', 2, 0, LIMITS)
  assert.deepEqual(cell(moved, 'a'), [2, 0, 1, 1])
  assert.deepEqual(cell(moved, 'b'), [2, 1, 1, 1])
  assert.deepEqual(cell(moveTile([tile('a', 0, 0, 2)], 'a', 9, 0, LIMITS), 'a'), [2, 0, 2, 1])
  assert.equal(moveTile([tile('a', 0, 0)], 'x', 1, 1, LIMITS), null)

  assert.deepEqual(cell(resizeTile([tile('a', 1, 1)], 'a', 2, 2, LIMITS), 'a'), [1, 1, 2, 2])
  assert.deepEqual(cell(resizeTile([tile('a', 3, 0)], 'a', 2, 1, LIMITS), 'a'), [2, 0, 2, 1], 'moves back to stay whole')
  const resized = resizeTile([tile('a', 0, 0), tile('b', 1, 0)], 'a', 2, 1, LIMITS)
  assert.deepEqual(cell(resized, 'b'), [1, 1, 1, 1])
  const ranged: GridLimits = { columns: 6, rows: 12, sizeOf: () => ({ min: { w: 3, h: 2 }, max: { w: 6, h: 6 } }) }
  assert.deepEqual(cell(resizeTile([tile('a', 0, 0, 4, 4)], 'a', 1, 1, ranged), 'a'), [0, 0, 3, 2])
  assert.deepEqual(cell(resizeTile([tile('a', 0, 0, 4, 4)], 'a', 6, 12, ranged), 'a'), [0, 0, 6, 6])

  assert.deepEqual(removeTile([tile('a', 0, 0), tile('b', 1, 1)], 'a'), [tile('b', 1, 1)])
})

test('sameLayout compares whatever the order', () => {
  const a = [tile('a', 0, 0), tile('b', 1, 0)]
  assert.equal(sameLayout(a, [tile('b', 1, 0), tile('a', 0, 0)]), true)
  assert.equal(sameLayout(a, [tile('a', 0, 0), tile('b', 1, 1)]), false)
  assert.equal(sameLayout(a, [tile('a', 0, 0)]), false)
})

test('firstFreeSpot finds the first place in row order, or null', () => {
  assert.deepEqual(firstFreeSpot([], { width: 2, height: 2 }, LIMITS), { col: 0, row: 0 })
  assert.deepEqual(firstFreeSpot([tile('a', 0, 0, 3, 1)], { width: 2, height: 1 }, LIMITS), { col: 0, row: 1 })
  assert.deepEqual(firstFreeSpot([tile('a', 0, 0, 2, 1)], { width: 2, height: 1 }, LIMITS), { col: 2, row: 0 })
  assert.deepEqual(firstFreeSpot([tile('a', 0, 0, 4, 5)], { width: 4, height: 1 }, LIMITS), { col: 0, row: 5 })
  assert.equal(firstFreeSpot([tile('a', 0, 0, 4, 6)], { width: 1, height: 1 }, LIMITS), null)
  assert.equal(firstFreeSpot([], { width: 5, height: 1 }, LIMITS), null)
  assert.equal(firstFreeSpot([], { width: NaN, height: 1 }, LIMITS), null)
})

test('transposing is its own inverse and keeps a valid layout valid on the turned grid', () => {
  const t = tile('a', 1, 2, 3, 4)
  assert.deepEqual(transposed(t), tile('a', 2, 1, 4, 3))
  assert.deepEqual(transposed(transposed(t)), t)
  const portrait: GridLimits = { columns: 6, rows: 12 }
  const landscape: GridLimits = { columns: 12, rows: 6 }
  const layout = [tile('a', 0, 0, 6, 8), tile('b', 0, 8, 6, 4)]
  const turned = layout.map(transposed)
  assert.deepEqual(resolveGrid(turned, null, landscape), turned)
  assert.deepEqual(resolveGrid(turned.map(transposed), null, portrait), layout)
})

test('transposedRange swaps the axes, and tall becomes long (and back)', () => {
  assert.equal(transposedRange(undefined), undefined)
  assert.deepEqual(transposedRange({ min: { w: 3, h: 2 }, max: { w: 6, h: 9 } }), { min: { w: 2, h: 3 }, max: { w: 9, h: 6 } })
  const range = { min: { w: 1, h: 2 }, max: { w: 6, h: 4 }, tall: { maxW: 2, maxH: 10 } }
  const side = transposedRange(range)!
  assert.deepEqual(side, { min: { w: 2, h: 1 }, max: { w: 4, h: 6 }, long: { maxH: 2, maxW: 10 } })
  assert.deepEqual(transposedRange(side), range)
})

test('tall and long: a narrow tile may be higher, and every size of the turned grid is allowed on the original', () => {
  const range = { min: { w: 1, h: 2 }, max: { w: 6, h: 4 }, tall: { maxW: 2, maxH: 10 } }
  const portrait: GridLimits = { columns: 6, rows: 12, sizeOf: () => range }
  const landscape: GridLimits = { columns: 12, rows: 6, sizeOf: () => transposedRange(range) }
  assert.deepEqual(tileBounds('x', portrait), { minW: 1, minH: 2, maxW: 6, maxH: 10 })
  assert.equal(maxHeightFor('x', portrait, 2), 10)
  assert.equal(maxHeightFor('x', portrait, 3), 4)
  assert.equal(maxWidthFor('x', landscape, 2), 10, 'a long band')
  assert.equal(maxWidthFor('x', landscape, 3), 4)
  assert.equal(clampTile(tile('x', 0, 0, 2, 12), portrait).height, 10)
  assert.deepEqual(clampTile(tile('x', 0, 0, 4, 12), portrait), tile('x', 0, 0, 4, 4))
  assert.deepEqual(clampTile(tile('x', 0, 0, 10, 2), landscape), tile('x', 0, 0, 10, 2), 'the long band')
  assert.deepEqual(clampTile(tile('x', 0, 0, 10, 4), landscape), tile('x', 0, 0, 4, 4), 'a band too high for its length is not allowed: the pair that keeps the most cells')
  assert.deepEqual(fitSize('x', landscape, 5, 5), { width: 4, height: 5 }, 'the way that keeps more cells')
  for (let w = 1; w <= 12; w++) for (let h = 1; h <= 6; h++) {
    const shown = clampTile(tile('x', 0, 0, w, h), landscape)
    const kept = transposed(shown)
    assert.deepEqual(clampTile(kept, portrait), kept, `${w} x ${h}`)
  }
})

// 4 columns in 344 px, 6 rows in 520 px, gap 8: cells of 80 x 80.
const metrics = gridMetrics(344, 520, LIMITS, 8)

test('gridMetrics: cells filling a width and a height, or square cells without a height', () => {
  assert.deepEqual(metrics, { cellW: 80, cellH: 80, gap: 8 })
  assert.deepEqual(gridMetrics(1080, 1920, { columns: 6, rows: 12 }, 0), { cellW: 180, cellH: 160, gap: 0 })
  assert.deepEqual(gridMetrics(344, null, LIMITS, 8), { cellW: 80, cellH: 80, gap: 8 })
  assert.deepEqual(gridMetrics(344, undefined, LIMITS, 8), { cellW: 80, cellH: 80, gap: 8 })
  assert.deepEqual(gridMetrics(2, 2, LIMITS, 8), { cellW: 0, cellH: 0, gap: 8 }, 'never negative')
})

test('tileBox counts the gaps, with both pitches', () => {
  assert.deepEqual(tileBox(tile('a', 1, 2, 2, 2), metrics), { x: 88, y: 176, width: 168, height: 168 })
  const wide = gridMetrics(1080, 1920, { columns: 6, rows: 12 }, 12)
  assert.deepEqual(tileBox(tile('a', 1, 1, 2, 3), wide), { x: wide.cellW + 12, y: wide.cellH + 12, width: 2 * wide.cellW + 12, height: 3 * wide.cellH + 24 })
})

test('cellAt and tileAtCell', () => {
  assert.deepEqual(cellAt(0, 0, metrics, LIMITS), { col: 0, row: 0 })
  assert.deepEqual(cellAt(90, 180, metrics, LIMITS), { col: 1, row: 2 })
  assert.deepEqual(cellAt(85, 0, metrics, LIMITS), { col: 0, row: 0 }, 'a gap belongs to the cell before it')
  assert.equal(cellAt(-1, 0, metrics, LIMITS), null)
  assert.equal(cellAt(400, 0, metrics, LIMITS), null)
  assert.equal(cellAt(0, 600, metrics, LIMITS), null)
  assert.equal(tileAtCell([tile('a', 1, 1, 2, 2)], 2, 2)?.id, 'a')
  assert.equal(tileAtCell([tile('a', 1, 1, 2, 2)], 3, 1), undefined)
})

test('snapOrigin picks the nearest cell, kept whole in the grid', () => {
  const wide = tile('a', 0, 0, 2, 1)
  assert.deepEqual(snapOrigin(40, 10, wide, metrics, LIMITS), { col: 0, row: 0 })
  assert.deepEqual(snapOrigin(50, 50, wide, metrics, LIMITS), { col: 1, row: 1 })
  assert.deepEqual(snapOrigin(400, 0, wide, metrics, LIMITS), { col: 2, row: 0 })
  assert.deepEqual(snapOrigin(-50, -50, wide, metrics, LIMITS), { col: 0, row: 0 })
  const tall = gridMetrics(344, 1000, LIMITS, 8)
  assert.deepEqual(snapOrigin(0, 260, tile('a', 0, 0), tall, LIMITS), { col: 0, row: 2 }, 'rows use their own pitch')
  assert.deepEqual(snapOrigin(9, 9, wide, { cellW: 0, cellH: 0, gap: 0 }, LIMITS), { col: 0, row: 0 }, 'unmeasured: stays')
})

test("snapSize picks the nearest size, within the tile's range and the grid", () => {
  const one = tile('a', 0, 0)
  assert.deepEqual(snapSize(80, 80, one, metrics, LIMITS), { width: 1, height: 1 })
  assert.deepEqual(snapSize(130, 80, one, metrics, LIMITS), { width: 2, height: 1 })
  assert.deepEqual(snapSize(120, 80, one, metrics, LIMITS), { width: 1, height: 1 })
  assert.deepEqual(snapSize(170, 260, one, metrics, LIMITS), { width: 2, height: 3 })
  assert.deepEqual(snapSize(88 + 170, 88 + 80, tile('a', 1, 1), metrics, LIMITS), { width: 2, height: 1 })
  assert.deepEqual(snapSize(900, 80, tile('a', 3, 0), metrics, LIMITS), { width: 1, height: 1 })
  assert.deepEqual(snapSize(900, 80, tile('a', 1, 0), metrics, LIMITS), { width: 3, height: 1 })
  assert.deepEqual(snapSize(-50, -50, one, metrics, LIMITS), { width: 1, height: 1 })
  assert.deepEqual(snapSize(80, 2000, one, metrics, LIMITS), { width: 1, height: 4 }, 'the max height of the range')
  assert.deepEqual(snapSize(80, 2000, tile('a', 0, 4), metrics, LIMITS), { width: 1, height: 2 }, 'the last row of the grid')
  const ranged: GridLimits = { columns: 4, rows: 6, sizeOf: () => ({ min: { w: 2, h: 2 }, max: { w: 3, h: 4 } }) }
  assert.deepEqual(snapSize(80, 80, one, metrics, ranged), { width: 2, height: 2 }, 'the min of the range')
  const tallRange: GridLimits = { columns: 6, rows: 12, sizeOf: () => ({ min: { w: 1, h: 2 }, max: { w: 6, h: 4 }, tall: { maxW: 2, maxH: 10 } }) }
  const m = gridMetrics(600, 1200, tallRange, 0)
  assert.deepEqual(snapSize(200, 1200, tile('x', 0, 0, 1, 2), m, tallRange), { width: 2, height: 10 })
  assert.deepEqual(snapSize(400, 1200, tile('x', 0, 0, 1, 2), m, tallRange), { width: 4, height: 4 })
})

test('sizeLabel', () => {
  assert.equal(sizeLabel(2, 1), '2 × 1')
})

test('usedRows and rowsToShow for a grid whose rows grow', () => {
  assert.equal(usedRows([]), 0)
  assert.equal(usedRows([tile('a', 0, 0, 1, 2), tile('b', 1, 3, 1, 2)]), 5)
  assert.equal(rowsToShow([], { rows: 12 }), 2, 'spare 2 by default')
  assert.equal(rowsToShow([], { rows: 12 }, { min: 4 }), 4)
  assert.equal(rowsToShow([tile('a', 0, 0, 1, 3)], { rows: 12 }, { spare: 1 }), 4)
  assert.equal(rowsToShow([tile('a', 0, 9, 1, 3)], { rows: 12 }), 12, 'never more than the grid')
  assert.equal(rowsToShow([], { rows: 3 }, { min: 8 }), 3)
})

test('positionRefusals names the edge a requested position runs into', () => {
  const t = tile('a', 1, 1, 2, 2)
  assert.deepEqual(positionRefusals(t, { col: 1, row: 1 }, LIMITS), [])
  assert.deepEqual(positionRefusals(t, { col: -1, row: 0 }, LIMITS), [{ edge: 'left', asked: -1, granted: 0 }])
  assert.deepEqual(positionRefusals(t, { col: 3, row: 5 }, LIMITS), [{ edge: 'right', asked: 3, granted: 2 }, { edge: 'bottom', asked: 5, granted: 4 }])
  assert.deepEqual(positionRefusals(t, { col: 0, row: -2 }, LIMITS), [{ edge: 'top', asked: -2, granted: 0 }])
})

test('sizeRefusals says why a size was cut: min, max, or the room left', () => {
  const ranged: GridLimits = { columns: 4, rows: 6, sizeOf: () => ({ min: { w: 2, h: 1 }, max: { w: 3, h: 3 } }) }
  assert.deepEqual(sizeRefusals('a', ranged, { col: 0, row: 0 }, { width: 2, height: 2 }).refusals, [])
  const small = sizeRefusals('a', ranged, { col: 0, row: 0 }, { width: 1, height: 1 })
  assert.deepEqual(small.refusals, [{ axis: 'width', reason: 'min', asked: 1, granted: 2 }])
  const big = sizeRefusals('a', ranged, { col: 0, row: 0 }, { width: 4, height: 5 })
  assert.deepEqual([big.width, big.height], [3, 3])
  assert.deepEqual(big.refusals.map((r) => [r.axis, r.reason]), [['width', 'max'], ['height', 'max']])
  const room = sizeRefusals('a', ranged, { col: 3, row: 5 }, { width: 3, height: 3 })
  assert.deepEqual(room.refusals.map((r) => [r.axis, r.reason]), [['width', 'edge'], ['height', 'edge']])
})

test('edgeScrollSpeed: still in the middle, faster towards an edge', () => {
  assert.equal(edgeScrollSpeed(300, 0, 600), 0)
  assert.equal(edgeScrollSpeed(36, 0, 600), -9)
  assert.equal(edgeScrollSpeed(0, 0, 600), -18)
  assert.equal(edgeScrollSpeed(564, 0, 600), 9)
  assert.equal(edgeScrollSpeed(900, 0, 600), 18)
  assert.equal(edgeScrollSpeed(10, 0, 600, 0), 0)
})

test('sanitizeGrid: any input gives a valid layout, never throws', () => {
  const limits: GridLimits = { columns: 4, rows: 6, sizeOf: () => ({ min: { w: 1, h: 1 }, max: { w: 2, h: 2 } }) }
  assert.deepEqual(sanitizeGrid(null, limits), [])
  assert.deepEqual(sanitizeGrid('x', limits), [])
  assert.deepEqual(sanitizeGrid({ 0: tile('a', 0, 0) }, limits), [])
  assert.deepEqual(sanitizeGrid([], limits), [])
  const out = sanitizeGrid([
    null, 7, 'a', [],
    { id: '', col: 0, row: 0, width: 1, height: 1 },
    { id: 'nan', col: NaN, row: 0, width: 1, height: 1 },
    { id: 'str', col: '0', row: 0, width: 1, height: 1 },
    { id: 42, col: 0, row: 0, width: 1, height: 1 },
    { id: 'a', col: 0.4, row: 0, width: 5, height: 1.6 },
    { id: 'a', col: 3, row: 3, width: 1, height: 1 },           // repeated id: the first wins
    { id: 'b', col: -4, row: 0, width: 1, height: 1 },          // goes inside, then pushed down
    { id: 'c', col: 99, row: 99, width: 0, height: 0, extra: 1 },
    { id: 'z'.repeat(200), col: 0, row: 0, width: 1, height: 1 },
  ], limits)
  assert.deepEqual(out.map((t) => t.id), ['a', 'b', 'c'])
  assert.deepEqual(out[0], tile('a', 0, 0, 2, 2), 'rounded, brought to the allowed size')
  for (const t of out) assert.ok(t.col >= 0 && t.row >= 0 && t.col + t.width <= 4 && t.row + t.height <= 6)
  for (let i = 0; i < out.length; i++) for (let j = i + 1; j < out.length; j++) assert.equal(tilesOverlap(out[i], out[j]), false)
  assert.deepEqual(cell(out, 'b'), [0, 2, 1, 1], 'pushed under a')
})

test('sanitizeGrid drops a tile that no longer fits, keeps the input order, filters with accept, survives a throwing callback', () => {
  const limits: GridLimits = { columns: 1, rows: 2 }
  const crowded = sanitizeGrid([tile('a', 0, 0), tile('b', 0, 0), tile('c', 0, 0)], limits)
  assert.deepEqual(crowded.map((t) => t.id), ['a', 'b'])
  assert.deepEqual(sanitizeGrid([tile('b', 0, 1), tile('a', 0, 0)], limits).map((t) => t.id), ['b', 'a'])
  assert.deepEqual(sanitizeGrid([tile('a', 0, 0), tile('b', 0, 1)], limits, { accept: (id) => id === 'b' }).map((t) => t.id), ['b'])
  assert.deepEqual(sanitizeGrid([tile('a', 0, 0)], limits, { accept: () => { throw new Error('boom') } }), [])
  assert.deepEqual(sanitizeGrid([tile('a', 0, 0)], { columns: 0, rows: 3 }), [])
  assert.deepEqual(sanitizeGrid([tile('a', 0, 0)], { columns: 2, rows: 2, sizeOf: () => { throw new Error('boom') } }), [])
  // idempotent
  const once = sanitizeGrid([tile('a', 0, 0, 3, 1), tile('b', 0, 0)], { columns: 3, rows: 4 })
  assert.deepEqual(sanitizeGrid(once, { columns: 3, rows: 4 }), once)
})
