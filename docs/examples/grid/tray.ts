import type { GridLimits, GridTile } from 'gesture-os/grid'
declare const board: HTMLElement
declare const limits: GridLimits                  // { columns: 6, rows: 8 }
declare const tiles: GridTile[]
/** `<div id="tray"><button data-widget="photo">Photo</button> …</div>` */
declare const tray: HTMLElement
// ---8<---
import { createGrid, createGridStage, firstFreeSpot } from 'gesture-os/grid'

const grid = createGrid({ limits, tiles })
createGridStage(board, grid, { tile: (el, tile) => { el.textContent = tile.id } })

const size = { width: 2, height: 2 }
const buttons = Array.from(tray.querySelectorAll<HTMLButtonElement>('[data-widget]'))
for (const button of buttons) {
  const id = button.dataset.widget!
  // dragged: a ghost follows the pointer and drops the tile where it is released
  button.addEventListener('pointerdown', (e) => grid.beginPlace(id, size, e))
  // tapped, or Enter: the first free spot
  button.addEventListener('click', () => {
    if (grid.recentlyDragged()) return
    const spot = firstFreeSpot(grid.tiles, size, grid.limits)      // null when the board is full
    if (spot) grid.placeAt({ id, ...spot, ...size })
  })
}

// a widget that is on the board cannot be added twice
const sync = () => {
  for (const b of buttons) b.disabled = grid.tiles.some((t) => t.id === b.dataset.widget)
}
grid.on('tiles', sync)
sync()
