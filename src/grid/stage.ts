// The default renderer of a grid: one `div` per tile of the plan, mounted and placed. It writes the geometry of the tiles
// and `data-gos-*` attributes and nothing else: the look is the page's CSS. Nothing happens at import time, and nothing
// throws.
import type { Grid, GridMount } from './dom.ts'
import type { GridTile, TileBox } from './geometry.ts'

export interface GridStageOptions {
  /** Called once when a tile's element is made: fill it. What it returns is called when the tile leaves. */
  tile?: (el: HTMLElement, tile: GridTile) => void | (() => void)
  /** Adds a resize handle to each tile (`[data-gos-grid-resize]`, a child of the tile's element). Default false. */
  resize?: boolean
  /** Default true: an accepted commit becomes the plan (`grid.setTiles(commit.tiles)`). Pass false to keep the grid
   *  controlled (ask a server first), then call `grid.setTiles` yourself. */
  apply?: boolean
  /** The window whose document is used. Default: the host's own. */
  window?: Window
}

export interface GridStage {
  /** Undo: unmounts and removes every tile element, removes the listeners. */
  (): void
  /** The element of a tile of the plan. */
  el(id: string): HTMLElement | undefined
}

interface Node_ { el: HTMLElement; mount: GridMount | null; cleanup: (() => void) | null }

const place = (el: HTMLElement, box: TileBox) => {
  const s = el.style
  s.position = 'absolute'
  s.left = '0'
  s.top = '0'
  s.width = `${box.width}px`
  s.height = `${box.height}px`
  s.transform = `translate(${box.x}px, ${box.y}px)`
}

/**
 * Draws `grid` in `host`: one `div` child per tile of the plan, marked `data-gos-grid-tile="<id>"`, mounted so that it can
 * be dragged, and placed at its cells (at the pointer while it is dragged). An element is appended once and never
 * reordered or made again while its tile stays, so a canvas or an iframe in it does not reload. A tile dragged in with
 * `grid.beginPlace` is shown as an empty `div[data-gos-grid-ghost="<id>"]` until it is dropped. The host is not styled:
 * give it a size and a position (`position: relative`). The grid stays yours: the undo does not destroy it.
 */
export function createGridStage(host: HTMLElement, grid: Grid, options: GridStageOptions = {}): GridStage {
  const win = options.window ?? (host?.ownerDocument?.defaultView as Window | null | undefined) ?? (globalThis as { window?: Window }).window
  const doc = host?.ownerDocument ?? win?.document
  const nodes = new Map<string, Node_>()
  let ghost: HTMLElement | null = null
  let dead = false
  const offs: (() => void)[] = []
  const el = (id: string) => nodes.get(id)?.el
  if (!host || !doc || typeof doc.createElement !== 'function') return Object.assign(() => {}, { el })

  const remove = (node: HTMLElement) => { try { (node.parentNode ?? host).removeChild(node) } catch { /* removed by the page */ } }
  const drop = (id: string, n: Node_) => {
    nodes.delete(id)
    try { n.cleanup?.() } catch (err) { console.error(err) }
    try { n.mount?.() } catch { /* already unmounted */ }
    remove(n.el)
  }
  const make = (tile: GridTile): Node_ => {
    const node = doc.createElement('div') as HTMLElement
    const n: Node_ = { el: node, mount: null, cleanup: null }
    nodes.set(tile.id, n)
    node.setAttribute('data-gos-grid-tile', tile.id)
    host.appendChild(node)
    try {
      const undo = options.tile?.(node, tile)
      if (typeof undo === 'function') n.cleanup = undo
    } catch (err) { console.error(err) }
    let handle: HTMLElement | undefined
    // After the content: `tile` may write `innerHTML`.
    if (options.resize) {
      handle = doc.createElement('div') as HTMLElement
      handle.setAttribute('data-gos-grid-resize', '')
      node.appendChild(handle)
    }
    try { n.mount = grid.mount({ id: tile.id, root: node, ...(handle ? { resize: handle } : {}) }) } catch (err) { console.error(err) }
    return n
  }

  const pass = () => {
    const tiles = grid.tiles
    const ids = new Set(tiles.map((t) => t.id))
    for (const [id, n] of [...nodes]) if (!ids.has(id)) drop(id, n)
    for (const t of tiles) if (!nodes.has(t.id)) make(t)
    const track = grid.track
    for (const t of grid.preview ?? tiles) {
      const n = nodes.get(t.id)
      const box = n && (track?.id === t.id ? track.box : grid.box(t))
      if (n && box) place(n.el, box)
    }
    if (track?.kind === 'place') {
      if (!ghost) {
        ghost = doc.createElement('div') as HTMLElement
        ghost.setAttribute('data-gos-grid-ghost', track.id)
        host.appendChild(ghost)
      }
      place(ghost, track.box)
    } else if (ghost) {
      remove(ghost)
      ghost = null
    }
  }

  // Unmounting a tile can cancel a drag, which fires events in the middle of a pass: run it once more after it.
  let busy = false
  let again = false
  const sync = () => {
    if (dead) return
    if (busy) { again = true; return }
    busy = true
    try { do { again = false; pass() } while (again && !dead) } catch (err) { console.error(err) } finally { busy = false }
  }

  try {
    for (const type of ['tiles', 'preview', 'track', 'metrics'] as const) offs.push(grid.on(type, sync))
    if (options.apply !== false) offs.push(grid.on('commit', ({ tiles }) => grid.setTiles(tiles)))
    grid.setHost(host)
  } catch (err) { console.error(err) }
  sync()

  const undo = () => {
    if (dead) return
    dead = true
    for (const off of offs) off()
    for (const [id, n] of [...nodes]) drop(id, n)
    if (ghost) remove(ghost)
    ghost = null
    try { grid.setHost(null) } catch { /* destroyed */ }
  }
  return Object.assign(undo, { el })
}
