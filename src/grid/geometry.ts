// Pure geometry of a grid of tiles: sizes in cells, size ranges, the push-down cascade, metrics (cells <-> pixels),
// snapping and a lenient reader for stored layouts. No DOM, no state, no clock.
// Ported from HomeSku's wall grid (src/lib/wall/grid.ts) and Strive Ticket's replica grid; the parts that were policy of
// one app (a fixed 6 x 12 wall grid, the screen-height bound) are not here: an app passes its own `GridLimits`.

/** A size in cells. */
export interface CellSize { w: number; h: number }

/** The sizes a tile may take, in cells. */
export interface SizeRange {
  min: CellSize
  max: CellSize
  /** Narrow tiles may be taller: a tile at most `maxW` columns wide may reach `maxH` rows instead of `max.h`. */
  tall?: { maxW: number; maxH: number }
  /** The same sideways: a tile at most `maxH` rows high may reach `maxW` columns instead of `max.w`. */
  long?: { maxH: number; maxW: number }
}

export interface GridLimits {
  /** Columns of the grid. */
  columns: number
  /** The most rows a layout may use. A grid whose rows grow shows fewer (`rowsToShow`). */
  rows: number
  /** The sizes a tile (by id) may take. Without it, or without an answer: from 1 x 1 to the whole grid. */
  sizeOf?: (id: string) => SizeRange | undefined
}

/** A placed tile: `col` and `row` start at 0 (top left), `width` and `height` are in cells. */
export interface GridTile { id: string; col: number; row: number; width: number; height: number }

export interface TileBox { x: number; y: number; width: number; height: number }

/** Cell size and gap, in pixels. */
export interface GridMetrics { cellW: number; cellH: number; gap: number }

const clamp = (value: number, min: number, max: number): number => Math.min(Math.max(value, min), Math.max(min, max))

export function tilesOverlap(a: GridTile, b: GridTile): boolean {
  return a.col < b.col + b.width && b.col < a.col + a.width && a.row < b.row + b.height && b.row < a.row + a.height
}

/** The tile seen sideways: columns and rows, width and height swapped. Its own inverse. */
export function transposed<T extends { col: number; row: number; width: number; height: number }>(tile: T): T {
  return { ...tile, col: tile.row, row: tile.col, width: tile.height, height: tile.width }
}

/** The allowed sizes seen sideways (`tall` becomes `long` and the reverse). Its own inverse. */
export function transposedRange(range: SizeRange | undefined): SizeRange | undefined {
  if (!range) return range
  return {
    min: { w: range.min.h, h: range.min.w },
    max: { w: range.max.h, h: range.max.w },
    ...(range.tall ? { long: { maxH: range.tall.maxW, maxW: range.tall.maxH } } : {}),
    ...(range.long ? { tall: { maxW: range.long.maxH, maxH: range.long.maxW } } : {}),
  }
}

type Bounds = { minW: number; maxW: number; minH: number; maxH: number }

/** The bounds of a tile's size inside the grid: the widest and the highest of all its allowed sizes (`tall` and `long` counted). */
export function tileBounds(id: string, limits: GridLimits): Bounds {
  const range = limits.sizeOf?.(id)
  const minW = clamp(Math.round(range?.min.w ?? 1), 1, limits.columns)
  const minH = clamp(Math.round(range?.min.h ?? 1), 1, limits.rows)
  return {
    minW,
    minH,
    maxW: clamp(Math.round(Math.max(range?.max.w ?? limits.columns, range?.long?.maxW ?? 0)), minW, limits.columns),
    maxH: clamp(Math.round(Math.max(range?.max.h ?? limits.rows, range?.tall?.maxH ?? 0)), minH, limits.rows),
  }
}

function maxHeightAt(range: SizeRange | undefined, width: number, b: Bounds): number {
  const tall = range?.tall && width <= range.tall.maxW ? range.tall.maxH : 0
  return clamp(Math.round(Math.max(range?.max.h ?? b.maxH, tall)), b.minH, b.maxH)
}
function maxWidthAt(range: SizeRange | undefined, height: number, b: Bounds): number {
  const long = range?.long && height <= range.long.maxH ? range.long.maxW : 0
  return clamp(Math.round(Math.max(range?.max.w ?? b.maxW, long)), b.minW, b.maxW)
}

/** The highest a tile may be at this width. */
export function maxHeightFor(id: string, limits: GridLimits, width: number): number {
  return maxHeightAt(limits.sizeOf?.(id), width, tileBounds(id, limits))
}
/** The widest a tile may be at this height. */
export function maxWidthFor(id: string, limits: GridLimits, height: number): number {
  return maxWidthAt(limits.sizeOf?.(id), height, tileBounds(id, limits))
}

/**
 * The allowed size nearest to `width` x `height`, never beyond `room` (the cells left up to the edges): each side goes
 * between its min and max, then, if the pair is not allowed (too tall for its width, too wide for its height), the side
 * that is too much is brought back; of the two ways, the one that keeps the most cells (a tie keeps the width).
 */
export function fitSize(
  id: string, limits: GridLimits, width: number, height: number,
  room: { w: number; h: number } = { w: limits.columns, h: limits.rows },
): { width: number; height: number } {
  const range = limits.sizeOf?.(id)
  const b = tileBounds(id, limits)
  const w = clamp(Math.round(width), b.minW, Math.max(b.minW, Math.min(b.maxW, room.w)))
  const h = clamp(Math.round(height), b.minH, Math.max(b.minH, Math.min(b.maxH, room.h)))
  const fits = (fw: number, fh: number) => fh <= maxHeightAt(range, fw, b) && fw <= maxWidthAt(range, fh, b)
  if (fits(w, h)) return { width: w, height: h }
  const keepW = { width: w, height: Math.min(h, maxHeightAt(range, w, b)) }
  if (!fits(keepW.width, keepW.height)) keepW.width = Math.min(w, maxWidthAt(range, keepW.height, b))
  const keepH = { width: Math.min(w, maxWidthAt(range, h, b)), height: h }
  if (!fits(keepH.width, keepH.height)) keepH.height = Math.min(h, maxHeightAt(range, keepH.width, b))
  return keepH.width * keepH.height > keepW.width * keepW.height ? keepH : keepW
}

/** The tile brought into the grid: an allowed size (`fitSize`), then a position that keeps it whole. */
export function clampTile(tile: GridTile, limits: GridLimits): GridTile {
  const { width, height } = fitSize(tile.id, limits, tile.width, tile.height)
  return {
    id: tile.id,
    width,
    height,
    col: clamp(Math.round(tile.col), 0, limits.columns - width),
    row: clamp(Math.round(tile.row), 0, limits.rows - height),
  }
}

/**
 * The layout with no overlap, the tile `pinnedId` staying where it is: each other tile, from the top, goes down under the
 * ones that block it. `null` when a tile would have to leave by the bottom of the grid. The array order is kept.
 */
export function resolveGrid(tiles: readonly GridTile[], pinnedId: string | null, limits: GridLimits): GridTile[] | null {
  const pinned = pinnedId ? tiles.find((tile) => tile.id === pinnedId) : undefined
  const others = tiles
    .filter((tile) => tile !== pinned)
    .map((tile, order) => ({ tile, order }))
    .sort((a, b) => a.tile.row - b.tile.row || a.tile.col - b.tile.col || a.order - b.order)

  const fixed: GridTile[] = pinned ? [pinned] : []
  const resolved = new Map<string, GridTile>()
  if (pinned) resolved.set(pinned.id, pinned)

  for (const { tile } of others) {
    let moved = tile
    for (;;) {
      const blocker = fixed.find((other) => tilesOverlap(moved, other))
      if (!blocker) break
      moved = { ...moved, row: blocker.row + blocker.height }
    }
    if (moved.row + moved.height > limits.rows) return null
    fixed.push(moved)
    resolved.set(moved.id, moved)
  }
  return tiles.map((tile) => resolved.get(tile.id) as GridTile)
}

/** Puts a new tile down (or replaces the one with its id); the tiles it covers go down. `null` when there is no room left. */
export function placeTile(tiles: readonly GridTile[], tile: GridTile, limits: GridLimits): GridTile[] | null {
  const placed = clampTile(tile, limits)
  return resolveGrid([...tiles.filter((other) => other.id !== placed.id), placed], placed.id, limits)
}

/** Moves a tile: its top left cell becomes `col`, `row` (brought into the grid). */
export function moveTile(tiles: readonly GridTile[], id: string, col: number, row: number, limits: GridLimits): GridTile[] | null {
  const tile = tiles.find((other) => other.id === id)
  if (!tile) return null
  const moved = clampTile({ ...tile, col, row }, limits)
  return resolveGrid(tiles.map((other) => (other.id === id ? moved : other)), id, limits)
}

/** Resizes a tile, which stays anchored at its top left (it moves back if it would leave the grid). */
export function resizeTile(tiles: readonly GridTile[], id: string, width: number, height: number, limits: GridLimits): GridTile[] | null {
  const tile = tiles.find((other) => other.id === id)
  if (!tile) return null
  const resized = clampTile({ ...tile, width, height }, limits)
  return resolveGrid(tiles.map((other) => (other.id === id ? resized : other)), id, limits)
}

export function removeTile(tiles: readonly GridTile[], id: string): GridTile[] {
  return tiles.filter((tile) => tile.id !== id)
}

/** The first place (top to bottom, left to right) where a tile of this size fits without pushing anything, or `null`. */
export function firstFreeSpot(
  tiles: readonly GridTile[],
  size: { width: number; height: number },
  limits: GridLimits,
): { col: number; row: number } | null {
  const width = Math.round(size.width)
  const height = Math.round(size.height)
  if (!(width >= 1) || !(height >= 1) || width > limits.columns || height > limits.rows) return null
  const probe: GridTile = { id: '', col: 0, row: 0, width, height }
  for (let row = 0; row + height <= limits.rows; row++) {
    for (let col = 0; col + width <= limits.columns; col++) {
      probe.col = col
      probe.row = row
      if (!tiles.some((other) => tilesOverlap(probe, other))) return { col, row }
    }
  }
  return null
}

/** Same tiles at the same places, whatever the order. */
export function sameLayout(a: readonly GridTile[], b: readonly GridTile[]): boolean {
  if (a.length !== b.length) return false
  const byId = new Map(b.map((tile) => [tile.id, tile]))
  return a.every((tile) => {
    const other = byId.get(tile.id)
    return !!other && other.col === tile.col && other.row === tile.row && other.width === tile.width && other.height === tile.height
  })
}

// ---- grids whose rows grow

/** The rows the tiles use: the bottom of the lowest one (0 with no tile). */
export function usedRows(tiles: readonly GridTile[]): number {
  let rows = 0
  for (const tile of tiles) rows = Math.max(rows, tile.row + tile.height)
  return rows
}

export interface RowsToShow {
  /** Empty rows kept under the last used one. Default 2. */
  spare?: number
  /** At least this many rows. Default 1. */
  min?: number
}
/** The rows to draw for a grid whose rows grow: the used rows plus a few empty ones, at least `min`, at most `limits.rows`. */
export function rowsToShow(tiles: readonly GridTile[], limits: Pick<GridLimits, 'rows'>, o: RowsToShow = {}): number {
  return Math.max(1, Math.min(limits.rows, Math.max(o.min ?? 1, usedRows(tiles) + (o.spare ?? 2))))
}

// ---- pixels

/**
 * The cells of a grid that fills `width` x `height` pixels, `gap` apart. Without a height (`null` / `undefined`) the cells
 * are square (the cell's height is its width), for a grid whose rows grow.
 */
export function gridMetrics(
  width: number, height: number | null | undefined, limits: Pick<GridLimits, 'columns' | 'rows'>, gap: number,
): GridMetrics {
  const cellW = Math.max(0, (width - gap * (limits.columns - 1)) / limits.columns)
  const cellH = height === null || height === undefined ? cellW : Math.max(0, (height - gap * (limits.rows - 1)) / limits.rows)
  return { cellW, cellH, gap }
}

/** Where a tile is drawn in the grid, in pixels from its top left corner. */
export function tileBox(tile: Pick<GridTile, 'col' | 'row' | 'width' | 'height'>, metrics: GridMetrics): TileBox {
  return {
    x: tile.col * (metrics.cellW + metrics.gap),
    y: tile.row * (metrics.cellH + metrics.gap),
    width: tile.width * metrics.cellW + (tile.width - 1) * metrics.gap,
    height: tile.height * metrics.cellH + (tile.height - 1) * metrics.gap,
  }
}

/** The cell under a point (pixels from the grid's top left), or `null` outside the columns and the rows. A point in a gap belongs to the cell before it. */
export function cellAt(x: number, y: number, metrics: GridMetrics, limits: Pick<GridLimits, 'columns' | 'rows'>): { col: number; row: number } | null {
  const pitchW = metrics.cellW + metrics.gap
  const pitchH = metrics.cellH + metrics.gap
  if (!(pitchW > 0) || !(pitchH > 0) || !(x >= 0) || !(y >= 0)) return null
  const col = Math.floor(x / pitchW)
  const row = Math.floor(y / pitchH)
  return col < limits.columns && row < limits.rows ? { col, row } : null
}

/** The tile that covers a cell. */
export function tileAtCell(tiles: readonly GridTile[], col: number, row: number): GridTile | undefined {
  return tiles.find((tile) => col >= tile.col && col < tile.col + tile.width && row >= tile.row && row < tile.row + tile.height)
}

/** The top left cell where a tile whose top left corner is at (x, y) pixels would land: the nearest one, brought into the grid. */
export function snapOrigin(x: number, y: number, tile: GridTile, metrics: GridMetrics, limits: GridLimits): { col: number; row: number } {
  const pitchW = metrics.cellW + metrics.gap
  const pitchH = metrics.cellH + metrics.gap
  if (!(pitchW > 0) || !(pitchH > 0)) return { col: tile.col, row: tile.row }
  const snapped = clampTile({ ...tile, col: Math.round(x / pitchW), row: Math.round(y / pitchH) }, limits)
  return { col: snapped.col, row: snapped.row }
}

/** The size in cells of a tile whose bottom right corner is dragged to (right, bottom) pixels: the nearest allowed one, the tile keeping its place. */
export function snapSize(right: number, bottom: number, tile: GridTile, metrics: GridMetrics, limits: GridLimits): { width: number; height: number } {
  const pitchW = metrics.cellW + metrics.gap
  const pitchH = metrics.cellH + metrics.gap
  if (!(pitchW > 0) || !(pitchH > 0)) return { width: tile.width, height: tile.height }
  const box = tileBox(tile, metrics)
  return fitSize(
    tile.id, limits,
    Math.round((right - box.x + metrics.gap) / pitchW),
    Math.round((bottom - box.y + metrics.gap) / pitchH),
    { w: limits.columns - tile.col, h: limits.rows - tile.row },
  )
}

/** "2 × 1": a tile's size, for labels. */
export function sizeLabel(width: number, height: number): string {
  return `${width} × ${height}`
}

// ---- why a request was cut short

export type GridEdge = 'top' | 'right' | 'bottom' | 'left'
/** `edge`: the grid's edge; `min` / `max`: the tile's size range; `push`: the cascade would push a tile out of the grid. */
export type GridRefusalReason = 'edge' | 'min' | 'max' | 'push'

export interface PositionRefusal { edge: GridEdge; asked: number; granted: number }
/** Which edges a requested position of `tile` runs into (before the tile is brought into the grid). */
export function positionRefusals(tile: GridTile, asked: { col: number; row: number }, limits: GridLimits): PositionRefusal[] {
  const out: PositionRefusal[] = []
  const col = Math.round(asked.col)
  const row = Math.round(asked.row)
  const maxCol = Math.max(0, limits.columns - tile.width)
  const maxRow = Math.max(0, limits.rows - tile.height)
  if (col < 0) out.push({ edge: 'left', asked: col, granted: 0 })
  else if (col > maxCol) out.push({ edge: 'right', asked: col, granted: maxCol })
  if (row < 0) out.push({ edge: 'top', asked: row, granted: 0 })
  else if (row > maxRow) out.push({ edge: 'bottom', asked: row, granted: maxRow })
  return out
}

export interface SizeRefusal { axis: 'width' | 'height'; reason: 'min' | 'max' | 'edge'; asked: number; granted: number }
/** The size a tile at `at` is given for a requested size, and what cut it short (per axis: `min`, `max`, or `edge` when only the room left stopped it). */
export function sizeRefusals(
  id: string, limits: GridLimits, at: { col: number; row: number },
  asked: { width: number; height: number },
): { width: number; height: number; refusals: SizeRefusal[] } {
  const w = Math.round(asked.width)
  const h = Math.round(asked.height)
  const granted = fitSize(id, limits, w, h, { w: limits.columns - at.col, h: limits.rows - at.row })
  const free = fitSize(id, limits, w, h)
  const refusals: SizeRefusal[] = []
  const axis = (name: 'width' | 'height', want: number, got: number, loose: number) => {
    if (want === got) return
    const reason = want < got ? 'min' : loose > got ? 'edge' : 'max'
    refusals.push({ axis: name, reason, asked: want, granted: got })
  }
  axis('width', w, granted.width, free.width)
  axis('height', h, granted.height, free.height)
  return { ...granted, refusals }
}

// ---- reading a stored layout

export interface SanitizeGridOptions {
  /** Keep only the tiles whose id this accepts (the widgets that still exist). */
  accept?: (id: string) => boolean
  /** Longest id kept. Default 128. */
  maxIdLength?: number
}

const MAX_SCANNED = 2000
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

/**
 * A lenient reader for a layout that comes from outside (a server, a file, a saved setting). Whatever the input, the
 * result is a valid layout for `limits`: entries that are not tiles (no id, a number that is not finite) and repeated ids
 * (the first wins) are dropped, positions and sizes are rounded and brought into the grid and the allowed sizes, tiles that
 * overlap are pushed down, and a tile that no longer fits at the bottom is dropped. The input order is kept. Never throws.
 */
export function sanitizeGrid(input: unknown, limits: GridLimits, o: SanitizeGridOptions = {}): GridTile[] {
  try {
    if (!Array.isArray(input) || !(limits.columns >= 1) || !(limits.rows >= 1)) return []
    const maxId = o.maxIdLength ?? 128
    const seen = new Set<string>()
    const tiles: GridTile[] = []
    for (const raw of input.slice(0, MAX_SCANNED)) {
      if (!isRecord(raw)) continue
      const { id, col, row, width, height } = raw
      if (typeof id !== 'string' || id === '' || id.length > maxId || seen.has(id)) continue
      if (![col, row, width, height].every((n) => typeof n === 'number' && Number.isFinite(n))) continue
      try {
        if (o.accept && !o.accept(id)) continue
        tiles.push(clampTile({ id, col: col as number, row: row as number, width: width as number, height: height as number }, limits))
        seen.add(id)
      } catch { /* a throwing callback of the app: this tile is dropped */ }
      if (tiles.length >= limits.columns * limits.rows) break
    }
    // Overlaps: from the top, each tile goes down under what blocks it; one that leaves the grid is dropped.
    const order = tiles.map((tile, index) => ({ tile, index })).sort((a, b) => a.tile.row - b.tile.row || a.tile.col - b.tile.col || a.index - b.index)
    const kept: GridTile[] = []
    const out = new Map<string, GridTile>()
    for (const { tile } of order) {
      let moved = tile
      for (;;) {
        const blocker = kept.find((other) => tilesOverlap(moved, other))
        if (!blocker) break
        moved = { ...moved, row: blocker.row + blocker.height }
      }
      if (moved.row + moved.height > limits.rows) continue
      kept.push(moved)
      out.set(moved.id, moved)
    }
    return tiles.flatMap((tile) => { const t = out.get(tile.id); return t ? [t] : [] })
  } catch {
    return []
  }
}

// ---- scrolling while dragging

/**
 * Scroll speed (px per frame) of a scroller whose visible band is `top`..`bottom` while a drag is at `pointerY`:
 * negative upwards, positive downwards, 0 in the middle, growing towards the edge.
 */
export function edgeScrollSpeed(pointerY: number, top: number, bottom: number, zone = 72, maxSpeed = 18): number {
  if (!(zone > 0)) return 0
  if (pointerY < top + zone) return -maxSpeed * Math.min(1, (top + zone - pointerY) / zone)
  if (pointerY > bottom - zone) return maxSpeed * Math.min(1, (pointerY - (bottom - zone)) / zone)
  return 0
}
