// Where the screens of a person sit relative to each other: a 2D plan in millimetres, approximate on purpose. Pure
// functions on plain JSON (no state, no DOM): the controller keeps the current plan, a store keeps it between visits.
export type Edge = 'left' | 'right' | 'top' | 'bottom'
/** Millimetres, origin top-left, y down. Approximate: the person places it by eye. */
export interface PlacedScreen { x: number; y: number; width: number; height: number }
export interface Arrangement { v: 1; t: number; screens: Record<string, PlacedScreen> }
export interface Neighbour {
  device: string
  /** The edge of MY screen that touches it. */
  edge: Edge
  /** The span of my edge that touches it, 0..1 along that edge. */
  from: number
  to: number
  /** My 0..1 position along my edge -> its 0..1 position along its opposite edge (clamped). */
  map(pos: number): number
}
export interface NeighbourOptions { /** mm tolerated between two facing edges. Default 30. */ gap?: number }

export const MAX_SCREENS = 64
const MAX_MM = 100000
const MAX_ID = 128
const EDGES: readonly Edge[] = ['left', 'right', 'top', 'bottom']
const OPPOSITE: Record<Edge, Edge> = { left: 'right', right: 'left', top: 'bottom', bottom: 'top' }
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const clamp01 = (n: number) => (n < 0 ? 0 : n > 1 ? 1 : n)

export const opposite = (e: Edge): Edge => OPPOSITE[e]
export const emptyArrangement = (): Arrangement => ({ v: 1, t: 0, screens: {} })

const validRect = (r: unknown): r is PlacedScreen =>
  isRecord(r) && ['x', 'y', 'width', 'height'].every((k) => typeof r[k] === 'number' && Number.isFinite(r[k]) && Math.abs(r[k] as number) <= MAX_MM)
  && (r.width as number) > 0 && (r.height as number) > 0
const validId = (k: string) => k !== '' && k.length <= MAX_ID && k !== '__proto__'

/** Lenient reader for what comes from the network or a store: a clean copy, or null. Bounded in count and size. */
export function readArrangement(v: unknown): Arrangement | null {
  if (!isRecord(v) || v.v !== 1 || typeof v.t !== 'number' || !Number.isFinite(v.t) || v.t < 0 || !isRecord(v.screens)) return null
  const keys = Object.keys(v.screens)
  if (keys.length > MAX_SCREENS) return null
  const screens: Record<string, PlacedScreen> = {}
  for (const k of keys) {
    const r = v.screens[k]
    if (!validId(k) || !validRect(r)) return null
    screens[k] = { x: r.x, y: r.y, width: r.width, height: r.height }
  }
  return { v: 1, t: v.t, screens }
}
export const isArrangement = (v: unknown): v is Arrangement => readArrangement(v) !== null

export function place(a: Arrangement, device: string, rect: PlacedScreen, now: number): Arrangement {
  if (!validId(device) || !validRect(rect) || !Number.isFinite(now)) return a
  if (!(device in a.screens) && Object.keys(a.screens).length >= MAX_SCREENS) return a
  return { v: 1, t: now, screens: { ...a.screens, [device]: { x: rect.x, y: rect.y, width: rect.width, height: rect.height } } }
}
export function unplace(a: Arrangement, device: string, now: number): Arrangement {
  if (!(device in a.screens)) return a
  const screens = { ...a.screens }
  delete screens[device]
  return { v: 1, t: now, screens }
}

/** Overlap of [a0,a1] and [b0,b1], or null when it has no length. */
const span = (a0: number, a1: number, b0: number, b1: number): [number, number] | null => {
  const lo = Math.max(a0, b0), hi = Math.min(a1, b1)
  return hi > lo ? [lo, hi] : null
}

export function neighbours(a: Arrangement, device: string, opts: NeighbourOptions = {}): Neighbour[] {
  const me = a.screens[device]
  if (!me) return []
  const gap = opts.gap ?? 30
  const out: Neighbour[] = []
  for (const [id, o] of Object.entries(a.screens)) {
    if (id === device) continue
    for (const edge of EDGES) {
      const horizontal = edge === 'left' || edge === 'right'     // the edge is a vertical line: positions run along y
      const dist = edge === 'right' ? o.x - (me.x + me.width) : edge === 'left' ? me.x - (o.x + o.width)
        : edge === 'bottom' ? o.y - (me.y + me.height) : me.y - (o.y + o.height)
      if (Math.abs(dist) > gap) continue
      const [m0, mLen, o0, oLen] = horizontal ? [me.y, me.height, o.y, o.height] : [me.x, me.width, o.x, o.width]
      const s = span(m0, m0 + mLen, o0, o0 + oLen)
      if (!s) continue
      out.push({
        device: id, edge, from: (s[0] - m0) / mLen, to: (s[1] - m0) / mLen,
        map: (pos) => clamp01((m0 + clamp01(pos) * mLen - o0) / oLen),
      })
    }
  }
  return out.sort((p, q) => EDGES.indexOf(p.edge) - EDGES.indexOf(q.edge) || p.from - q.from)
}

export function neighbourAt(a: Arrangement, device: string, edge: Edge, pos: number, opts?: NeighbourOptions): Neighbour | null {
  return neighbours(a, device, opts).find((n) => n.edge === edge && pos >= n.from && pos <= n.to) ?? null
}

/** Moves `rect` so its edges touch or align with screens nearby (within `within` mm), never overlapping one. */
export function snap(a: Arrangement, device: string, rect: PlacedScreen, opts: { within?: number } = {}): PlacedScreen {
  const within = opts.within ?? 25
  const others = Object.entries(a.screens).filter(([id]) => id !== device).map(([, r]) => r)
  let { x, y } = rect
  const { width, height } = rect
  const near = (o: PlacedScreen) => x < o.x + o.width + within && x + width > o.x - within && y < o.y + o.height + within && y + height > o.y - within
  let bx = within + 1, by = within + 1, dx = 0, dy = 0
  for (const o of others) {
    if (!near(o)) continue
    // touching a side, or aligning with it
    for (const d of [o.x - (x + width), o.x + o.width - x, o.x - x, o.x + o.width - (x + width)]) if (Math.abs(d) < Math.abs(bx)) { bx = d; dx = d }
    for (const d of [o.y - (y + height), o.y + o.height - y, o.y - y, o.y + o.height - (y + height)]) if (Math.abs(d) < Math.abs(by)) { by = d; dy = d }
  }
  if (Math.abs(bx) <= within) x += dx
  if (Math.abs(by) <= within) y += dy
  // never overlapping: push out along the shallowest side
  for (let pass = 0; pass <= others.length; pass++) {
    let moved = false
    for (const o of others) {
      if (!(x < o.x + o.width && x + width > o.x && y < o.y + o.height && y + height > o.y)) continue
      const push: [number, number][] = [[o.x - (x + width), 0], [o.x + o.width - x, 0], [0, o.y - (y + height)], [0, o.y + o.height - y]]
      const best = push.reduce((m, p) => (Math.abs(p[0] + p[1]) < Math.abs(m[0] + m[1]) ? p : m))
      x += best[0]; y += best[1]; moved = true
    }
    if (!moved) break
  }
  return { x, y, width, height }
}

/** Millimetres from CSS pixels: 96 per inch unless `ppi`. Approximate: a phone's CSS pixel is not 1/96 inch. */
export function approxSizeMm(cssWidth: number, cssHeight: number, opts: { ppi?: number } = {}): { width: number; height: number } {
  const ppi = opts.ppi !== undefined && opts.ppi > 0 ? opts.ppi : 96
  return { width: Math.round((cssWidth / ppi) * 25.4), height: Math.round((cssHeight / ppi) * 25.4) }
}
