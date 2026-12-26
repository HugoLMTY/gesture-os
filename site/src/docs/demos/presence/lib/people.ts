// Simulated participants: a presence on a memory hub, and a pointer that moves by itself.
import { createMemoryHub, createPresence, type MemoryHub, type PresenceOptions } from 'gesture-os/presence'

export function join(hub: MemoryHub, name: string, options: Partial<PresenceOptions> & { account?: string } = {}) {
  const { account, ...rest } = options
  const transport = hub.join({ name, ...(account ? { account } : {}) })
  return createPresence({ transport, name, ...rest })
}

/** This screen's link and one other person in the same session. */
export function pair(me: string, other: string, session?: string) {
  const hub = createMemoryHub()
  return { hub, transport: hub.join({ name: me }), other: join(hub, other, { session }) }
}

/** A slow round, in 0..1 of the view. */
export function wander(move: (at: { x: number; y: number }) => void, phase = 0) {
  let a = phase
  const step = () => {
    a += 0.05
    move({ x: 0.5 + 0.3 * Math.cos(a), y: 0.5 + 0.25 * Math.sin(a * 1.6) })
  }
  step()
  setInterval(step, 100)
}

/** A named dot at `x`, `y` (0..1) of `layer`; `null` takes it away. */
export function dot(layer: HTMLElement, key: string, at: { x: number; y: number } | null, label = '') {
  let el = layer.querySelector<HTMLElement>(`[data-dot="${CSS.escape(key)}"]`)
  if (!at) return el?.remove()
  if (!el) {
    el = layer.appendChild(document.createElement('div'))
    el.className = 'dot'
    el.dataset.dot = key
  }
  el.textContent = label
  el.style.left = `${at.x * 100}%`
  el.style.top = `${at.y * 100}%`
}

export const BOARD_CSS = `
.board { position: relative; flex: 1; min-height: 0; overflow: hidden; border: 1px solid var(--border); border-radius: 12px; touch-action: none; user-select: none; -webkit-user-select: none; }
.dot { position: absolute; width: 12px; height: 12px; margin: -6px 0 0 -6px; border-radius: 50%; background: var(--primary); pointer-events: none; white-space: nowrap; line-height: 12px; padding-left: 0; text-indent: 16px; font-size: 12px; }
.mini { position: relative; flex: none; height: 110px; overflow: hidden; }
`
