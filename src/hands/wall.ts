// The HomeSku "wall" recognizer: a stream of hand samples (one main hand: place, size, pose, about 15 a second) -> gestures.
// DOM-free, all time comes from `sample.t`. Ported from HomeSku's wall/gestures.ts; every threshold is `HandsConfig.wall`.
//
// - A clenched fist held still `grabMs` grabs; the first clear move fixes the axis. Sideways it drags the page track live
//   (`drag.offset`, in pages); a quick flick (`flickSpeed` hand sizes a second over `flickMs`, after `flickMin` of travel)
//   changes page at once; opening the fist past `pageCommit` of a page changes it too, short of it the track springs back.
//   Up or down it counts volume steps (`grabStep` hand sizes each). A fist the tracker loses is waited for `regainMs`:
//   seen again `regainMin` hand sizes to the side, the page changes that way; lost while going sideways, at once.
// - The same fist is also a click, when it is an engaged open hand that closed (seen open at most `grabOpenMs` before):
//   opened again in place, a `grabTap` where it closed, the fist having lasted `grabTapMs` at least; held still
//   `grabHoldMs` after it grabbed, a `grabHold` (once: the secondary click, after which that fist drags nothing). A
//   fist that moved is neither, and one that comes into view already closed only drags.
// - Two open hands that closed, held still together (`fistsMs`, both scores >= `holdScore`), are a `fists` hold, on the
//   same ring as the thumbs-up and the V. While they are, nothing a single fist does starts. A second hand that was
//   already closed (a hand at rest) changes nothing.
// - A pinch (thumb tip on index tip, hand still `pinchMs`) is a press: released quickly, a `pinch` where it was taken;
//   held `pinchHoldMs` more, a `pinchHold` (once). On a page with no widgets (`context.pinchDrags`) it drags the track.
// - A thumbs-up and a V held still (`thumbsMs`, `victoryMs`, score >= `holdScore`); the ring fills and drains smoothly.
// Distances are in hand sizes so a far and a near hand ask for the same gesture.
import type { WallConfig } from './config.ts'
import { DEFAULT_WALL } from './config.ts'
import type { HandPose, HandSample } from './types.ts'

export type HoldKind = 'thumbsUp' | 'victory' | 'fists'

export type WallGesture =
  | { kind: 'thumbsUp' }
  | { kind: 'victory' }
  /** Two fists held still together. */
  | { kind: 'fists' }

  | { kind: 'pinch'; x: number; y: number }

  | { kind: 'pinchHold'; x: number; y: number }
  /** A fist closed and opened again in place: a click where it closed (0..1 of the picture). */
  | { kind: 'grabTap'; x: number; y: number }
  /** A fist held still after it grabbed: the secondary click, once, where it closed. */
  | { kind: 'grabHold'; x: number; y: number }

  | { kind: 'page'; direction: 'next' | 'previous' }

  | { kind: 'volume'; steps: number }

export interface HandDrag {

  by: 'fist' | 'pinch'

  axis: 'x' | 'y' | null

  offset: number
}

export interface GestureState {

  engaged: boolean
  x: number
  y: number
  pose: HandPose

  hold: { kind: HoldKind; progress: number } | null

  drag: HandDrag | null

  pinched: boolean

  pinchHold: number
  /** 0..1 while a grabbed fist that has not moved waits for its `grabHold`; 0 otherwise. */
  grabHold: number

  other: { x: number; y: number; pose: HandPose } | null
}

export interface GestureContext {

  fist?: boolean

  pinchDrags?: boolean
}

interface Point { x: number; y: number; size: number }
interface Hold extends Point { kind: HoldKind; progress: number; t: number }

interface Press extends Point { t: number; sx: number; sy: number; long: boolean; moved: boolean }
/** A fist watched for a click: where it closed (`sx`, `sy` as sampled), since when, and what it may still become. */
interface Grip extends Point { t: number; sx: number; sy: number; moved: boolean; done: boolean; grabbedAt: number | null }
/** One hand's run of fist samples: whether it is an open hand that closed, and whether a click or a hold of both already took it. */
interface FistRun { last: number; fromOpen: boolean; used: boolean }
interface Drag {
  by: 'fist' | 'pinch'

  ox: number
  oy: number
  x0: number
  y0: number
  size: number
  axis: 'x' | 'y' | null
  offset: number
  steps: number

  trail: { t: number; x: number; y: number }[]

  spent: boolean

  lost: (Point & { t: number; seen: Point | null }) | null
}

const clamp01 = (n: number): number => Math.max(0, Math.min(1, n))

export function createWallReader(config: Partial<WallConfig> | (() => WallConfig) = {}) {
  const base: WallConfig = { ...DEFAULT_WALL }
  if (typeof config !== 'function') {
    for (const key of Object.keys(config) as (keyof WallConfig)[]) {
      const value = config[key]
      if (typeof value === 'number' && Number.isFinite(value)) base[key] = value
    }
  }
  let o: WallConfig = base

  let engaged = false
  let deliberateSince: number | null = null
  let lastDeliberateT = 0
  let lastHandT: number | null = null
  let lastT: number | null = null
  let last = { x: 0.5, y: 0.5, pose: 'other' as HandPose }
  let lastOther: GestureState['other'] = null

  let pinchAt: (Point & { t: number }) | null = null
  let lastPinchT = -Infinity
  let pinchHeld = false
  let press: Press | null = null

  let fistAt: (Point & { t: number }) | null = null
  let lastFistT = -Infinity
  // The click of a fist: the last open hand seen, the fist being watched, and the one that opened and waits to be seen open in place.
  let lastOpenT = -Infinity
  let lastOtherOpenT = -Infinity
  let mainRun: FistRun | null = null
  let otherRun: FistRun | null = null
  let grip: Grip | null = null
  let released: (Grip & { at: number }) | null = null
  let fistsOn = true

  let drag: Drag | null = null

  let hold: Hold | null = null
  let fired: HoldKind | null = null
  let lastHoldT = -Infinity
  let switchSince: number | null = null
  let lastSwitchT = -Infinity
  let cooldownUntil = -Infinity

  function clear(): void {
    engaged = false
    deliberateSince = null
    pinchAt = null
    pinchHeld = false
    press = null
    fistAt = null
    mainRun = null
    otherRun = null
    grip = null
    released = null
    drag = null
    hold = null
    fired = null
    switchSince = null
  }

  function reset(): void {
    clear()
    lastHandT = null
    lastT = null
    lastPinchT = -Infinity
    lastFistT = -Infinity
    lastOpenT = -Infinity
    lastOtherOpenT = -Infinity
    lastHoldT = -Infinity
    lastSwitchT = -Infinity
    cooldownUntil = -Infinity
    last = { x: 0.5, y: 0.5, pose: 'other' }
    lastOther = null
  }

  const good = (s: HandSample): boolean => s.hand && s.score >= o.minScore

  const pinched = (s: HandSample): boolean =>
    s.hand && s.pose !== 'fist' && s.indexOut !== false && s.pinch < (pinchHeld ? o.pinchOff : o.pinchOn)

  function travelFrom(a: Point, s: Point): number {
    return Math.hypot(s.x - a.x, s.y - a.y) / Math.max(1e-6, a.size)
  }

  /** Follows one hand's run of fist samples. It begins as an open hand that closed when that hand was seen open just before. */
  function runOf(run: FistRun | null, isFist: boolean, openT: number, t: number): FistRun | null {
    if (!isFist) return run && t - run.last > o.poseGapMs ? null : run
    if (!run) return { last: t, fromOpen: o.grabOpenMs <= 0 || t - openT <= o.grabOpenMs, used: false }
    run.last = t
    return run
  }

  /** Both hands are fists that closed from open hands, the other one at least `score` sure. */
  const twoFists = (s: HandSample, score: number): boolean =>
    s.pose === 'fist' && s.other?.pose === 'fist' && s.other.score >= score && !!mainRun?.fromOpen && !!otherRun?.fromOpen

  const holdKindOf = (s: HandSample): HoldKind | null => {
    if (!s.hand || s.score < o.holdScore) return null
    if (s.pose === 'thumbup') return 'thumbsUp'
    if (s.pose === 'victory') return 'victory'
    return fistsOn && twoFists(s, o.holdScore) ? 'fists' : null
  }
  const holdMs = (kind: HoldKind): number => (kind === 'thumbsUp' ? o.thumbsMs : kind === 'victory' ? o.victoryMs : o.fistsMs)

  /** Where a hold is measured: the hand, or the middle of the two for a hold of both (so it does not jump when the main hand changes). */
  function holdPoint(s: HandSample, now: Point, kind: HoldKind | null): Point {
    if (kind !== 'fists' || !s.other) return now
    const aspect = s.aspect ?? o.aspect
    return { x: (now.x + s.other.x * aspect) / 2, y: (now.y + s.other.y) / 2, size: Math.max(now.size, s.other.size) }
  }

  function drainHold(t: number): void {
    if (!hold) return
    const dt = Math.max(0, Math.min(o.lostMs, t - hold.t))
    hold.t = t
    if (t - lastHoldT <= o.poseGapMs) return
    hold.progress -= dt / o.holdDrainMs
    if (hold.progress <= 0) hold = null
  }

  function updateHold(s: HandSample, hand: Point, blocked: boolean): WallGesture | null {
    const seen = blocked ? null : holdKindOf(s)
    const now = holdPoint(s, hand, seen)
    let kind = seen
    const cooling = s.t < cooldownUntil
    const current = hold?.kind ?? fired
    if (seen && current && seen !== current) {

      if (switchSince === null || s.t - lastSwitchT > o.poseGapMs) switchSince = s.t
      lastSwitchT = s.t
      if (s.t - switchSince < o.poseGapMs) kind = null
      else {
        hold = cooling ? null : { kind: seen, progress: 0, t: s.t, x: now.x, y: now.y, size: now.size }
        fired = null
        switchSince = null
        lastHoldT = s.t
        return null
      }
    } else if (seen) switchSince = null
    if (!kind) {
      drainHold(s.t)
      if (s.t - lastHoldT > o.holdDrainMs) fired = null
      return null
    }
    lastHoldT = s.t
    if (fired === kind) return null
    if (cooling) {
      hold = null
      return null
    }
    if (!hold) {
      hold = { kind, progress: 0, t: s.t, x: now.x, y: now.y, size: now.size }
      return null
    }
    const dt = Math.max(0, Math.min(o.lostMs, s.t - hold.t))
    hold.t = s.t
    if (travelFrom(hold, now) > o.holdSlop) {

      hold.x = now.x
      hold.y = now.y
      hold.size = now.size
      hold.progress = Math.max(0, hold.progress - dt / o.holdDrainMs)
      return null
    }
    hold.progress += dt / holdMs(kind)
    if (hold.progress >= 1) {
      hold = null
      fired = kind
      cooldownUntil = s.t + o.holdCooldownMs
      return { kind }
    }
    return null
  }

  function startDrag(by: Drag['by'], now: Point, t: number): void {
    drag = { by, ox: now.x, oy: now.y, x0: now.x, y0: now.y, size: now.size, axis: null, offset: 0, steps: 0, trail: [{ t, x: now.x, y: now.y }], spent: false, lost: null }
    engaged = true
  }

  function flickOf(d: Drag, now: Point): 'next' | 'previous' | null {
    const a = d.trail[0]!
    const b = d.trail[d.trail.length - 1]!
    const span = (b.t - a.t) / 1000
    if (span <= 0) return null
    const vx = (b.x - a.x) / d.size / span
    const vy = (b.y - a.y) / d.size / span
    if (Math.abs(vx) < o.flickSpeed || Math.abs(vx) < Math.abs(vy) * o.axisRatio) return null
    const tx = (now.x - d.ox) / d.size
    const ty = (now.y - d.oy) / d.size
    if (Math.abs(tx) < o.flickMin || Math.sign(tx) !== Math.sign(vx)) return null
    if (!d.axis && Math.abs(tx) < Math.abs(ty) * o.axisRatio) return null
    return vx < 0 ? 'next' : 'previous'
  }

  function updateDrag(d: Drag, now: Point, t: number, gestures: WallGesture[]): void {
    d.trail.push({ t, x: now.x, y: now.y })
    while (d.trail.length > 2 && t - d.trail[0]!.t > o.flickMs) d.trail.shift()
    if (d.spent) return
    if (d.axis !== 'y') {
      const flick = flickOf(d, now)
      if (flick) {
        gestures.push({ kind: 'page', direction: flick })
        d.spent = true
        d.axis = 'x'
        d.offset = 0
        return
      }
    }
    const dx = (now.x - d.x0) / d.size
    const dy = (now.y - d.y0) / d.size
    if (!d.axis) {
      const ax = Math.abs(dx)
      const ay = Math.abs(dy)
      if (Math.max(ax, ay) < o.axisLock) return
      if (ax >= ay * o.axisRatio) d.axis = 'x'
      else if (ay >= ax * o.axisRatio) d.axis = 'y'
      else return
      if (d.axis === 'x') {

        d.x0 = now.x
        return
      }

      if (d.by === 'pinch') {
        d.spent = true
        return
      }
    }
    if (d.axis === 'x') d.offset = Math.max(-1, Math.min(1, (now.x - d.x0) / d.size / o.pageTravel))
    else {
      const steps = Math.trunc(-dy / o.grabStep)
      if (steps !== d.steps) {
        gestures.push({ kind: 'volume', steps: steps - d.steps })
        d.steps = steps
      }
    }
  }

  function sideOf(lost: Point, p: Point): 'next' | 'previous' | null {
    const dx = (p.x - lost.x) / lost.size
    const dy = (p.y - lost.y) / lost.size
    if (Math.abs(dx) < o.regainMin || Math.abs(dx) < Math.abs(dy) * o.axisRatio) return null
    return dx < 0 ? 'next' : 'previous'
  }

  function headingOf(d: Drag): 'next' | 'previous' | null {
    const a = d.trail[0]!
    const b = d.trail[d.trail.length - 1]!
    const dx = (b.x - a.x) / d.size
    const dy = (b.y - a.y) / d.size
    if (Math.abs(dx) < o.headingMin || Math.abs(dx) < Math.abs(dy) * o.axisRatio) return null
    return dx < 0 ? 'next' : 'previous'
  }

  function missFist(d: Drag, seen: Point | null, t: number, gestures: WallGesture[], opened = false): void {

    if (d.axis === 'y' || d.spent) return endDrag(gestures, seen !== null)
    if (!d.lost) {

      const heading = headingOf(d)
      if (heading) {
        drag = null
        gestures.push({ kind: 'page', direction: heading })
        return
      }
      const at = d.trail[d.trail.length - 1]!
      d.lost = { x: at.x, y: at.y, size: d.size, t: lastFistT, seen: null }
    }
    const lost = d.lost
    if (seen) {

      if (travelFrom(lost, seen) < o.holdSlop) return endDrag(gestures, true)
      lost.seen = seen
    }

    if (!opened && t - lost.t <= o.regainMs) return
    const side = lost.seen ? sideOf(lost, lost.seen) : null
    if (side) {
      drag = null
      gestures.push({ kind: 'page', direction: side })
    } else endDrag(gestures, true)
  }

  function regain(d: Drag, now: Point, t: number, gestures: WallGesture[]): void {
    const lost = d.lost!
    d.lost = null
    engaged = true
    const side = sideOf(lost, now)
    if (side) {
      gestures.push({ kind: 'page', direction: side })
      d.spent = true
      d.axis = 'x'
      d.offset = 0
      return
    }
    updateDrag(d, now, t, gestures)
  }

  function endDrag(gestures: WallGesture[], release: boolean): void {
    const d = drag
    drag = null
    if (!d || !release || d.spent || d.axis !== 'x' || Math.abs(d.offset) < o.pageCommit) return
    gestures.push({ kind: 'page', direction: d.offset < 0 ? 'next' : 'previous' })
  }

  /** The watched fist has grabbed, has not moved and its drag has taken no direction: it may still become a `grabHold`. */
  const waitsForHold = (): boolean =>
    !!grip && grip.grabbedAt !== null && !grip.moved && !grip.done
    && drag?.by === 'fist' && !drag.lost && drag.axis === null && !drag.spent

  function stateAt(): GestureState {
    return {
      engaged, x: last.x, y: last.y, pose: last.pose,
      hold: hold ? { kind: hold.kind, progress: clamp01(hold.progress) } : null,
      drag: drag && !drag.spent ? { by: drag.by, axis: drag.axis, offset: drag.offset } : null,
      pinched: pinchHeld,
      pinchHold: press && !press.long && !press.moved && lastT !== null ? clamp01((lastT - press.t) / o.pinchHoldMs) : 0,
      grabHold: waitsForHold() && lastT !== null ? clamp01((lastT - grip!.grabbedAt!) / o.grabHoldMs) : 0,
      other: lastOther,
    }
  }

  function push(s: HandSample, context: GestureContext = {}): { state: GestureState; gestures: WallGesture[] } {
    if (typeof config === 'function') o = config()
    const fistOn = context.fist ?? true
    const pinchDrags = context.pinchDrags ?? false
    const gestures: WallGesture[] = []
    if (lastT !== null && s.t - lastT > o.lostMs) clear()
    else if (lastHandT !== null && s.t - lastHandT > o.lostMs) {

      const waiting = drag?.lost ? drag : null
      clear()
      drag = waiting
    }
    lastT = s.t

    if (drag && ((drag.by === 'fist' && !fistOn) || (drag.by === 'pinch' && !pinchDrags))) endDrag(gestures, false)
    fistsOn = fistOn
    if (!fistOn) {
      fistAt = null
      grip = null
      released = null
    }
    if (s.hand) {
      lastHandT = s.t
      last = { x: s.x, y: s.y, pose: s.pose }
      lastOther = s.other ? { x: s.other.x, y: s.other.y, pose: s.other.pose } : null
    } else lastOther = null

    if (!s.hand) {

      if (drag?.by === 'fist' && s.t - lastFistT > o.poseGapMs) missFist(drag, null, s.t, gestures)
      else if (drag?.by === 'pinch' && s.t - lastPinchT > o.poseGapMs) endDrag(gestures, false)
      if (pinchHeld && s.t - lastPinchT > o.poseGapMs) {
        pinchHeld = false
        press = null
      }
      mainRun = runOf(mainRun, false, lastOpenT, s.t)
      otherRun = runOf(otherRun, false, lastOtherOpenT, s.t)
      if (s.t - lastFistT > o.poseGapMs) grip = null
      if (released && s.t - released.at > o.grabReleaseMs) released = null
      drainHold(s.t)
      return { state: stateAt(), gestures }
    }

    const now: Point = { x: s.x * (s.aspect ?? o.aspect), y: s.y, size: Math.max(1e-6, s.size) }
    const pinch = drag?.by !== 'fist' && pinched(s)
    const deliberate = pinch || (good(s) && (s.pose === 'fist' || s.pose === 'open' || s.pose === 'thumbup' || s.pose === 'victory'))

    if (!engaged) {
      if (deliberate) {
        if (deliberateSince === null || s.t - lastDeliberateT > o.poseGapMs) deliberateSince = s.t
        lastDeliberateT = s.t
        if (s.t - deliberateSince >= o.engageMs) engaged = true
      } else if (s.t - lastDeliberateT > o.poseGapMs) deliberateSince = null
    }

    if (pinch) {
      lastPinchT = s.t
      if (drag?.by === 'pinch') updateDrag(drag, now, s.t, gestures)
      else if (!pinchHeld && !drag) {
        if (!pinchAt || travelFrom(pinchAt, now) > o.holdSlop) pinchAt = { ...now, t: s.t }
        if (s.t - pinchAt.t >= o.pinchMs) {
          pinchHeld = true
          pinchAt = null
          engaged = true
          if (pinchDrags) startDrag('pinch', now, s.t)
          else press = { ...now, t: s.t, sx: s.x, sy: s.y, long: false, moved: false }
        }
      } else if (press && !press.long && !press.moved) {

        if (travelFrom(press, now) > o.holdSlop) press.moved = true
        else if (s.t - press.t >= o.pinchHoldMs) {
          press.long = true
          gestures.push({ kind: 'pinchHold', x: press.sx, y: press.sy })
        }
      }
    } else if (s.t - lastPinchT > o.poseGapMs) {

      pinchAt = null
      if (pinchHeld) {
        pinchHeld = false
        if (drag?.by === 'pinch') endDrag(gestures, true)
        if (press && !press.long && !press.moved) gestures.push({ kind: 'pinch', x: press.sx, y: press.sy })
        press = null
      }
    }

    const fist = fistOn && !pinch && drag?.by !== 'pinch' && good(s) && s.pose === 'fist'
    const open = good(s) && s.pose === 'open'
    const otherOpen = !!s.other && s.other.pose === 'open' && s.other.score >= o.minScore
    mainRun = runOf(mainRun, good(s) && s.pose === 'fist', lastOpenT, s.t)
    otherRun = runOf(otherRun, !!s.other && s.other.pose === 'fist' && s.other.score >= o.minScore, lastOtherOpenT, s.t)
    if (open) lastOpenT = s.t
    if (otherOpen) lastOtherOpenT = s.t
    // Two fists are a gesture of their own: nothing a single fist does starts, and a grab that has taken no direction is let go.
    const pair = fist && twoFists(s, o.minScore)
    if (pair) {
      mainRun!.used = true
      fistAt = null
      grip = null
      released = null
      if (drag?.by === 'fist' && drag.axis === null && !drag.spent) drag = null
    }
    if (fist) {
      lastFistT = s.t
      released = null
      if (grip && !grip.moved && travelFrom(grip, now) > o.holdSlop) grip.moved = true
      if (drag?.by === 'fist' && drag.lost) regain(drag, now, s.t, gestures)
      else if (drag?.by === 'fist') {
        updateDrag(drag, now, s.t, gestures)
        if (waitsForHold() && s.t - grip!.grabbedAt! >= o.grabHoldMs) {
          // Held still long enough: the secondary click. This fist then drags nothing.
          grip!.done = true
          drag.spent = true
          gestures.push({ kind: 'grabHold', x: grip!.sx, y: grip!.sy })
        }
      } else if (!drag && !pair) {
        // A fist counts as a click only when an open hand closed, the hand already followed (engaged): one that comes
        // into view already closed, or a pose read in passing, is not watched.
        if (!grip && engaged && mainRun?.fromOpen && !mainRun.used) {
          mainRun.used = true
          grip = { ...now, t: s.t, sx: s.x, sy: s.y, moved: false, done: false, grabbedAt: null }
        }
        if (!fistAt || travelFrom(fistAt, now) > o.holdSlop) fistAt = { ...now, t: s.t }
        if (s.t - fistAt.t >= o.grabMs) {
          startDrag('fist', now, s.t)
          if (grip) grip.grabbedAt = s.t
          fistAt = null
        }
      }
    } else if (s.t - lastFistT > o.poseGapMs) {
      fistAt = null
      const was = grip
      grip = null
      // A fist that took a direction, or already gave its hold, is not a click.
      const still = !!was && !was.moved && !was.done && lastFistT - was.t >= o.grabTapMs
        && (!drag || (drag.by === 'fist' && drag.axis === null && !drag.spent))
      const before = gestures.length
      if (drag?.by === 'fist') missFist(drag, now, s.t, gestures, open)
      if (still && gestures.length === before) released = { ...was!, at: lastFistT }
    }
    if (released) {
      if (s.t - released.at > o.grabReleaseMs) released = null
      else if (open) {
        // Seen open again: a click when it is still where it closed.
        if (travelFrom(released, now) <= o.holdSlop) gestures.push({ kind: 'grabTap', x: released.sx, y: released.sy })
        released = null
      }
    }

    const held = updateHold(s, now, pinch || pinchHeld || !!drag)
    if (held) gestures.push(held)
    return { state: stateAt(), gestures }
  }

  return { push, reset }
}

