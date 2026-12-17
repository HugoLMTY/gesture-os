// The page kind `space` for gesture-os/home: `rules.kinds = { space: spaceKind() }`. A window of a free page can be taken
// out as a tile of a grid page and a tile can be put on it as a window. No DOM.
import type { Box } from '../panels/geometry.ts'
import type { HomeKind, HomeTile } from '../home/doc.ts'
import { newWindow, withElement, withoutElement } from './ops.ts'
import {
  SPACE_PROFILES, clampWindowSize, finite, isElementId, isPlain, isRecord, plainCopy, profileOf, sanitizeSpace, sizesOf,
  MAX_SPACE_ELEMENTS, MAX_SPACE_ELEMENTS_LIMIT, MAX_SPACE_OPTIONS_BYTES,
  type SpacePage, type SpaceRules, type SpaceWindow,
} from './model.ts'

const CASCADE = 24
const CASCADE_STEPS = 8
const DEFAULT_CELL: Box = { width: 160, height: 160 }

/**
 * The page kind `space`. `cell` is the size in px of one cell of the grid pages, to turn a window into a tile and back (default
 * 160 x 160).
 *
 * - `sanitize(data)`: `sanitizeSpace(data, rules)`.
 * - `take(data, id)`: the window `id` of the reference layout leaves (and with it its zones, and its place in every layout of its
 *   own); the tile is `{ type: 'app', ref: app, col: 0, row: 0, width, height, options? }`, sizes in cells (`round(px / cell)`, at least 1).
 *   A zone, a control or an unknown id: `null`.
 * - `put(data, tile)`: a tile `app` becomes a window in front of the reference layout, cascaded from the top left; its id is the tile's
 *   when valid and free (else `w-<n>`), its size the application's `initial` (`rules.sizeOf`) else the tile's size in cells
 *   bounded by the profile's sizes. `null` for a widget tile, when `rules.knows` refuses it or when `rules.maxElements` is reached.
 */
export function spaceKind(o: { rules?: SpaceRules; cell?: Box } = {}): HomeKind {
  const rules: SpaceRules = isRecord(o.rules) ? o.rules : {}
  const cell: Box = o.cell && finite(o.cell.width) && finite(o.cell.height) && o.cell.width > 0 && o.cell.height > 0 ? o.cell : DEFAULT_CELL
  return {
    sanitize: (data) => sanitizeSpace(data, rules),

    take(data, id) {
      const page = sanitizeSpace(data, rules)
      const window = page.elements.find((e) => e.id === id)
      if (!window || window.kind !== 'window') return null
      let next = withoutElement(page, id)
      if (next.layouts) {
        for (const key of Object.keys(next.layouts)) next = withoutElement(next, id, { layout: key })
      }
      const tile: HomeTile = {
        id,
        type: 'app',
        ref: window.app,
        col: 0,
        row: 0,
        width: Math.max(1, Math.round(window.width / cell.width)),
        height: Math.max(1, Math.round(window.height / cell.height)),
      }
      if (window.options) tile.options = window.options
      return { data: next, tile }
    },

    put(data, tile) {
      if (!isRecord(tile) || tile.type !== 'app' || typeof tile.ref !== 'string') return null
      const page: SpacePage = sanitizeSpace(data, rules)
      const declared = typeof rules.sizeOf === 'function' ? safe(() => rules.sizeOf!(tile.ref)) : undefined
      const sizes = sizesOf(tile.ref, rules)
      const size: Box = declared
        ? sizes.initial
        : { width: finite(tile.width) ? tile.width * cell.width : sizes.initial.width, height: finite(tile.height) ? tile.height * cell.height : sizes.initial.height }
      const window = newWindow(page, tile.ref, { id: typeof tile.id === 'string' ? tile.id : undefined, size, options: isPlain(tile.options) ? tile.options : undefined, rules })
      if (!window) return null
      const next = withElement(page, window, { rules })
      return next === page ? null : next
    },
  }
}

function safe<T>(fn: () => T): T | undefined {
  try { return fn() } catch { return undefined }
}
