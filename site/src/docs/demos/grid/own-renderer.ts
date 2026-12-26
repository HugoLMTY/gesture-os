import type { GridLimits, GridTile } from 'gesture-os/grid'
import { defineDemo } from '../define'

export default defineDemo({
  height: 512,
  html: '<div id="board"></div>',
  css: `
    #board { position: relative; height: 480px }
    .node { position: absolute; top: 0; left: 0; display: grid; place-items: center; background: #8882; border-radius: 12px; cursor: grab; }
    .node[data-gos-dragging] { z-index: 1; box-shadow: 0 12px 32px #0006; }
    .grip, .corner { position: absolute; width: 44px; height: 44px; display: grid; place-items: center; color: var(--muted-foreground); }
    .grip { top: 0; left: 0; cursor: grab; }
    .corner { right: 0; bottom: 0; cursor: nwse-resize; }
  `,
  ambient: (s) => {
    const limits: GridLimits = { columns: 6, rows: 8 }
    const tiles: GridTile[] = [
      { id: 'clock', col: 0, row: 0, width: 2, height: 2 },
      { id: 'music', col: 2, row: 0, width: 4, height: 2 },
    ]
    const board = s.root.querySelector<HTMLElement>('#board')!
    const nodes = new Map<string, HTMLElement>()
    // Your own elements: one per tile, made once.
    const nodeOf = (id: string) => {
      let node = nodes.get(id)
      if (!node) {
        node = board.appendChild(document.createElement('div'))
        node.className = 'node'
        node.innerHTML = '<span class="grip" aria-hidden="true">⠿</span><span></span><span class="corner" aria-hidden="true">◢</span>'
        node.children[1]!.textContent = id
        nodes.set(id, node)
      }
      return node
    }
    return { board, limits, tiles, nodeOf }
  },
})
