import type { GridLimits, GridTile } from 'gesture-os/grid'
declare const board: HTMLElement
declare const limits: GridLimits                  // { columns: 6, rows: 8 }
declare const tiles: GridTile[]
// ---8<---
import { createGrid, createGridStage } from 'gesture-os/grid'

const grid = createGrid({ limits, tiles })

createGridStage(board, grid, {
  resize: true,                                // adds a [data-gos-grid-resize] child to each tile
  tile: (el, tile) => {
    el.textContent = tile.id
    const slider = el.appendChild(document.createElement('input'))
    slider.type = 'range'                      // a press on a field or a button never moves the tile
  },
})
