// ---8<---
import { createGrid, createGridStage } from 'gesture-os/grid'

const grid = createGrid({
  limits: { columns: 6, rows: 8 },
  tiles: [
    { id: 'clock', col: 0, row: 0, width: 2, height: 2 },
    { id: 'music', col: 2, row: 0, width: 4, height: 2 },
  ],
})

// one element per tile, mounted and placed; what is in it is yours
createGridStage(document.querySelector<HTMLElement>('#board')!, grid, {
  tile: (el, tile) => { el.textContent = tile.id },
})
