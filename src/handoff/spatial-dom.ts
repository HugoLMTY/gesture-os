// Optional DOM helper: writes what a renderer needs onto one element, as attributes and CSS custom properties.
// No styles here: the library draws nothing.
import type { HandoffSpatial, Incoming } from './spatial.ts'

/** The element surface used: any HTMLElement fits. */
export interface TrackedElement {
  setAttribute(name: string, value: string): void
  removeAttribute(name: string): void
  style: { setProperty?(name: string, value: string): void; removeProperty?(name: string): void } & object
}

const PROPS = ['--gos-handoff-progress', '--gos-handoff-pos', '--gos-handoff-x', '--gos-handoff-y', '--gos-handoff-vx', '--gos-handoff-vy'] as const
const num = (n: number) => String(Math.round(n * 1000) / 1000)

/**
 * `data-gos-handoff`: `idle` | `aiming` (this screen's card is being dragged) | `incoming` (a card is pointing at one of
 * this screen's edges); `data-gos-handoff-edge` (the edge aimed at, or the one the card comes through) and
 * `data-gos-handoff-mode` (`move` | `copy`) are absent when idle. Custom properties: `--gos-handoff-progress` and `-pos`
 * (0..1), `-x` / `-y` (the pointer in px, aiming only), `-vx` / `-vy` (px/ms, aiming only). Returns the cleanup.
 */
export function trackHandoffSpatial(el: TrackedElement, spatial: HandoffSpatial): () => void {
  const setProp = (name: string, value: string) => {
    if (typeof el.style.setProperty === 'function') el.style.setProperty(name, value)
    else (el.style as Record<string, unknown>)[name] = value
  }
  const write = (state: 'idle' | 'aiming' | 'incoming', edge: string | null, mode: string | null, v: number[]) => {
    el.setAttribute('data-gos-handoff', state)
    if (edge) el.setAttribute('data-gos-handoff-edge', edge); else el.removeAttribute('data-gos-handoff-edge')
    if (mode) el.setAttribute('data-gos-handoff-mode', mode); else el.removeAttribute('data-gos-handoff-mode')
    PROPS.forEach((p, i) => setProp(p, num(v[i])))
  }
  let aiming = false
  const idle = () => write('idle', null, null, [0, 0, 0, 0, 0, 0])
  const show = (incoming: Incoming | null) => {
    if (aiming) return                                              // my own drag has the element
    if (incoming) write('incoming', incoming.edge, incoming.mode, [incoming.progress, incoming.pos, 0, 0, 0, 0])
    else idle()
  }
  let last: Incoming | null = null
  const offAim = spatial.on('aim', (aim) => {
    aiming = aim !== null
    if (aim) write('aiming', aim.edge, aim.mode, [aim.progress, aim.pos, aim.at.x, aim.at.y, aim.velocity.x, aim.velocity.y])
    else show(last)
  })
  const offIn = spatial.on('incoming', (inc) => { last = inc; show(inc) })
  idle()
  return () => {
    offAim(); offIn()
    el.removeAttribute('data-gos-handoff'); el.removeAttribute('data-gos-handoff-edge'); el.removeAttribute('data-gos-handoff-mode')
    for (const p of PROPS) { if (typeof el.style.removeProperty === 'function') el.style.removeProperty(p); else delete (el.style as Record<string, unknown>)[p] }
  }
}

/** The element surface `watchEdgeEntries` uses: any HTMLElement fits. */
export interface EdgeWatchTarget {
  addEventListener(type: string, fn: (e: any) => void, opts?: { passive?: boolean }): void
  removeEventListener(type: string, fn: (e: any) => void): void
  getBoundingClientRect(): { left: number; top: number; width: number; height: number }
}
export interface EdgeWatchOptions {
  /** px from an edge where a pointer's first position counts. Default 72, like the controller's `edgeZone`. */
  edgeZone?: number
  /** px a pointer must travel inward to count as coming in. Default 6. */
  inward?: number
}
type PointerLike = { pointerId?: number; pointerType?: string; clientX: number; clientY: number }

/**
 * The other half of a pairing gesture: reports `spatial.entered({ edge, pos })` when a pointer (mouse, finger or pen)
 * whose first position on `el` (it enters it, or touches down) is within `edgeZone` of an edge then moves inward by
 * `inward` px. Passive listeners, no capture, never `preventDefault`: normal use is untouched. Returns the cleanup.
 */
export function watchEdgeEntries(el: EdgeWatchTarget, spatial: Pick<HandoffSpatial, 'entered' | 'aim'>, opts: EdgeWatchOptions = {}): () => void {
  const zone = opts.edgeZone !== undefined && opts.edgeZone > 0 ? opts.edgeZone : 72
  const inward = opts.inward !== undefined && opts.inward > 0 ? opts.inward : 6
  const cands = new Map<number, { edge: 'left' | 'right' | 'top' | 'bottom'; x: number; y: number }>()
  const begin = (e: PointerLike) => {
    const r = el.getBoundingClientRect()
    if (!(r.width > 0 && r.height > 0) || !Number.isFinite(e.clientX) || !Number.isFinite(e.clientY)) return
    const d = { left: e.clientX - r.left, right: r.left + r.width - e.clientX, top: e.clientY - r.top, bottom: r.top + r.height - e.clientY }
    let edge: 'left' | 'right' | 'top' | 'bottom' | null = null
    for (const k of ['left', 'right', 'top', 'bottom'] as const) if (d[k] >= -1 && d[k] <= zone && (edge === null || d[k] < d[edge])) edge = k
    if (edge) cands.set(e.pointerId ?? 0, { edge, x: e.clientX, y: e.clientY })
    else cands.delete(e.pointerId ?? 0)
  }
  const move = (e: PointerLike) => {
    const id = e.pointerId ?? 0
    const c = cands.get(id)
    if (!c) return
    const dx = e.clientX - c.x, dy = e.clientY - c.y
    const into = c.edge === 'left' ? dx : c.edge === 'right' ? -dx : c.edge === 'top' ? dy : -dy
    if (into < inward) { if (Math.hypot(dx, dy) > zone) cands.delete(id); return }   // wandered off without coming in
    cands.delete(id)
    if (spatial.aim) return                                    // my own drag is on
    const r = el.getBoundingClientRect()
    const pos = c.edge === 'left' || c.edge === 'right' ? (c.y - r.top) / r.height : (c.x - r.left) / r.width
    spatial.entered({ edge: c.edge, pos: Math.min(1, Math.max(0, pos)) })
  }
  const end = (e: PointerLike) => { cands.delete(e.pointerId ?? 0) }
  const passive = { passive: true }
  const pairs: [string, (e: any) => void][] = [['pointerenter', begin], ['pointerdown', begin], ['pointermove', move], ['pointerup', end], ['pointercancel', end], ['pointerleave', end]]
  for (const [t, f] of pairs) el.addEventListener(t, f, passive)
  return () => { for (const [t, f] of pairs) el.removeEventListener(t, f); cands.clear() }
}
