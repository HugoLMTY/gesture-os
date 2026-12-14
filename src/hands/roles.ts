// Roles: which hand is the main hand (`hand`) and which is the other (`offhand`). Never left or right in a gesture name.
// `dominant` = 'right' | 'left': the main hand is the user's right (left) hand, from the frame's handedness.
// `dominant` = 'nearest': handedness is ignored; the main hand is the one nearest to where the previous main hand was (kept
// for `graceMs`), else the largest.
// `dominant` = 'auto' (default): the first hand that makes an action gesture (pinch, fist, L) becomes main, stays main while
// tracked, and for `graceMs` after it left the picture (one lost frame must not swap the roles). Until a hand is elected
// the hand seen (the nearest to the last one, else the largest) is provisionally main, so a lone open hand is `hand`.
// DOM-free; time comes from the frame.
import type { Dominant, HandRole, HandSummary, Handedness } from './types.ts'

export interface RolesOptions {
  dominant?: Dominant
  graceMs?: number
  minScore?: number
}
export interface Roles {
  /** The role of each summary, same order and length. */
  assign(hands: readonly (HandSummary | null)[], t: number, aspect?: number): HandRole[]
  dominant: Dominant
  readonly graceMs: number
  /** The elected main hand's side, when it is known (auto mode, after an election). */
  readonly elected: Handedness | 'unknown' | null
  reset(): void
}

const ACTIONS: readonly string[] = ['pinch', 'fist', 'L']
/** A hand farther than this (image heights) from where the main hand was is not it. */
const FOLLOW = 1

export function createRoles(opts: RolesOptions = {}): Roles {
  let dominant: Dominant = opts.dominant ?? 'auto'
  let graceMs = opts.graceMs ?? 800
  const minScore = opts.minScore ?? 0.5
  // the sticky main hand: its side, where it was and when it was last seen
  let main: { side: Handedness | null; x: number; y: number; t: number } | null = null
  let provisional: { x: number; y: number; t: number } | null = null

  const dist = (a: { x: number; y: number }, b: { x: number; y: number }, aspect: number): number => Math.hypot((a.x - b.x) * aspect, a.y - b.y)

  /** Index of the one hand of `list` nearest to `from` (or the largest without `from`). */
  function pick(hands: readonly (HandSummary | null)[], list: number[], from: { x: number; y: number } | null, aspect: number): number {
    let best = -1
    let key = Infinity
    for (const i of list) {
      const h = hands[i]!
      const k = from ? dist(h, from, aspect) : -h.size
      if (k < key) { key = k; best = i }
    }
    return best
  }

  return {
    assign(hands, t, aspect = 1) {
      const seen = hands.map((h, i) => (h ? i : -1)).filter((i) => i >= 0)
      const roles: HandRole[] = hands.map(() => 'offhand')
      if (!seen.length) {
        provisional = null
        if (main && t - main.t > graceMs) main = null
        return roles
      }
      // Nearest: no election, no side. The hand nearest to the last main one, else the largest.
      if (dominant === 'nearest') {
        if (main && t - main.t > graceMs) main = null
        const i = pick(hands, seen, main, aspect)
        roles[i] = 'hand'
        main = { side: hands[i]!.handedness, x: hands[i]!.x, y: hands[i]!.y, t }
        return roles
      }
      // Fixed dominant hand: by handedness (a hand whose side is unknown is never main while another one's is known).
      const known = seen.some((i) => hands[i]!.handedness)
      if (dominant !== 'auto' && known) {
        const mine = seen.filter((i) => hands[i]!.handedness === dominant)
        const i = pick(hands, mine, main ? main : null, aspect)
        if (i >= 0) {
          roles[i] = 'hand'
          main = { side: dominant, x: hands[i]!.x, y: hands[i]!.y, t }
        }
        return roles
      }
      // Auto (or a fixed dominant with no side known): follow the elected main hand, by its side, then by place.
      let at = -1
      if (main) {
        // A known side is followed by side: the other hand never takes over by being near. A hand with no side is matched by place.
        const side = main.side ? seen.filter((i) => hands[i]!.handedness === main!.side) : []
        const unsided = main.side ? seen.filter((i) => !hands[i]!.handedness) : seen
        const near = (list: number[]): number => {
          const i = pick(hands, list, main, aspect)
          return i >= 0 && dist(hands[i]!, main!, aspect) <= FOLLOW ? i : -1
        }
        at = near(side.length ? side : unsided)
        if (at < 0 && t - main.t > graceMs) main = null
      }
      if (at >= 0) {
        main = { side: hands[at]!.handedness ?? main!.side, x: hands[at]!.x, y: hands[at]!.y, t }
        roles[at] = 'hand'
        return roles
      }
      if (main) return roles // the main hand is away for a moment: whoever is here stays the offhand
      // Nobody elected: an action gesture elects (the clearest, then the largest); else a provisional main hand.
      const acting = seen.filter((i) => ACTIONS.includes(hands[i]!.pose) && hands[i]!.score >= minScore)
      if (acting.length) {
        const best = acting.reduce((a, b) => (hands[b]!.score > hands[a]!.score + 1e-9 || (Math.abs(hands[b]!.score - hands[a]!.score) <= 1e-9 && hands[b]!.size > hands[a]!.size) ? b : a))
        main = { side: hands[best]!.handedness, x: hands[best]!.x, y: hands[best]!.y, t }
        provisional = null
        roles[best] = 'hand'
        return roles
      }
      const p = pick(hands, seen, provisional && t - provisional.t < graceMs ? provisional : null, aspect)
      provisional = { x: hands[p]!.x, y: hands[p]!.y, t }
      roles[p] = 'hand'
      return roles
    },
    get dominant() { return dominant },
    set dominant(v: Dominant) { dominant = v; main = null; provisional = null },
    get graceMs() { return graceMs },
    get elected() { return main ? (main.side ?? 'unknown') : null },
    reset() { main = null; provisional = null },
  }
}
