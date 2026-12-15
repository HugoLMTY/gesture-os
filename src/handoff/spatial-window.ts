// Windows of one computer: their positions on the desktop are readable (`screenX`, `screenY`, `outerWidth`...), so
// two windows of the same browser can place themselves next to each other without a pairing gesture. Optional and
// separate: the browser objects are injected or feature-detected, and nothing here throws. (The Window Management API,
// `getScreenDetails()`, could refine this with the real size of each monitor; it is not used here.)
import { approxSizeMm } from './arrangement.ts'
import type { PlacedScreen } from './arrangement.ts'
import type { HandoffSpatial } from './spatial.ts'

/** The part of `window` that is read. */
export interface WindowLike { screenX?: number; screenY?: number; outerWidth?: number; outerHeight?: number; innerWidth?: number; innerHeight?: number }
export interface WindowPlacementOptions {
  /** CSS px per inch, default 96 (see `approxSizeMm`). */
  ppi?: number
  /** Place the page's content area (the window minus its frame and toolbars, estimated from inner and outer sizes). Default true. */
  content?: boolean
}
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

/** This window's rectangle in mm on the desktop (origin: the desktop's), or null when it cannot be read. Never throws. */
export function windowPlacement(win: WindowLike = globalThis as WindowLike, opts: WindowPlacementOptions = {}): PlacedScreen | null {
  try {
    const { screenX: x, screenY: y, outerWidth: ow, outerHeight: oh } = win
    if (!num(x) || !num(y) || !num(ow) || !num(oh) || ow <= 0 || oh <= 0) return null
    let [left, top, w, h] = [x, y, ow, oh]
    const { innerWidth: iw, innerHeight: ih } = win
    if (opts.content !== false && num(iw) && num(ih) && iw > 0 && ih > 0 && iw <= ow && ih <= oh) {
      const side = (ow - iw) / 2                              // frames are symmetric; what is left on top is the toolbars
      left += side; top += oh - ih - side; w = iw; h = ih
    }
    const p = approxSizeMm(left, top, opts), s = approxSizeMm(w, h, opts)
    return s.width > 0 && s.height > 0 ? { x: p.width, y: p.height, width: s.width, height: s.height } : null
  } catch { return null }
}

export interface TrackWindowOptions extends WindowPlacementOptions {
  /** The window to read. Default `globalThis`. */
  win?: WindowLike
  /** Poll period in ms: no event reports a window move. Default 1000. */
  intervalMs?: number
  /** mm a position or size may differ before the plan is changed. Default 4. */
  tolerance?: number
  setTimer?: (fn: () => void, ms: number) => unknown
  clearTimer?: (h: unknown) => void
}

/**
 * Places THIS screen on the plan from where its window is, and keeps it there as the window moves or resizes. It acts
 * only when `spatial.desktop` is set and an online screen announced the same key, so windows of one computer share a
 * coordinate frame and other devices are never involved nor moved. Returns the cleanup; it also stops on `destroy`.
 */
export function trackWindowPlacement(spatial: Pick<HandoffSpatial, 'desktop' | 'screens' | 'arrangement' | 'place' | 'on'>, opts: TrackWindowOptions = {}): () => void {
  const win = opts.win ?? (globalThis as WindowLike)
  const every = opts.intervalMs !== undefined && opts.intervalMs > 0 ? opts.intervalMs : 1000
  const tol = opts.tolerance ?? 4
  const setTimer = opts.setTimer ?? ((fn, ms) => setTimeout(fn, ms))
  const clearTimer = opts.clearTimer ?? ((h) => clearTimeout(h as ReturnType<typeof setTimeout>))
  let timer: unknown
  let stopped = false
  const check = () => {
    try {
      const key = spatial.desktop
      if (key === null) return
      const list = spatial.screens()
      const me = list.find((s) => s.self)
      if (!me || !list.some((s) => !s.self && s.peer !== null && s.desktop === key)) return
      const r = windowPlacement(win, opts)
      if (!r) return
      const cur = spatial.arrangement().screens[me.device]
      if (cur && [cur.x - r.x, cur.y - r.y, cur.width - r.width, cur.height - r.height].every((d) => Math.abs(d) <= tol)) return
      spatial.place(r)
    } catch (err) { console.error(err) }
  }
  const tick = () => { timer = undefined; if (stopped) return; check(); timer = setTimer(tick, every) }
  const offs = [spatial.on('screens', check)]
  const stop = () => {
    if (stopped) return
    stopped = true
    if (timer !== undefined) clearTimer(timer)
    timer = undefined
    for (const off of offs) off()
  }
  offs.push(spatial.on('destroy', stop))
  tick()
  return stop
}
