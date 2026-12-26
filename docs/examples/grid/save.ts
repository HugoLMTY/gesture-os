import type { GridLimits, GridTile } from 'gesture-os/grid'
declare const board: HTMLElement
declare const limits: GridLimits                  // { columns: 6, rows: 8 }
declare const tiles: GridTile[]
declare function tile(el: HTMLElement, tile: GridTile): void   // fills an element
// ---8<---
import { createGrid, createGridStage, sanitizeGrid } from 'gesture-os/grid'

const saved = localStorage.getItem('board')
const grid = createGrid({ limits, tiles: saved ? sanitizeGrid(JSON.parse(saved), limits) : tiles })
createGridStage(board, grid, { tile })

// after a move or a resize: the stage has applied it, you keep it
grid.on('commit', ({ tiles: next }) => localStorage.setItem('board', JSON.stringify(next)))
