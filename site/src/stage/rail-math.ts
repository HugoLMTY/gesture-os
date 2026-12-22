// The time along the day's rail (DayRail.vue), without the DOM so it can be tested.

/** A moment on the rail: its place in px from the top of the day, and its minutes since the first midnight. */
export interface RailNode {
  y: number
  t: number
}

const DAY = 24 * 60

/** Minutes of each hour, going on past midnight where the hours go down (21:00, then 03:47). */
export function minutesOf(hours: string[]) {
  let last = 0
  return hours.map((hour) => {
    const [h, m] = hour.split(':')
    let t = Number(h) * 60 + Number(m)
    while (t < last) t += DAY
    return (last = t)
  })
}

export const clock = (t: number) => `${String(Math.floor(t / 60) % 24).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`

/**
 * The time at a height of the rail, between the two nodes around it, rounded to 5 minutes. On a node it is the node's
 * own hour, which may not be a round one (03:47).
 */
export function timeAt(y: number, nodes: RailNode[]) {
  const next = nodes.findIndex((n) => n.y > y - 1)
  if (next < 0) return clock(nodes.at(-1)?.t ?? 0)
  const b = nodes[next]!
  const a = nodes[next - 1]
  if (!a || b.y - y <= 1) return clock(b.t)
  if (y - a.y <= 1) return clock(a.t)
  const t = Math.round((a.t + ((y - a.y) / (b.y - a.y)) * (b.t - a.t)) / 5) * 5
  return clock(Math.min(b.t, Math.max(a.t, t)))
}

/** The whole hours between two nodes, placed by time. None between two where they would be closer than `gap` px. */
export function hourTicks(nodes: RailNode[], gap = 14) {
  return nodes.slice(1).flatMap((b, i) => {
    const a = nodes[i]!
    const perMinute = (b.y - a.y) / (b.t - a.t)
    const ticks: RailNode[] = []
    for (let t = (Math.floor(a.t / 60) + 1) * 60; t < b.t; t += 60) ticks.push({ y: a.y + (t - a.t) * perMinute, t })
    const crowded = ticks.some((tick, j) => tick.y - (ticks[j - 1]?.y ?? a.y) < gap) || (ticks.length > 0 && b.y - ticks.at(-1)!.y < gap)
    return crowded ? [] : ticks
  })
}

/**
 * The height of the marker for a scroll (`scrolled`: how far the top of the day is above the window's). The marker reads
 * on a line that goes down the window with the time, from `from` of its `height` at the first hour to `to` at the last.
 * Time and height are linear between two nodes, so the answer is too, between the scrolls that put each node on the line.
 */
export function placeAt(scrolled: number, nodes: RailNode[], height: number, from: number, to: number) {
  const first = nodes[0]!
  const last = nodes.at(-1)!
  const span = last.t - first.t || 1
  let before = -Infinity
  // Never going down, so that the marker cannot go back even where two nodes are very close.
  const on = nodes.map((n) => (before = Math.max(before + 1, n.y - height * (from + ((to - from) * (n.t - first.t)) / span))))
  const next = on.findIndex((s) => s >= scrolled)
  if (next === 0) return first.y
  if (next < 0) return last.y
  const a = nodes[next - 1]!
  const b = nodes[next]!
  return a.y + ((b.y - a.y) * (scrolled - on[next - 1]!)) / (on[next]! - on[next - 1]!)
}

/** Where the marker is drawn from a node that is `offset` away: it lingers on the hour, then lets go. */
export function pull(offset: number, reach: number) {
  const u = Math.abs(offset) / reach
  return u >= 1 ? offset : Math.sign(offset) * reach * u * u * (2 - u)
}

/** 1 on the node, 0 from `reach` away. */
export const closeness = (offset: number, reach: number) => 1 - Math.min(1, Math.abs(offset) / reach)

/** 0 up to `from`, 1 from `to`, and no corner at either end. */
export function smoothstep(from: number, to: number, value: number) {
  const x = Math.min(1, Math.max(0, (value - from) / (to - from)))
  return x * x * (3 - 2 * x)
}

/** Where the marker belongs for a scroll, before any easing. */
export interface Place {
  /** Its normal place on the rail (`placeAt`). */
  place: number
  /** The node it stays on while that hour is on screen, or -1. */
  docked: number
  /** Where it goes: the docked node, else its place, drawn to the next node when it comes near. */
  y: number
  /** The node it is merging with, or -1, and how much the two call for: 0 to 1. */
  near: number
  merge: number
}

/**
 * Once the marker has reached an hour it stays on it, riding up the window, until the hour's chip is less than `edge`
 * from the top: it lets go while it can still be seen. `reach` is the pull of the next node, never more than half the way
 * to it. With no `reach` (reduced motion) nothing draws it there.
 */
export function placeOnRail(
  scrolled: number,
  nodes: RailNode[],
  height: number,
  { from, to, edge, reach }: { from: number; to: number; edge: number; reach: number },
): Place {
  const place = placeAt(scrolled, nodes, height, from, to)
  // The last node the marker has reached. Never none: its place starts on the first.
  let k = 0
  while (k + 1 < nodes.length && nodes[k + 1]!.y <= place + 1e-6) k++
  const on = nodes[k]!.y
  if (on - scrolled >= edge) return { place, docked: k, y: on, near: k, merge: 1 }
  // Past the last hour, or before the first, it rests on the node, on screen or not.
  if (Math.abs(place - on) <= 1e-6) return { place, docked: -1, y: on, near: k, merge: 1 }
  const next = nodes[k + 1]
  const range = next ? Math.min(reach, (next.y - on) / 2) : 0
  const away = next ? place - next.y : 0
  if (next && -away < range) return { place, docked: -1, y: next.y + pull(away, range), near: k + 1, merge: closeness(away, range) }
  return { place, docked: -1, y: place, near: -1, merge: 0 }
}

/**
 * Whether the marker's target jumps between two places, rather than following the scroll: it lets go of an hour that left
 * by the top, or comes back to one from below. Reaching a node from above, and leaving one upwards, are continuous.
 */
export function jumps(was: Place, now: Place, nodes: RailNode[]) {
  // The last hour is left where the marker rests anyway.
  if (was.docked === now.docked || Math.abs(now.y - was.y) <= 1) return false
  if (was.docked < 0) return was.place > nodes[now.docked]!.y
  return now.docked >= 0 || now.place >= nodes[was.docked]!.y
}

/**
 * A damped spring of mass 1 bringing an offset `x`, moving at `v` px/s, back to 0 over `elapsed` ms. Small steps, so that
 * 60 Hz and 120 Hz draw the same curve. At rest, exactly, once it can no longer be seen to move.
 */
export function spring(x: number, v: number, elapsed: number, stiffness: number, damping: number): [number, number] {
  for (let left = elapsed; left > 0; left -= 4) {
    const dt = Math.min(left, 4) / 1000
    v -= (stiffness * x + damping * v) * dt
    x += v * dt
  }
  return Math.abs(x) < 0.5 && Math.abs(v) < 10 ? [0, 0] : [x, v]
}
