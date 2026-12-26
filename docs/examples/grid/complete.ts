declare const board: HTMLElement                  // position: relative, with a size
declare const tray: HTMLElement                   // empty, more than 24 px away from the board
declare const status: HTMLElement                 // empty, role="status"
// ---8<---
import {
  createGrid, createGridStage, firstFreeSpot, removeTile, sanitizeGrid,
  type GridLimits, type GridRefusalReason, type GridTile, type SizeRange,
} from 'gesture-os/grid'

const WIDGETS: Record<string, { name: string; width: number; height: number; range: SizeRange }> = {
  clock:   { name: 'Clock',   width: 2, height: 2, range: { min: { w: 1, h: 1 }, max: { w: 4, h: 2 } } },
  music:   { name: 'Music',   width: 4, height: 2, range: { min: { w: 2, h: 2 }, max: { w: 6, h: 4 } } },
  weather: { name: 'Weather', width: 2, height: 3, range: { min: { w: 2, h: 2 }, max: { w: 4, h: 4 } } },
}
const limits: GridLimits = { columns: 6, rows: 8, sizeOf: (id) => WIDGETS[id]?.range }
const START: GridTile[] = [{ id: 'clock', col: 0, row: 0, width: 2, height: 2 }]
const REFUSALS: Record<GridRefusalReason, string> = {
  edge: 'Edge of the board', min: 'Smallest size', max: 'Largest size', push: 'No room for the others',
}

const load = (): GridTile[] => {
  try {
    const saved = localStorage.getItem('dashboard')
    return saved ? sanitizeGrid(JSON.parse(saved), limits, { accept: (id) => id in WIDGETS }) : START
  } catch {
    return START                                   // unreadable, or storage is blocked
  }
}
const save = () => {
  try { localStorage.setItem('dashboard', JSON.stringify(grid.tiles)) }
  catch { status.textContent = 'This layout could not be saved' }
}

const grid = createGrid({ limits, tiles: load() })
const stage = createGridStage(board, grid, {
  resize: true,
  tile: (el, { id }) => {
    el.innerHTML = '<h3></h3><button type="button">Remove</button>'
    el.querySelector('h3')!.textContent = WIDGETS[id]!.name
    el.querySelector('button')!.addEventListener('click', () => {
      grid.setTiles(removeTile(grid.tiles, id))    // your own change: no commit, save it here
      save()
    })
  },
})

const buttons = Object.entries(WIDGETS).map(([id, widget]) => {
  const button = tray.appendChild(document.createElement('button'))
  button.type = 'button'
  button.textContent = widget.name
  button.style.touchAction = 'none'                // or the browser scrolls instead of dragging
  button.addEventListener('pointerdown', (e) => grid.beginPlace(id, widget, e))
  button.addEventListener('click', () => {
    if (grid.recentlyDragged()) return
    const spot = firstFreeSpot(grid.tiles, widget, limits)
    if (spot) grid.placeAt({ id, ...spot, width: widget.width, height: widget.height })
    else status.textContent = `No room left for ${widget.name}`
  })
  return { id, button }
})
const syncTray = () => {
  for (const { id, button } of buttons) button.disabled = grid.tiles.some((t) => t.id === id)
}
syncTray()

grid.on('tiles', syncTray)
grid.on('commit', () => { status.textContent = ''; save() })   // the stage has already applied it
grid.on('refused', ({ reason, fresh }) => { if (fresh) status.textContent = REFUSALS[reason] })

/** When the page or the component that holds the board goes away. */
export function stop() {
  stage()
  grid.destroy()
}
