import type { GridLimits, GridTile } from 'gesture-os/grid'
declare const board: HTMLElement
declare const limits: GridLimits                  // { columns: 6, rows: 8 }
declare const tiles: GridTile[]
declare function tile(el: HTMLElement, tile: GridTile): void   // fills an element
// ---8<---
import { createGrid, createGridStage, removeTile } from 'gesture-os/grid'

const grid = createGrid({ limits, tiles })
createGridStage(board, grid, { tile })

// the same rules as with the pointer, and the same events, with source 'api'
grid.moveTo('music', 0, 2)                       // false when refused or when nothing would change
grid.resizeTo('clock', 3, 2)
grid.placeAt({ id: 'photo', col: 0, row: 0, width: 2, height: 2 })   // what it covers is pushed down

// there is no request to remove: the tiles are yours, give the grid the new list
grid.setTiles(removeTile(grid.tiles, 'photo'))
