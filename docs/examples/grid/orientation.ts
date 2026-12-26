import type { GridLimits, GridTile } from 'gesture-os/grid'
declare const board: HTMLElement
declare const limits: GridLimits                  // { columns: 6, rows: 8 }
declare const tiles: GridTile[]
declare function tile(el: HTMLElement, tile: GridTile): void   // fills an element
/** Keeps a layout, in portrait cells. */
declare function save(tiles: GridTile[]): void
declare const sizes: Record<string, SizeRange>    // written for the portrait grid
import type { SizeRange } from 'gesture-os/grid'
// ---8<---
import { createGrid, createGridStage, transposed, transposedRange } from 'gesture-os/grid'

const portrait = { columns: 6, rows: 12, sizeOf: (id: string) => sizes[id] }
const sideways = { columns: 12, rows: 6, sizeOf: (id: string) => transposedRange(sizes[id]) }
const landscape = matchMedia('(orientation: landscape)')
let layout = tiles                               // always in portrait cells

const grid = createGrid({ limits: portrait, tiles: layout })
createGridStage(board, grid, { tile })

const show = () => {
  grid.cancel()                                  // no gesture survives the turn
  grid.setLimits(landscape.matches ? sideways : portrait)
  grid.setTiles(landscape.matches ? layout.map(transposed) : layout)
}
landscape.addEventListener('change', show)
show()

grid.on('commit', ({ tiles: next }) => {
  layout = landscape.matches ? next.map(transposed) : next
  save(layout)
})
