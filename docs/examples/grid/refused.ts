import type { GridLimits, GridTile } from 'gesture-os/grid'
declare const board: HTMLElement
declare const limits: GridLimits                  // { columns: 6, rows: 8 }
declare const tiles: GridTile[]
declare function tile(el: HTMLElement, tile: GridTile): void   // fills an element
declare const status: HTMLElement
// ---8<---
import { createGrid, createGridStage, type GridRefusalReason } from 'gesture-os/grid'

const reasons: Record<GridRefusalReason, string> = {
  edge: 'That is the edge of the board',
  min: 'It cannot be smaller',
  max: 'It cannot be larger',
  push: 'No room to push the other tiles',
}

const grid = createGrid({ limits, tiles })
const stage = createGridStage(board, grid, { tile, resize: true })

grid.on('refused', ({ id, reason, fresh }) => {
  if (!fresh) return                             // once per contact, not at every pointer move
  status.textContent = reasons[reason]
  // `translate`, because the stage places the tile with `transform`
  stage.el(id)?.animate({ translate: ['0', '-6px', '4px', '0'] }, 300)
})
