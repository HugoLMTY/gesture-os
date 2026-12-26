import type { GridLimits, GridTile } from 'gesture-os/grid'
import { defineDemo } from '../define'

export default defineDemo({
  height: 456,
  html: (s) => `<p class="hint">${s.t('Resize by the corner: each tile has its own limits, and may go further when it is narrow (music) or low (ticker).', 'Redimensionnez par le coin : chaque tuile a ses limites, et va plus loin quand elle est étroite (music) ou basse (ticker).')}</p><div id="board"></div>`,
  css: `
    #board { position: relative; height: 360px }
    .hint { margin: 0 0 8px; color: var(--muted-foreground); font-size: 13px; }
    [data-gos-grid-tile] { display: grid; place-items: center; align-content: center; gap: 4px; background: #8882; border-radius: 12px; cursor: grab; transition: transform .2s, width .2s, height .2s; }
  [data-gos-dragging] { transition: none; z-index: 1; box-shadow: 0 12px 32px #0006; cursor: grabbing; }
  [data-gos-grid-resize] { position: absolute; right: 0; bottom: 0; width: 44px; height: 44px; cursor: nwse-resize; }
  [data-gos-grid-resize]::after { content: ''; position: absolute; right: 8px; bottom: 8px; width: 12px; height: 12px; border-right: 3px solid var(--muted-foreground); border-bottom: 3px solid var(--muted-foreground); }
  `,
  ambient: (s) => {
    const limits: GridLimits = { columns: 6, rows: 6 }
    const tiles: GridTile[] = [
      { id: 'clock', col: 0, row: 0, width: 2, height: 2 },
      { id: 'music', col: 2, row: 0, width: 4, height: 2 },
      { id: 'ticker', col: 0, row: 2, width: 3, height: 1 },
    ]
    const board = s.root.querySelector<HTMLElement>('#board')!
    const tile = (el: HTMLElement, t: GridTile) => { el.textContent = t.id }
    return { board, limits, tiles, tile }
  },
})
