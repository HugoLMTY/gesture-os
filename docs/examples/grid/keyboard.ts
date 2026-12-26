import type { GridLimits, GridTile } from 'gesture-os/grid'
declare const board: HTMLElement
declare const limits: GridLimits                  // { columns: 6, rows: 8 }
declare const tiles: GridTile[]
declare function tile(el: HTMLElement, tile: GridTile): void   // fills an element
declare function openSettings(id: string): void
// ---8<---
import { createGrid, createGridStage } from 'gesture-os/grid'

const grid = createGrid({ limits, tiles, keys: true })
createGridStage(board, grid, {
  resize: true,                                // with `keys`, the handle is a tab stop
  tile: (el, t) => { el.setAttribute('aria-label', t.id); tile(el, t) },
})

grid.on('select', ({ id }) => openSettings(id))  // Enter on a focused tile, or a tap
