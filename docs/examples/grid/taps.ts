import type { GridLimits, GridTile } from 'gesture-os/grid'
declare const board: HTMLElement
declare const limits: GridLimits                  // { columns: 6, rows: 8 }
declare const tiles: GridTile[]
declare function tile(el: HTMLElement, tile: GridTile): void   // fills an element
declare function openSettings(id: string): void
declare function openAddMenu(col: number, row: number): void
// ---8<---
import { createGrid, createGridStage } from 'gesture-os/grid'

const grid = createGrid({ limits, tiles })
const stage = createGridStage(board, grid, { tile })

grid.on('select', ({ id, double }) => {
  if (double) return openSettings(id)            // the first tap of the two has already selected it
  for (const t of grid.tiles) stage.el(t.id)?.classList.toggle('selected', t.id === id)
})
grid.on('cell', ({ col, row }) => openAddMenu(col, row))   // a tap where there is no tile
