import type { GridCommit, GridLimits, GridTile } from 'gesture-os/grid'
import { defineDemo } from '../define'

export default defineDemo({
  height: 456,
  html: (s) => `<p class="hint">${s.t('A pretend server answers after a moment. It refuses a plan with a tile in the two bottom rows.', 'Un faux serveur répond après un instant. Il refuse un plan qui met une tuile dans les deux rangées du bas.')}</p><div id="board"></div>`,
  css: `
    #board { position: relative; height: 360px }
    .hint { margin: 0 0 8px; color: var(--muted-foreground); font-size: 13px; }
    [data-gos-grid-tile] { display: grid; place-items: center; align-content: center; gap: 4px; background: #8882; border-radius: 12px; cursor: grab; transition: transform .2s, width .2s, height .2s; }
  [data-gos-dragging] { transition: none; z-index: 1; box-shadow: 0 12px 32px #0006; cursor: grabbing; }
    #board[aria-busy] { opacity: .5; cursor: progress; }
  `,
  ambient: (s) => {
    const limits: GridLimits = { columns: 6, rows: 6 }
    const tiles: GridTile[] = [
      { id: 'clock', col: 0, row: 0, width: 2, height: 2 },
      { id: 'music', col: 2, row: 0, width: 4, height: 2 },
    ]
    const board = s.root.querySelector<HTMLElement>('#board')!
    const tile = (el: HTMLElement, t: GridTile) => { el.textContent = t.id }
    const ask = async (commit: GridCommit) => {
      await new Promise((done) => setTimeout(done, 700))
      const ok = commit.tiles.every((t) => t.row + t.height <= 4)
      s.say(ok ? s.t('Server: accepted', 'Serveur : accepté') : s.t('Server: refused', 'Serveur : refusé'))
      return ok ? commit.tiles : null
    }
    return { board, limits, tiles, tile, ask }
  },
})
