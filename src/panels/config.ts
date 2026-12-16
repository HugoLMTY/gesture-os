// Tunables of the panels layer. Same rules as the core resolveConfig: defaults < app json < user settings,
// never throws, invalid values are ignored (the previous layer wins).

export interface PanelsConfig {
  margin: number          // 8: gap kept between a panel and the host edge (px)
  snapPx: number          // 16: edge snapping distance at the end of a drag
  obstaclePassPx: number | null // 48: how far a drag pushes into an obstacle before the panel goes behind it; null: never
  gap: number             // 8: space left between automatically placed panels
  cascadePx: number       // 24: cascade offset when nothing fits
  dragPx: number | null   // null: use the press tolerance (press.tapPx); else the drag threshold on the title bar
  keyStep: number         // 10: keyboard move/resize step (px)
  keyFastFactor: number   // 4: step multiplier with Shift
  minOpacity: number      // 0.4: below it a panel would be unreadable
  opacityStep: number     // 0.05
  minWidth: number        // 120: floor of a stored width
  minHeight: number       // 96: floor of a stored height
  maxSize: number         // 4000: ceiling of a stored size
  resizeHeightPx: number  // 6: vertical travel before a resize also changes the height
  zBase: number           // 0: z-index of the panel at the bottom of the stack is zBase + 1, the top one zBase + n
  animateMs: number       // 240: duration of the position/size transition once a panel is ready
  escapeMs: number | null // 400: Escape pressed again within it: twice collapses the panels, three times closes those the app can reopen; null: off
}

export const DEFAULT_PANELS: PanelsConfig = Object.freeze({
  margin: 8,
  snapPx: 16,
  obstaclePassPx: 48,
  gap: 8,
  cascadePx: 24,
  dragPx: null,
  keyStep: 10,
  keyFastFactor: 4,
  minOpacity: 0.4,
  opacityStep: 0.05,
  minWidth: 120,
  minHeight: 96,
  maxSize: 4000,
  resizeHeightPx: 6,
  zBase: 0,
  animateMs: 240,
  escapeMs: 400,
})

const NULLABLE = ['dragPx', 'obstaclePassPx', 'escapeMs']
const KEYS = Object.keys(DEFAULT_PANELS) as (keyof PanelsConfig)[]

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

const validValue = (k: string, v: unknown): v is number | null => {
  if (v === null) return NULLABLE.includes(k)
  if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) return false
  return k === 'minOpacity' ? v <= 1 : true
}

const own = (src: Record<string, unknown>, k: string) => (Object.prototype.hasOwnProperty.call(src, k) ? src[k] : undefined)

/** Defaults < app json < user settings, reading `layer.panels`. Never throws; always a complete, fresh object. */
export function resolvePanelsConfig(...layers: unknown[]): PanelsConfig {
  const out: PanelsConfig = { ...DEFAULT_PANELS }
  for (const layer of layers) {
    if (!isRecord(layer)) continue
    const panels = own(layer, 'panels')
    if (!isRecord(panels)) continue
    for (const k of KEYS) {
      const v = own(panels, k)
      if (validValue(k, v)) (out as unknown as Record<string, number | null>)[k] = v
    }
  }
  return out
}

/** Human-readable warnings about `layer.panels` (unknown keys, bad values); [] when clean. */
export function checkPanelsConfig(layer: unknown): string[] {
  const out: string[] = []
  if (layer === null || layer === undefined) return out
  if (!isRecord(layer)) return ['config must be an object']
  if (!('panels' in layer)) return out
  const panels = layer.panels
  if (!isRecord(panels)) return ['"panels" must be an object']
  for (const key of Object.keys(panels)) {
    if (!(KEYS as string[]).includes(key)) {
      out.push(`unknown key "panels.${key}"`)
    } else if (!validValue(key, panels[key])) {
      const nul = NULLABLE.includes(key) ? ' or null' : ''
      const max = key === 'minOpacity' ? ' and <= 1' : ''
      out.push(`"panels.${key}" must be a finite number >= 0${max}${nul} (got ${JSON.stringify(panels[key])}); default used`)
    }
  }
  return out
}
