// Layout of one panel (position, size, collapse, pin, visibility, opacity): shape, comparison, validation.
// Pure functions, no DOM, no network: a server can import them to validate what it stores.
import { DEFAULT_PANELS, type PanelsConfig } from './config.ts'

export interface PanelLayout {
  /** Position chosen by the user; null = default position (automatic placement). */
  x: number | null
  y: number | null
  /** Position locked: the panel no longer moves. */
  pinned: boolean
  collapsed: boolean
  visible: boolean
  /** Opacity of the whole panel, from minOpacity to 1. */
  opacity: number
  /** Size chosen with the handle (px); null = default size. */
  width: number | null
  height: number | null
  /**
   * Left behind an obstacle by a drag that pushed past its pass distance: shown at its place even over obstacles, until
   * it is moved out of them. Only present when true (a layout never left behind keeps its shape).
   */
  behind?: boolean
}

/** The bounds that validation takes from the config. */
export type LayoutBounds = Pick<PanelsConfig, 'minOpacity' | 'minWidth' | 'minHeight' | 'maxSize'>

export const clampOpacity = (opacity: number, b: Pick<LayoutBounds, 'minOpacity'> = DEFAULT_PANELS): number =>
  Math.min(1, Math.max(b.minOpacity, opacity))

export const clampWidth = (width: number, b: Pick<LayoutBounds, 'minWidth' | 'maxSize'> = DEFAULT_PANELS): number =>
  Math.round(Math.min(b.maxSize, Math.max(b.minWidth, width)))

export const clampHeight = (height: number, b: Pick<LayoutBounds, 'minHeight' | 'maxSize'> = DEFAULT_PANELS): number =>
  Math.round(Math.min(b.maxSize, Math.max(b.minHeight, height)))

/** Layout of a panel never saved: open, expanded, opaque, at its default position. A fresh object each call. */
export const defaultLayout = (): PanelLayout => ({
  x: null,
  y: null,
  pinned: false,
  collapsed: false,
  visible: true,
  opacity: 1,
  width: null,
  height: null,
})

/** Keeps only the layout fields (drops e.g. the stacking order); `behind` only when set, so a saved layout stays as it was. */
export const pickLayout = ({ x, y, pinned, collapsed, visible, opacity, width, height, behind }: PanelLayout): PanelLayout => ({
  x, y, pinned, collapsed, visible, opacity, width, height, ...(behind === true ? { behind: true } : {}),
})

export const sameLayout = (a: PanelLayout, b: PanelLayout): boolean =>
  a.x === b.x &&
  a.y === b.y &&
  a.pinned === b.pinned &&
  a.collapsed === b.collapsed &&
  a.visible === b.visible &&
  a.opacity === b.opacity &&
  a.width === b.width &&
  a.height === b.height &&
  !!a.behind === !!b.behind

const isCoord = (value: unknown): value is number | null =>
  value === null || (typeof value === 'number' && Number.isFinite(value))

const isNum = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value)

/**
 * Keeps only valid fields: a corrupted cache or an unexpected answer must never break the page.
 * Missing or invalid fields are simply omitted (the rest of the layout stays usable).
 */
export function sanitizeLayout(raw: unknown, bounds: LayoutBounds = DEFAULT_PANELS): Partial<PanelLayout> {
  if (!raw || typeof raw !== 'object') return {}
  const entry = raw as Record<string, unknown>
  const out: Partial<PanelLayout> = {}
  // x and y go together: half a position makes no sense.
  if (isCoord(entry.x) && isCoord(entry.y) && (entry.x === null) === (entry.y === null)) {
    out.x = entry.x
    out.y = entry.y
  }
  if (typeof entry.pinned === 'boolean') out.pinned = entry.pinned
  if (typeof entry.collapsed === 'boolean') out.collapsed = entry.collapsed
  if (typeof entry.visible === 'boolean') out.visible = entry.visible
  if (typeof entry.behind === 'boolean') out.behind = entry.behind
  if (isNum(entry.opacity)) out.opacity = clampOpacity(entry.opacity, bounds)
  // Size: a number (clamped) or null (default size); width and height are independent.
  if (entry.width === null) out.width = null
  else if (isNum(entry.width)) out.width = clampWidth(entry.width, bounds)
  if (entry.height === null) out.height = null
  else if (isNum(entry.height)) out.height = clampHeight(entry.height, bounds)
  return out
}

/** Panel id accepted by a server-side store. */
export const PANEL_ID_PATTERN = /^[a-z0-9][a-z0-9_-]{0,63}$/i
/** Scope accepted by a server-side store ("what the layout depends on", e.g. `default` or `game:12`). */
export const SCOPE_PATTERN = /^[a-z0-9][a-z0-9:_-]{0,63}$/i
/** Upper bound of the number of panels stored per scope. */
export const MAX_PANELS_PER_SCOPE = 64

export const isValidScope = (scope: unknown): scope is string => typeof scope === 'string' && SCOPE_PATTERN.test(scope)
export const isValidPanelId = (id: unknown): id is string => typeof id === 'string' && PANEL_ID_PATTERN.test(id)

export type StoredLayouts = Record<string, Partial<PanelLayout>>

/**
 * Strict validation of a whole record (server side): valid ids only, and an entry must carry a consistent position
 * and the three booleans (opacity and size stay optional). Other entries are dropped.
 */
export function sanitizeLayouts(raw: unknown, bounds: LayoutBounds = DEFAULT_PANELS): StoredLayouts {
  const out: StoredLayouts = Object.create(null)
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ...out }
  for (const [id, entry] of Object.entries(raw)) {
    if (!isValidPanelId(id)) continue
    const clean = sanitizeLayout(entry, bounds)
    if (
      clean.x === undefined ||
      typeof clean.pinned !== 'boolean' ||
      typeof clean.collapsed !== 'boolean' ||
      typeof clean.visible !== 'boolean'
    ) {
      continue
    }
    out[id] = clean
  }
  return { ...out }
}

/**
 * Merges incoming changes into the existing layouts, panel by panel: a client that only knows some panels (or changed
 * only one) does not overwrite the others. Beyond `maxPanels` the existing panels are kept and newcomers dropped.
 */
export function mergeLayouts(
  existing: StoredLayouts,
  incoming: unknown,
  { maxPanels = MAX_PANELS_PER_SCOPE, bounds = DEFAULT_PANELS }: { maxPanels?: number; bounds?: LayoutBounds } = {},
): StoredLayouts {
  const merged: StoredLayouts = { ...existing, ...sanitizeLayouts(incoming, bounds) }
  const ids = Object.keys(merged)
  if (ids.length <= maxPanels) return merged
  const kept: StoredLayouts = {}
  for (const id of ids.filter((i) => i in existing).concat(ids.filter((i) => !(i in existing)))) {
    if (Object.keys(kept).length >= maxPanels) break
    kept[id] = merged[id]!
  }
  return kept
}
