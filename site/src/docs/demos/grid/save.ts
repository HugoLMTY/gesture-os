import type { GridLimits, GridTile } from 'gesture-os/grid'
import { defineDemo } from '../define'

export default defineDemo({
  height: 416,
  html: (s) => `<button type="button" id="reload">${s.t('Reload the page', 'Recharger la page')}</button><p class="hint">${s.t('Move a tile, then reload: it stays where you put it.', 'Déplacez une tuile, puis rechargez : elle reste à sa place.')}</p><div id="board"></div>`,
  css: `
    #board { position: relative; height: 288px }
    .hint { margin: 0 0 8px; color: var(--muted-foreground); font-size: 13px; }
    #reload { min-height: 44px; margin-bottom: 8px; padding: 0 18px; border: 1px solid var(--border); border-radius: 999px; background: var(--card); color: var(--foreground); cursor: pointer; }
    [data-gos-grid-tile] { display: grid; place-items: center; align-content: center; gap: 4px; background: #8882; border-radius: 12px; cursor: grab; transition: transform .2s, width .2s, height .2s; }
  [data-gos-dragging] { transition: none; z-index: 1; box-shadow: 0 12px 32px #0006; cursor: grabbing; }
  `,
  ambient: (s) => {
    const limits: GridLimits = { columns: 6, rows: 4 }
    const tiles: GridTile[] = [
      { id: 'clock', col: 0, row: 0, width: 2, height: 2 },
      { id: 'music', col: 2, row: 0, width: 4, height: 2 },
    ]
    const board = s.root.querySelector<HTMLElement>('#board')!
    const tile = (el: HTMLElement, t: GridTile) => { el.textContent = t.id }
    s.root.querySelector<HTMLButtonElement>('#reload')!.onclick = () => location.reload()
    return { board, limits, tiles, tile }
  },
})
