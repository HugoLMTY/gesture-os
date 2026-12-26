// ---8<---
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { firstFreeSpot, resolveGrid, sanitizeGrid, type GridLimits, type GridTile } from 'gesture-os/grid'

test('a moved tile pushes the others down', () => {
  const limits: GridLimits = { columns: 4, rows: 12 }
  const tiles: GridTile[] = [
    { id: 'a', col: 0, row: 0, width: 2, height: 1 },
    { id: 'b', col: 0, row: 1, width: 2, height: 1 },
  ]
  const moved = resolveGrid([{ ...tiles[0]!, row: 1 }, tiles[1]!], 'a', limits)   // drop "a" on "b"

  assert.deepEqual(moved?.find((t) => t.id === 'b'), { id: 'b', col: 0, row: 2, width: 2, height: 1 })
  assert.deepEqual(firstFreeSpot(tiles, { width: 2, height: 1 }, limits), { col: 2, row: 0 })
  assert.equal(sanitizeGrid('garbage', limits).length, 0)
})
