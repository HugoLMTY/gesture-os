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

/** The node nearest to a height, the way from it, and how far it reaches: `range`, or half the way to the next one. */
export function nearestNode(y: number, nodes: RailNode[], range: number) {
  let index = 0
  for (let i = 1; i < nodes.length; i++) if (Math.abs(y - nodes[i]!.y) < Math.abs(y - nodes[index]!.y)) index = i
  const offset = y - nodes[index]!.y
  const other = nodes[index + Math.sign(offset)]
  const reach = offset && other ? Math.min(range, Math.abs(other.y - nodes[index]!.y) / 2) : range
  return { index, offset, reach }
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
