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
