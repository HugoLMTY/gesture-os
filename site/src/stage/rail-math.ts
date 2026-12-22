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
