import type { GridLimits, GridTile } from 'gesture-os/grid'
declare const board: HTMLElement
declare const limits: GridLimits                  // { columns: 6, rows: 8 }
declare const tiles: GridTile[]
declare function tile(el: HTMLElement, tile: GridTile): void   // fills an element
import type { GridCommit } from 'gesture-os/grid'
/** Your server: the plan it accepts, or null. */
declare function ask(commit: GridCommit): Promise<GridTile[] | null>
// ---8<---
import { createGrid, createGridStage } from 'gesture-os/grid'

const grid = createGrid({ limits, tiles })
createGridStage(board, grid, { tile, apply: false })     // the stage no longer applies commits

grid.on('commit', async (commit) => {
  board.setAttribute('aria-busy', 'true')                // the tile waits at its old place
  try {
    const accepted = await ask(commit)                   // commit.tiles is the whole new plan
    if (accepted) grid.setTiles(accepted)
  } catch {
    // unreachable: the board stays as it was
  } finally {
    board.removeAttribute('aria-busy')
  }
})
