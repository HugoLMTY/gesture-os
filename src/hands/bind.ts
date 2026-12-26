// The bridge from hand events to the command layer: `bindHands(hands, commands)` offers every hand event to
// `commands.trigger(...)`, so a binding such as `"explode": ["explode:tap", "key:E", "hands:spread"]` works with no
// hand-specific mechanism. The core never imports this file. No DOM.
import type { Commands, TriggerInput } from '../commands.ts'
import type { HandEvent } from './bus.ts'
import { ANY } from './bus.ts'
import type { Hands } from './hands.ts'

export interface BindHandsOptions {
  /** Priority of the catch-all handler on `hands` (default 0): an app handler above it wins, one below it gets what is not bound. */
  priority?: number
  /** Size of the surface `at` is expressed on, px. Default: the window (`innerWidth` / `innerHeight`); without one `at` is left unset. */
  screen?: () => { width: number; height: number }
  /** Replace the default `at` (event x, y in 0..1 times the screen size). Return null to leave `at` unset. */
  toScreen?: (x: number, y: number, e: HandEvent) => { x: number; y: number } | null
  /** Passed as `TriggerInput.actor`. */
  actor?: string
}

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

/**
 * The ABSOLUTE measures of a hand event, by what the gesture carries (a binding picks one with `map`; a value uses its
 * change since the start, and up is positive like the pointer's `y`):
 *
 * | measure    | gestures                                   | meaning |
 * | ---------- | ------------------------------------------ | ------- |
 * | `x`, `y`   | `pinchDrag` `fistDrag` (view)              | travel since the start, picture heights, `y` up (0 at the start) |
 * |            | `threeDrag` (view)                         | 0: it only carries `ratio` |
 * |            | `grab` (view)                              | travel of the grip's middle since it began, same units |
 * |            | any event with a position (wall, poses)    | the position, 0..1 of the picture, `y` up (`1 - y`: top = 1) |
 * | `distance` | `spread`                                   | change of the hands' gap (`ds`, 0 at the start) |
 * | `ratio`    | `threeDrag`                                | zoom ratio since the start (1 at the start) |
 * | `scale`    | `grab`                                     | gap now over the gap at the grip (1 at the start) |
 * | `turn`     | `grab`                                     | turn of the hands, radians (0 at the start) |
 * | `offset`   | wall `fistDrag` / `pinchDrag`              | the page track's offset, in pages |
 * | `steps`    | wall `fistDrag` (up / down)                | volume steps since the start (summed) |
 * | `at`       | `dial`                                     | the lever position (move only: `dial` carries none at its start) |
 */
export function handMeasures(e: HandEvent, sums: { steps: number }): Record<string, number> {
  const m: Record<string, number> = {}
  const d = e.detail
  const start = e.phase === 'start'
  if (num(e.x) && num(e.y)) { m.x = e.x; m.y = 1 - e.y }
  switch (e.gesture) {
    case 'threeDrag':
      // It only carries `ratio` (since the start): there is no travel, so `x` and `y` stay at 0.
      m.x = 0; m.y = 0
      if (num(d.ratio)) m.ratio = d.ratio
      else if (start) m.ratio = 1
      break
    case 'pinchDrag': case 'fistDrag':
      if (num(d.dx) && num(d.dy)) { m.x = d.dx; m.y = -d.dy } else if (start && m.x === undefined) { m.x = 0; m.y = 0 }
      if (num(d.offset)) m.offset = d.offset
      if (start) sums.steps = 0
      if (num(d.steps)) { sums.steps += d.steps; m.steps = sums.steps } else if (start) m.steps = 0
      if (start) { m.ratio = 1; if (m.offset === undefined && e.x === undefined) m.offset = 0 }
      break
    case 'spread':
      m.distance = num(d.ds) ? d.ds : 0
      break
    case 'grab': {
      const from = d.from as { x?: number; y?: number } | undefined
      const to = d.to as { x?: number; y?: number } | undefined
      if (num(from?.x) && num(from?.y) && num(to?.x) && num(to?.y)) { m.x = to.x - from.x; m.y = from.y - to.y } else if (start) { m.x = 0; m.y = 0 }
      m.scale = num(d.scale) ? d.scale : 1
      m.turn = num(d.turn) ? d.turn : 0
      break
    }
    case 'dial':
      if (num(d.at)) m.at = d.at
      break
  }
  return m
}

/**
 * Offer every event of `hands` to `commands.trigger`. `source` is `'hand'`; the stream `id` is the event's role (`hand`,
 * `offhand`, `hands`), so two hands can each run a continuous trigger; `args` is the event's `detail`; `native` the event.
 * The catch-all handler returns what `commands.trigger` returns, so a trigger nobody binds falls through to the handlers
 * of lower priority. Returns the function that stops forwarding.
 */
export function bindHands(hands: Pick<Hands, 'on'>, commands: Pick<Commands, 'trigger'>, opts: BindHandsOptions = {}): () => void {
  const sums = new Map<string, { steps: number }>()
  const screenOf = (): { width: number; height: number } | null => {
    if (opts.screen) return opts.screen()
    const g = globalThis as { innerWidth?: number; innerHeight?: number }
    return g.innerWidth && g.innerHeight ? { width: g.innerWidth, height: g.innerHeight } : null
  }
  return hands.on(ANY, (e) => {
    const key = e.trigger
    let s = sums.get(key)
    if (!s) sums.set(key, (s = { steps: 0 }))
    const input: TriggerInput = {
      source: 'hand', id: e.role, args: { ...e.detail }, native: e, measures: handMeasures(e, s),
    }
    if (e.phase) input.phase = e.phase
    if (e.phase === 'end') { input.cancelled = !!e.cancelled; sums.delete(key) }
    if (opts.actor !== undefined) input.actor = opts.actor
    if (num(e.x) && num(e.y)) {
      const at = opts.toScreen ? opts.toScreen(e.x, e.y, e) : (() => { const sc = screenOf(); return sc ? { x: e.x! * sc.width, y: e.y! * sc.height } : null })()
      if (at) input.at = at
    }
    return commands.trigger(e.trigger, input)
  }, { priority: opts.priority ?? 0, id: 'commands', label: 'Commands and bindings (hands)' })
}
