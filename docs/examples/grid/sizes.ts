import type { GridLimits, GridTile } from 'gesture-os/grid'
declare const board: HTMLElement
declare const limits: GridLimits                  // { columns: 6, rows: 8 }
declare const tiles: GridTile[]
declare function tile(el: HTMLElement, tile: GridTile): void   // fills an element
// ---8<---
import { createGrid, createGridStage, type SizeRange } from 'gesture-os/grid'

const sizes: Record<string, SizeRange> = {
  clock:  { min: { w: 1, h: 1 }, max: { w: 4, h: 2 } },
  // at most 2 columns wide, it may go 6 rows high
  music:  { min: { w: 2, h: 2 }, max: { w: 4, h: 3 }, tall: { maxW: 2, maxH: 6 } },
  // at most 1 row high, it may go 6 columns wide
  ticker: { min: { w: 2, h: 1 }, max: { w: 4, h: 1 }, long: { maxH: 1, maxW: 6 } },
}

const grid = createGrid({ limits: { ...limits, sizeOf: (id) => sizes[id] }, tiles })
createGridStage(board, grid, { tile, resize: true })
