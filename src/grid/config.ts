// Tunables of the grid layer. Same rules as the core resolveConfig: defaults < app json < user settings,
// never throws, invalid values are ignored (the previous layer wins).

export interface GridConfig {
  gap: number               // 8: space between two cells (px)
  dragPx: number | null     // 6: movement before a press becomes a drag (px); null = use the press tolerance (press.tapPx)
  touchHoldMs: number       // 220: a finger on a tile body must stay still this long before the tile follows it (else the page scrolls)
  edgeScrollZone: number    // 72: while dragging, the scroller scrolls when the pointer is this close to its top or bottom edge (px)
  edgeScrollSpeed: number   // 18: scroll speed at the edge (px per frame)
  placeMargin: number       // 24: a tray drag counts as over the grid up to this far outside the host (px)
  clickGuardMs: number      // 350: the click the browser sends after a drag is swallowed for this long
}

export const DEFAULT_GRID: GridConfig = Object.freeze({
  gap: 8,
  dragPx: 6,
  touchHoldMs: 220,
  edgeScrollZone: 72,
  edgeScrollSpeed: 18,
  placeMargin: 24,
  clickGuardMs: 350,
})

const NULLABLE = ['dragPx']
const KEYS = Object.keys(DEFAULT_GRID) as (keyof GridConfig)[]

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}
const validValue = (k: string, v: unknown): v is number | null => {
  if (v === null) return NULLABLE.includes(k)
  return typeof v === 'number' && Number.isFinite(v) && v >= 0
}
const own = (src: Record<string, unknown>, k: string) => (Object.prototype.hasOwnProperty.call(src, k) ? src[k] : undefined)

/** Defaults < app json < user settings, reading `layer.grid`. Never throws; always a complete, fresh object. */
export function resolveGridConfig(...layers: unknown[]): GridConfig {
  const out: GridConfig = { ...DEFAULT_GRID }
  for (const layer of layers) {
    if (!isRecord(layer)) continue
    const grid = own(layer, 'grid')
    if (!isRecord(grid)) continue
    for (const k of KEYS) {
      const v = own(grid, k)
      if (validValue(k, v)) (out as unknown as Record<string, number | null>)[k] = v
    }
  }
  return out
}

/** Human-readable warnings about `layer.grid` (unknown keys, bad values); [] when clean. */
export function checkGridConfig(layer: unknown): string[] {
  const out: string[] = []
  if (layer === null || layer === undefined) return out
  if (!isRecord(layer)) return ['config must be an object']
  if (!('grid' in layer)) return out
  const grid = layer.grid
  if (!isRecord(grid)) return ['"grid" must be an object']
  for (const key of Object.keys(grid)) {
    if (!(KEYS as string[]).includes(key)) out.push(`unknown key "grid.${key}"`)
    else if (!validValue(key, grid[key])) {
      out.push(`"grid.${key}" must be a finite number >= 0${NULLABLE.includes(key) ? ' or null' : ''} (got ${JSON.stringify(grid[key])}); default used`)
    }
  }
  return out
}
