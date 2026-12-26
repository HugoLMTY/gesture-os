import type { GridLimits, GridTile } from 'gesture-os/grid'
import { defineDemo } from '../define'

export default defineDemo({
  height: 368,
  html: (s) => `<p class="hint">${s.t('Tap a tile to select it, tap it twice for its settings, tap an empty cell to add.', 'Touchez une tuile pour la sélectionner, deux fois pour ses réglages, et une case vide pour ajouter.')}</p><div id="board"></div>`,
  css: `
    #board { position: relative; height: 288px }
    .hint { margin: 0 0 8px; color: var(--muted-foreground); font-size: 13px; }
    [data-gos-grid-tile] { display: grid; place-items: center; align-content: center; gap: 4px; background: #8882; border-radius: 12px; cursor: grab; transition: transform .2s, width .2s, height .2s; }
  [data-gos-dragging] { transition: none; z-index: 1; box-shadow: 0 12px 32px #0006; cursor: grabbing; }
    [data-gos-grid-tile].selected { outline: 3px solid var(--primary); }
  `,
  ambient: (s) => {
    const limits: GridLimits = { columns: 6, rows: 4 }
    const tiles: GridTile[] = [
      { id: 'clock', col: 0, row: 0, width: 2, height: 2 },
      { id: 'music', col: 2, row: 0, width: 4, height: 2 },
    ]
    const board = s.root.querySelector<HTMLElement>('#board')!
    const tile = (el: HTMLElement, t: GridTile) => { el.textContent = t.id }
    const openSettings = (id: string) => s.say(`openSettings('${id}')`)
    const openAddMenu = (col: number, row: number) => s.say(`openAddMenu(${col}, ${row})`)
    return { board, limits, tiles, tile, openSettings, openAddMenu }
  },
})
