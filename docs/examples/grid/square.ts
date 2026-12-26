import type { GridLimits, GridTile } from 'gesture-os/grid'
declare const board: HTMLElement
declare const limits: GridLimits                  // { columns: 6, rows: 8 }
declare const tiles: GridTile[]
declare function tile(el: HTMLElement, tile: GridTile): void   // fills an element
// ---8<---
import { createGrid, createGridStage, rowsToShow, type GridTile as Tile } from 'gesture-os/grid'

// `rows` is now the most the layout may use, not what is on screen
const grid = createGrid({ limits: { ...limits, rows: 40 }, tiles, cells: 'square' })
createGridStage(board, grid, { tile })

// the grid does not size its host: give it the height of the rows in use, plus two empty ones
const fit = (plan: readonly Tile[] = grid.tiles) => {
  const m = grid.metrics
  if (!m) return
  board.style.height = `${rowsToShow(plan, grid.limits) * (m.cellH + m.gap) - m.gap}px`
}
grid.on('metrics', () => fit())
grid.on('tiles', () => fit())
grid.on('preview', (plan) => fit(plan ?? grid.tiles))
fit()
