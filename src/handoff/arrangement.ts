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
  /**
   * With `reach: 'direction'`: the screens that lie this way but that no edge leads to, because nearer screens stand in
   * front of them (a row of three: the third, behind the second), nearest first. Absent when there is none.
   */
  behind?: { device: string; map(pos: number): number }[]
}
export interface NeighbourOptions {
  /** mm tolerated between two facing edges. Default 30. */
  gap?: number
  /**
   * Which screens an edge leads to.
   * `touch` (default): the screens whose facing edge is within `gap` of mine, over the part of my edge they face.
   * `direction`: every screen that lies in that direction, however far, and even one that overlaps mine (the windows
   * of one desktop are rarely tiled). Positions are approximate on purpose: an edge with a screen in its direction
   * leads somewhere over its whole length, and where along the edge only chooses between several screens. The
   * nearest screen takes the part of my edge it faces, a farther one what is left of the part it faces, a screen
   * that stands beyond a corner the free end of the two edges of that corner, and the parts that face nothing go to
   * the span next to them. One screen can then have several spans on one edge (either side of a nearer one). A screen
   * wholly behind nearer ones has no span: it is listed in `behind` of the spans in front of it.
   */
  reach?: 'touch' | 'direction'
  /** With `direction`: the share (0..1) of an edge's end that a screen standing beyond that corner gets when it is free. 0: such a screen is not offered. Default 0.25. */
  corner?: number
}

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

/** `piece` minus every interval of `taken`. */
const minus = (piece: [number, number], taken: readonly [number, number][]): [number, number][] => {
  let free: [number, number][] = [piece]
  for (const [t0, t1] of taken) {
    const next: [number, number][] = []
    for (const [f0, f1] of free) {
      if (t1 <= f0 || t0 >= f1) { next.push([f0, f1]); continue }
      if (t0 > f0) next.push([f0, t0])
      if (t1 < f1) next.push([t1, f1])
    }
    free = next
  }
  return free.filter(([f0, f1]) => f1 - f0 > 1e-9)
}
/** A leftover of a span cut by a nearer screen is dropped under this share of the edge: too small to aim at. */
const MIN_PIECE = 0.05

/** `reach: 'direction'`: see `NeighbourOptions.reach`. */
function directional(a: Arrangement, device: string, me: PlacedScreen, gap: number, corner: number): Neighbour[] {
  const out: Neighbour[] = []
  const hidden: { n: Neighbour; from: (pos: number) => number; cands: { id: string; o0: number; oLen: number; from: number; to: number }[] }[] = []
  const others = Object.entries(a.screens).filter(([id]) => id !== device)
  for (const edge of EDGES) {
    const horizontal = edge === 'left' || edge === 'right'     // the edge is a vertical line: positions run along y
    const [m0, mLen] = horizontal ? [me.y, me.height] : [me.x, me.width]
    // rank 0: it faces my edge; rank 1: it stands beyond a corner. Then the nearest first.
    const cands: { id: string; o0: number; oLen: number; from: number; to: number; rank: 0 | 1; dist: number }[] = []
    for (const [id, o] of others) {
      const [o0, oLen] = horizontal ? [o.y, o.height] : [o.x, o.width]
      // from my edge to its near side along the edge's normal (negative: it starts before my edge)
      const dist = edge === 'right' ? o.x - (me.x + me.width) : edge === 'left' ? me.x - (o.x + o.width)
        : edge === 'bottom' ? o.y - (me.y + me.height) : me.y - (o.y + o.height)
      const cx = o.x + o.width / 2 - (me.x + me.width / 2), cy = o.y + o.height / 2 - (me.y + me.height / 2)
      const along = edge === 'right' ? cx : edge === 'left' ? -cx : edge === 'bottom' ? cy : -cy
      const s = span(m0, m0 + mLen, o0, o0 + oLen)
      if (s) {
        if (dist < -gap) {
          // it lies over my own area (windows on top of each other): it counts for the one direction its centre mostly
          // lies in, measured in "touching distances" so that a wide and a tall screen compare
          const nx = Math.abs(cx) / ((me.width + o.width) / 2), ny = Math.abs(cy) / ((me.height + o.height) / 2)
          const [mine, other] = horizontal ? [nx, ny] : [ny, nx]
          if (!(along > 0) || other > mine) continue
        }
        cands.push({ id, o0, oLen, from: (s[0] - m0) / mLen, to: (s[1] - m0) / mLen, rank: 0, dist: Math.max(dist, 0) + Math.max(along, 0) * 1e-6 })
      } else if (dist >= -gap && corner >= MIN_PIECE) {
        // beyond a corner: it faces no part of this edge, it may get the end nearest to it
        const before = o0 + oLen / 2 < m0 + mLen / 2
        const off = before ? m0 - (o0 + oLen) : o0 - (m0 + mLen)
        cands.push({ id, o0, oLen, from: before ? 0 : 1 - corner, to: before ? corner : 1, rank: 1, dist: Math.hypot(Math.max(dist, 0), Math.max(off, 0)) })
      }
    }
    cands.sort((p, q) => p.rank - q.rank || p.dist - q.dist || (p.id < q.id ? -1 : p.id > q.id ? 1 : 0))
    const taken: [number, number][] = []
    const got: { c: (typeof cands)[number]; from: number; to: number }[] = []
    for (const c of cands) {
      for (const [f0, f1] of minus([c.from, c.to], taken)) {
        const cut = f1 - f0 < c.to - c.from - 1e-9
        if (!cut || f1 - f0 >= MIN_PIECE) got.push({ c, from: f0, to: f1 })
      }
      taken.push([c.from, c.to])
    }
    // the parts of the edge that face nothing go to the span next to them: a screen in this direction can be aimed at
    // from anywhere along the edge. Between two spans, half each; next to a corner screen's end, all to the screen
    // that faces the edge (the corner one keeps its share, no more).
    got.sort((p, q) => p.from - q.from)
    got.forEach((g, i) => {
      if (i === 0) g.from = 0
      const next = got[i + 1]
      if (!next) g.to = 1
      else if (next.from > g.to) g.to = next.from = g.c.rank < next.c.rank ? next.from : g.c.rank > next.c.rank ? g.to : (g.to + next.from) / 2
    })
    const at = (pos: number) => m0 + clamp01(pos) * mLen
    for (const g of got) {
      const { o0, oLen } = g.c
      const n: Neighbour = { device: g.c.id, edge, from: clamp01(g.from), to: clamp01(g.to), map: (pos) => clamp01((at(pos) - o0) / oLen) }
      out.push(n)
      hidden.push({ n, from: at, cands })
    }
  }
  // the screens no edge leads to: behind the spans that stand in front of them, in the same order (nearest first)
  const reached = new Set(out.map((n) => n.device))
  for (const h of hidden) {
    const behind = h.cands.filter((c) => !reached.has(c.id) && span(h.n.from, h.n.to, c.from, c.to))
      .map((c) => ({ device: c.id, map: (pos: number) => clamp01((h.from(pos) - c.o0) / c.oLen) }))
    if (behind.length) h.n.behind = behind
  }
  return out.sort((p, q) => EDGES.indexOf(p.edge) - EDGES.indexOf(q.edge) || p.from - q.from)
}

export function neighbours(a: Arrangement, device: string, opts: NeighbourOptions = {}): Neighbour[] {
  const me = a.screens[device]
  if (!me) return []
  const gap = opts.gap ?? 30
  if (opts.reach === 'direction') {
    const share = opts.corner
    return directional(a, device, me, gap, typeof share === 'number' && Number.isFinite(share) ? Math.min(1, Math.max(0, share)) : 0.25)
  }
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
