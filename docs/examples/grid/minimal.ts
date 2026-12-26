import type { GridTile } from 'gesture-os/grid'
declare const board: HTMLElement
declare function load(): GridTile[]
declare function save(tiles: GridTile[]): void
// ---8<---
import { createGrid, createGridStage } from 'gesture-os/grid'

const grid = createGrid({ limits: { columns: 6, rows: 8 }, tiles: load() })

// one element per tile, placed and mounted: you fill it and style it
createGridStage(board, grid, { tile: (el, tile) => { el.textContent = tile.id }, resize: true })

grid.on('commit', ({ tiles }) => save(tiles))          // a tile was moved or resized
