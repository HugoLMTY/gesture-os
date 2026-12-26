import type { GridLimits, GridTile } from 'gesture-os/grid'
import { defineDemo } from '../define'

export default defineDemo({
  height: 592,
  html: (s) => `<p class="hint">${s.t('The calls have run: music moved two rows down, the clock is now 3 × 2, a photo tile was added and removed. You can still drag.', 'Les appels ont tourné : « music » est descendue de deux rangées, l’horloge fait 3 × 2, une tuile photo a été ajoutée puis retirée. Vous pouvez toujours déplacer.')}</p><div id="board"></div>`,
  css: `
    #board { position: relative; height: 480px }
    .hint { margin: 0 0 8px; color: var(--muted-foreground); font-size: 13px; }
    [data-gos-grid-tile] { display: grid; place-items: center; align-content: center; gap: 4px; background: #8882; border-radius: 12px; cursor: grab; transition: transform .2s, width .2s, height .2s; }
  [data-gos-dragging] { transition: none; z-index: 1; box-shadow: 0 12px 32px #0006; cursor: grabbing; }
  `,
  ambient: (s) => {
    const limits: GridLimits = { columns: 6, rows: 8 }
    const tiles: GridTile[] = [
      { id: 'clock', col: 0, row: 0, width: 2, height: 2 },
      { id: 'music', col: 2, row: 0, width: 4, height: 2 },
    ]
    const board = s.root.querySelector<HTMLElement>('#board')!
    const tile = (el: HTMLElement, t: GridTile) => { el.textContent = t.id }
    return { board, limits, tiles, tile }
  },
})
