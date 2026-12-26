import type { GridLimits, GridTile } from 'gesture-os/grid'
declare const board: HTMLElement
declare const limits: GridLimits                  // { columns: 6, rows: 8 }
declare const tiles: GridTile[]
// ---8<---
import { createGrid, createGridStage } from 'gesture-os/grid'

const grid = createGrid({ limits, tiles })

createGridStage(board, grid, {
  tile: (el, tile) => {
    el.className = 'card'
    const title = el.appendChild(document.createElement('h3'))
    title.textContent = tile.id
    const time = el.appendChild(document.createElement('time'))
    const tick = () => { time.textContent = new Date().toLocaleTimeString() }
    tick()
    const timer = setInterval(tick, 1000)
    return () => clearInterval(timer)          // called when the tile leaves the grid
  },
})
