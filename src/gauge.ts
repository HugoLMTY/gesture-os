// A pure hold gauge shared by several holders: no DOM, no timers. It advances when it is read.
export interface GaugeOptions { fillMs: number; drainMs: number; now?: () => number }
export interface Gauge {
  /** 0..1 at `now()`. */
  readonly value: number
  readonly full: boolean
  /** How many ids are holding. */
  readonly holders: number
  /** Start holding (idempotent). Advances the gauge to now first. */
  hold(id: string): void
  /** Stop holding (idempotent). Advances the gauge to now first. */
  release(id: string): void
  /** Advance to `t` (default now()), then return the value. An earlier `t` than the last reading does not go back. */
  read(t?: number): number
  reset(): void
  /** `full` fires once per fill, `empty` once per drain, on the reading that notices it. */
  on(type: 'full' | 'empty', fn: () => void): () => void
}

export function createGauge(o: GaugeOptions): Gauge {
  const now = o.now ?? (() => Date.now())
  // A duration that is not a finite number > 0 counts as 0 (at once).
  const ms = (n: number) => (Number.isFinite(n) && n > 0 ? n : 0)
  const fillMs = ms(o.fillMs)
  const drainMs = ms(o.drainMs)
  const ids = new Set<string>()
  const subs: Record<'full' | 'empty', Set<() => void>> = { full: new Set(), empty: new Set() }
  let v = 0
  let last = now()
  // Whether `full` / `empty` were already told for the current fill / drain.
  let toldFull = false
  let toldEmpty = true

  const emit = (type: 'full' | 'empty') => { for (const fn of [...subs[type]]) fn() }

  const advance = (t: number) => {
    if (t <= last) return
    const dt = t - last
    last = t
    if (ids.size > 0) v = fillMs === 0 ? 1 : Math.min(1, v + dt / fillMs)
    else v = drainMs === 0 ? 0 : Math.max(0, v - dt / drainMs)
    settle()
  }
  const settle = () => {
    if (v > 0) toldEmpty = false
    if (v < 1) toldFull = false
    if (v >= 1 && !toldFull) { toldFull = true; emit('full') }
    if (v <= 0 && !toldEmpty) { toldEmpty = true; emit('empty') }
  }

  const g: Gauge = {
    get value() { advance(now()); return v },
    get full() { advance(now()); return v >= 1 },
    get holders() { return ids.size },
    hold(id) { advance(now()); ids.add(id); if (fillMs === 0) { v = 1; settle() } },
    release(id) { advance(now()); ids.delete(id); if (ids.size === 0 && drainMs === 0) { v = 0; settle() } },
    read(t) { advance(t ?? now()); return v },
    reset() { ids.clear(); v = 0; last = now(); toldFull = false; toldEmpty = true },
    on(type, fn) { subs[type].add(fn); return () => { subs[type].delete(fn) } },
  }
  return g
}
