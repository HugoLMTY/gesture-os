// Ported from HomeSku's gestures.test.ts: the wall reader (state machine over hand samples). Every scenario is kept;
// the constants now come from DEFAULT_WALL (the `hands.wall` config section) and the reader is `createWallReader`.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DEFAULT_WALL } from '../src/hands/config.ts'
import { createWallReader, type GestureContext, type GestureState, type WallGesture } from '../src/hands/wall.ts'
import type { HandPose, HandSample } from '../src/hands/types.ts'

const W = DEFAULT_WALL
const ASPECT = W.aspect, ENGAGE_MS = W.engageMs, FLICK_MIN = W.flickMin, FLICK_MS = W.flickMs, GRAB_MS = W.grabMs, GRAB_STEP = W.grabStep
const HOLD_COOLDOWN_MS = W.holdCooldownMs, HOLD_DRAIN_MS = W.holdDrainMs, HEADING_MIN = W.headingMin, LOST_MS = W.lostMs
const PAGE_COMMIT = W.pageCommit, PAGE_TRAVEL = W.pageTravel, PINCH_HOLD_MS = W.pinchHoldMs, PINCH_MS = W.pinchMs
const POSE_GAP_MS = W.poseGapMs, REGAIN_MIN = W.regainMin, REGAIN_MS = W.regainMs, THUMBS_MS = W.thumbsMs, VICTORY_MS = W.victoryMs


const DT = 67 // 15 images par seconde
const SIZE = 0.1

interface Look { size?: number; pose?: HandPose; score?: number; pinch?: number; indexOut?: boolean }

/** Un peu de bruit déterministe, en fraction de la hauteur. */
const jitter = (i: number): number => Math.sin(i * 12.9898) * 0.0015

function hand(t: number, x: number, y: number, look: Look = {}, i = 0): HandSample {
  return {
    t, hand: true, x: x + jitter(i) / ASPECT, y: y + jitter(i + 7), size: look.size ?? SIZE, pose: look.pose ?? 'open', score: look.score ?? 0.9,
    pinch: look.pinch ?? 0.9, indexOut: look.indexOut ?? true,
  }
}
const none = (t: number): HandSample => ({ t, hand: false, x: 0, y: 0, size: 0, pose: 'other', score: 0, pinch: 1 })

/** Une main qui ne bouge pas de t0 (inclus) à t0 + dur (exclu). */
function still(t0: number, dur: number, x = 0.5, y = 0.5, look: Look = {}): HandSample[] {
  const out: HandSample[] = []
  for (let k = 0; k * DT < dur; k += 1) out.push(hand(t0 + k * DT, x, y, look, k))
  return out
}
/** Une main qui va de (x1, y1) à (x2, y2) en `dur` ms. */
function move(t0: number, dur: number, x1: number, y1: number, x2: number, y2: number, look: Look = {}): HandSample[] {
  const out: HandSample[] = []
  const n = Math.max(1, Math.round(dur / DT))
  for (let k = 0; k <= n; k += 1) out.push(hand(t0 + k * (dur / n), x1 + ((x2 - x1) * k) / n, y1 + ((y2 - y1) * k) / n, look, k))
  return out
}
const end = (s: HandSample[]): number => s[s.length - 1]!.t
const PINCH: Look = { pinch: 0.12 }
const FIST: Look = { pose: 'fist' }
const OPEN: Look = { pose: 'open' }
const THUMB: Look = { pose: 'thumbup', score: 0.95 }
const VICTORY: Look = { pose: 'victory', score: 0.95 }
/** Une course en x de `pages` tableaux pour une main de `SIZE` (en x de l'image : une taille de main est `SIZE / ASPECT`). */
const xFor = (pages: number): number => (pages * PAGE_TRAVEL * SIZE) / ASPECT
/** Une course en x de `n` tailles de main. */
const xHands = (n: number): number => (n * SIZE) / ASPECT

interface Run { gestures: { t: number; gesture: WallGesture }[]; states: { t: number; state: GestureState }[] }
function run(samples: HandSample[], context: GestureContext = {}, options = {}): Run {
  const reader = createWallReader(options)
  const result: Run = { gestures: [], states: [] }
  for (const s of samples) {
    const { state, gestures } = reader.push(s, context)
    result.states.push({ t: s.t, state })
    for (const gesture of gestures) result.gestures.push({ t: s.t, gesture })
  }
  return result
}
const kinds = (r: Run): string[] => r.gestures.map((g) => g.gesture.kind)
const lastState = (r: Run): GestureState => r.states[r.states.length - 1]!.state

/** Un poing tenu immobile jusqu'à la saisie (+ une marge), puis la main qui va de (x, y) à (x2, y2) poing serré en `dur` ms, puis la main qui s'ouvre et reste. */
function fistDrag(x: number, y: number, x2: number, y2: number, dur = 1500, release = true): HandSample[] {
  const grab = still(0, GRAB_MS + 3 * DT, x, y, FIST)
  const go = move(end(grab) + DT, dur, x, y, x2, y2, FIST)
  return release ? [...grab, ...go, ...still(end(go) + DT, 500, x2, y2, OPEN)] : [...grab, ...go]
}
/** La même chose pincée (sur une page sans widget, où le pincement tire la piste). */
function pinchDrag(x: number, y: number, x2: number, y2: number, dur = 1500, release = true): HandSample[] {
  const grab = still(0, PINCH_MS + 3 * DT, x, y, PINCH)
  const go = move(end(grab) + DT, dur, x, y, x2, y2, PINCH)
  return release ? [...grab, ...go, ...still(end(go) + DT, 500, x2, y2, OPEN)] : [...grab, ...go]
}
const PAGES: GestureContext = { pinchDrags: true, fist: false }

test('an open palm moving about or held, or a fist that keeps moving, does nothing at all', () => {
  const r = run([...still(0, 1500, 0.2, 0.5, OPEN), ...move(1500, 250, 0.2, 0.5, 0.8, 0.5, OPEN), ...move(1900, 250, 0.2, 0.2, 0.2, 0.8, FIST), ...move(2300, 250, 0.2, 0.8, 0.7, 0.2, FIST)])
  assert.equal(r.gestures.length, 0)
  assert.ok(r.states.every((s) => !s.state.drag && !s.state.hold))
})

// _ le poing serré tiré en haut ou en bas : le volume
const yGrab = (steps: number): number => steps * GRAB_STEP * SIZE
const volumeSteps = (r: Run): number => r.gestures.reduce((sum, g) => sum + (g.gesture.kind === 'volume' ? g.gesture.steps : 0), 0)

test('a fist held still grabs, and each GRAB_STEP up or down is one small volume step', () => {
  const grab = still(0, GRAB_MS + 3 * DT, 0.5, 0.5, FIST)
  const up = move(end(grab) + DT, 600, 0.5, 0.5, 0.5, 0.5 - yGrab(4.5), FIST)
  const r = run([...grab, ...up])
  assert.equal(r.states.find((s) => s.t === end(grab))!.state.drag?.by, 'fist')
  assert.equal(volumeSteps(r), 4)
  assert.ok(r.gestures.every((g) => g.gesture.kind === 'volume' && g.gesture.steps > 0))
  assert.ok(r.states.some((s) => s.state.drag?.axis === 'y'))
  const down = move(end(up) + DT, 600, 0.5, 0.5 - yGrab(4.5), 0.5, 0.5 + yGrab(2.2), FIST)
  assert.equal(volumeSteps(run([...grab, ...up, ...down])), -2)
})

test('a fist too short or moving does not grab; opening it lets go', () => {
  const short = run([...still(0, GRAB_MS - 2 * DT, 0.5, 0.5, FIST), ...move(GRAB_MS, 400, 0.5, 0.5, 0.5, 0.5 - yGrab(4), OPEN)])
  assert.equal(volumeSteps(short), 0)
  const grab = still(0, GRAB_MS + 3 * DT, 0.5, 0.5, FIST)
  const opened = run([...grab, ...still(end(grab) + DT, 400, 0.5, 0.5, OPEN), ...move(end(grab) + 500, 400, 0.5, 0.5, 0.5, 0.5 - yGrab(4), OPEN)])
  assert.equal(volumeSteps(opened), 0)
  assert.equal(lastState(opened).drag, null)
  // une main perdue plus longtemps que l'attente du poing lâche aussi
  const lost = run([...grab, none(end(grab) + LOST_MS + 50), none(end(grab) + REGAIN_MS + 100), ...move(end(grab) + REGAIN_MS + 150, 400, 0.5, 0.5, 0.5, 0.5 - yGrab(4), FIST)])
  assert.equal(volumeSteps(lost), 0)
  // pendant le volume, une main perdue arrête tout de suite (rien n'est attendu de côté)
  const up = move(end(grab) + DT, 600, 0.5, 0.5, 0.5, 0.5 - yGrab(2.5), FIST)
  const stopped = run([...grab, ...up, none(end(up) + DT), none(end(up) + 2 * DT), none(end(up) + 3 * DT)])
  assert.equal(volumeSteps(stopped), 2)
  assert.equal(lastState(stopped).drag, null)
})

test('a fist fills no hold and never pinches', () => {
  const r = run([...still(0, 2500, 0.5, 0.5, { pose: 'fist', pinch: 0.1 })])
  assert.ok(r.states.every((s) => !s.state.hold && !s.state.pinched))
  assert.equal(lastState(r).drag?.by, 'fist')
  assert.equal(r.gestures.length, 0)
  // un index replié seul ne pince pas non plus
  assert.equal(run(still(0, 2000, 0.5, 0.5, { pinch: 0.1, indexOut: false })).gestures.length, 0)
})

test('engagement needs a deliberate pose held for ENGAGE_MS, with a good score', () => {
  const brief = run([...still(0, ENGAGE_MS - 20, 0.5, 0.5, FIST), none(ENGAGE_MS), none(ENGAGE_MS + 100)])
  assert.ok(brief.states.every((s) => !s.state.engaged))
  for (const pose of ['fist', 'open', 'thumbup', 'victory'] as HandPose[]) {
    const r = run(still(0, ENGAGE_MS + 200, 0.5, 0.5, { pose }))
    const e = r.states.find((s) => s.state.engaged)!.t
    assert.ok(e >= ENGAGE_MS && e < ENGAGE_MS + DT * 2, pose)
  }
  for (const pose of ['point', 'other'] as HandPose[]) assert.ok(run(still(0, 2000, 0.5, 0.5, { pose })).states.every((s) => !s.state.engaged), pose)
  assert.ok(run(still(0, 2000, 0.5, 0.5, { score: 0.3 })).states.every((s) => !s.state.engaged))
})

// _ le poing serré tiré de côté : la piste des tableaux

test('a fist dragged slowly sideways pulls the pages live, and nothing leaves while it holds', () => {
  const r = run(fistDrag(0.5, 0.5, 0.5 + xFor(0.5), 0.5, 1500, false))
  const offsets = r.states.filter((s) => s.state.drag?.axis === 'x').map((s) => s.state.drag!.offset)
  assert.ok(offsets.length > 5)
  assert.ok(offsets.every((v, i) => i === 0 || v >= offsets[i - 1]! - 0.02))
  // l'axe est fixé après `AXIS_LOCK` : la piste part de là, sans sauter
  assert.ok(offsets[0]! < 0.05, `${offsets[0]}`)
  assert.ok(Math.abs(offsets[offsets.length - 1]! - 0.5) < 0.15, `${offsets[offsets.length - 1]}`)
  assert.equal(r.gestures.length, 0)
})

test('a slow fist drag opened past a third of a page changes page, towards the hand; short of it, the pages spring back', () => {
  const left = run(fistDrag(0.7, 0.5, 0.7 - xFor(0.6), 0.5, 2000))
  assert.deepEqual(left.gestures.map((g) => g.gesture), [{ kind: 'page', direction: 'next' }]) // la main à gauche pousse la piste à gauche : le suivant
  const right = run(fistDrag(0.3, 0.5, 0.3 + xFor(0.6), 0.5, 2000))
  assert.deepEqual(right.gestures.map((g) => g.gesture), [{ kind: 'page', direction: 'previous' }])
  assert.equal(lastState(right).drag, null)
  const short = run(fistDrag(0.5, 0.5, 0.5 + xFor(PAGE_COMMIT * 0.6), 0.5, 1500))
  assert.equal(short.gestures.length, 0)
  assert.equal(lastState(short).drag, null)
})

test('a quick sideways flick changes page at once, before the fist opens, and only once per grab', () => {
  const grab = still(0, GRAB_MS + 3 * DT, 0.6, 0.5, FIST)
  const flick = move(end(grab) + DT, 200, 0.6, 0.5, 0.6 - xHands(1.2), 0.5, FIST)
  const more = move(end(flick) + DT, 200, 0.6 - xHands(1.2), 0.5, 0.6 - xHands(3), 0.5, FIST)
  const r = run([...grab, ...flick, ...more, ...still(end(more) + DT, 500, 0.6 - xHands(3), 0.5, OPEN)])
  assert.deepEqual(r.gestures.map((g) => g.gesture), [{ kind: 'page', direction: 'next' }])
  assert.ok(r.gestures[0]!.t <= end(flick), `left at ${r.gestures[0]!.t}`)
  // la prise ne tient plus rien jusqu'à ce que le poing s'ouvre : plus de piste
  assert.ok(r.states.filter((s) => s.t > r.gestures[0]!.t).every((s) => s.state.drag === null))
  // vers la droite : le précédent
  const back = run([...grab, ...move(end(grab) + DT, 200, 0.6, 0.5, 0.6 + xHands(1.2), 0.5, FIST)])
  assert.deepEqual(back.gestures.map((g) => g.gesture), [{ kind: 'page', direction: 'previous' }])
})

test('a flick needs FLICK_MIN of travel: a fast jerk shorter than that does nothing', () => {
  const grab = still(0, GRAB_MS + 3 * DT, 0.5, 0.5, FIST)
  const jerk = move(end(grab) + DT, DT, 0.5, 0.5, 0.5 - xHands(FLICK_MIN * 0.7), 0.5, FIST)
  const r = run([...grab, ...jerk, ...still(end(jerk) + DT, 600, 0.5 - xHands(FLICK_MIN * 0.7), 0.5, FIST), ...still(end(jerk) + 700, 400, 0.5, 0.5, OPEN)])
  assert.equal(r.gestures.filter((g) => g.gesture.kind === 'page').length, 0)
})

test('the axis is locked at the first clear movement: a fast vertical move never changes page, a sideways drag that wanders changes no volume', () => {
  const grab = still(0, GRAB_MS + 3 * DT, 0.5, 0.5, FIST)
  const up = move(end(grab) + DT, 200, 0.5, 0.5, 0.5, 0.5 - yGrab(5), FIST)
  const side = move(end(up) + DT, 200, 0.5, 0.5 - yGrab(5), 0.5 - xHands(2), 0.5 - yGrab(5), FIST)
  const r = run([...grab, ...up, ...side])
  assert.equal(r.gestures.filter((g) => g.gesture.kind === 'page').length, 0)
  // d'abord de côté (l'axe x est fixé), puis la main monte : aucun cran de volume
  const first = fistDrag(0.5, 0.5, 0.5 + xHands(0.8), 0.5, 600, false)
  const then = move(end(first) + DT, 800, 0.5 + xHands(0.8), 0.5, 0.5 + xHands(1), 0.5 - yGrab(6), FIST)
  assert.equal(volumeSteps(run([...first, ...then])), 0)
})

// _ le poing perdu pendant la prise (MediaPipe perd le poing qui va vite)

/** Une prise de côté (x de 0.7, 0.3 taille de main vers la gauche), le poing qui s'arrête, puis rien : où et quand le poing a été vu en dernier. Arrêté, il n'allait nulle part quand on l'a perdu. */
function lostFist(): { a: HandSample[]; x: number; t: number } {
  const grab = still(0, GRAB_MS + 3 * DT, 0.7, 0.5, FIST)
  const go = move(end(grab) + DT, 200, 0.7, 0.5, 0.7 - xHands(0.3), 0.5, FIST)
  const stop = still(end(go) + DT, FLICK_MS + 2 * DT, 0.7 - xHands(0.3), 0.5, FIST)
  return { a: [...grab, ...go, ...stop], x: 0.7 - xHands(0.3), t: end(stop) }
}
const pages = (r: Run): string[] => r.gestures.filter((g) => g.gesture.kind === 'page').map((g) => (g.gesture as { direction: string }).direction)

test('a fist lost while dragging and seen again to the side changes page at once, then holds nothing until it opens', () => {
  const { a, x, t } = lostFist()
  const gap = [none(t + DT), none(t + 2 * DT), none(t + 3 * DT)]
  const back = still(t + 4 * DT, 400, x - xHands(REGAIN_MIN + 1), 0.5, FIST)
  const r = run([...a, ...gap, ...back, ...move(end(back) + DT, 400, x - xHands(REGAIN_MIN + 1), 0.5, 0.7, 0.5, FIST), ...still(end(back) + 500, 400, 0.7, 0.5, OPEN)])
  assert.deepEqual(pages(r), ['next'])
  assert.equal(r.gestures.find((g) => g.gesture.kind === 'page')!.t, t + 4 * DT)
  // le même vers la droite : le tableau d'avant
  const right = run([...a, ...gap, ...still(t + 4 * DT, 200, x + xHands(REGAIN_MIN + 0.5), 0.5, FIST)])
  assert.deepEqual(pages(right), ['previous'])
  // pendant l'attente, la piste reste où elle était
  const waiting = run([...a, ...gap])
  assert.ok(lastState(waiting).drag)
})

test('a fist lost and seen again nearby carries on: the grab goes on from there', () => {
  const { a, x, t } = lostFist()
  const back = move(t + 4 * DT, 800, x - xHands(0.3), 0.5, x - xFor(0.6), 0.5, FIST)
  const r = run([...a, none(t + DT), none(t + 2 * DT), none(t + 3 * DT), ...back])
  assert.equal(pages(r).length, 0)
  assert.ok(lastState(r).drag)
  const released = run([...a, none(t + DT), none(t + 2 * DT), none(t + 3 * DT), ...back, ...still(end(back) + DT, 400, x - xFor(0.6), 0.5, OPEN)])
  assert.deepEqual(pages(released), ['next'])
})

test('a blur seen to the side waits for the fist, then changes page when the wait is over', () => {
  const { a, x, t } = lostFist()
  const blur = move(t + DT, 300, x, 0.5, x - xHands(REGAIN_MIN + 1), 0.5, { pose: 'other' })
  const after = still(end(blur) + DT, 800, x - xHands(REGAIN_MIN + 1), 0.5, { pose: 'other' })
  const r = run([...a, ...blur, ...after])
  assert.deepEqual(pages(r), ['next'])
  const at = r.gestures.find((g) => g.gesture.kind === 'page')!.t
  assert.ok(at > t + REGAIN_MS && at <= t + REGAIN_MS + DT, `page at ${at - t} ms`)
  // une main ouverte nette de côté décide tout de suite
  const open = run([...a, ...move(t + DT, 200, x, 0.5, x - xHands(REGAIN_MIN + 1), 0.5, OPEN), ...still(t + 300, 600, x - xHands(REGAIN_MIN + 1), 0.5, OPEN)])
  assert.deepEqual(pages(open), ['next'])
  assert.ok(open.gestures[0]!.t < t + REGAIN_MS)
  // une main revue en bas (un bras qu'on baisse) n'est pas de côté : rien
  const down = run([...a, ...move(t + DT, 300, x, 0.5, x - xHands(0.5), 0.9, { pose: 'other' }), ...still(t + 400, 800, x - xHands(0.5), 0.9, { pose: 'other' })])
  assert.equal(pages(down).length, 0)
})

test('a fist lost while it was going sideways changes page that way at once, and seen again it changes nothing more', () => {
  const grab = still(0, GRAB_MS + 3 * DT, 0.7, 0.5, FIST)
  // de côté, sans être un coup vif (2 tailles de main par seconde), puis plus rien : MediaPipe l'a perdu en route
  const go = move(end(grab) + DT, 400, 0.7, 0.5, 0.7 - xHands(0.8), 0.5, FIST)
  const gone = [none(end(go) + DT), none(end(go) + 2 * DT), none(end(go) + 3 * DT), none(end(go) + 4 * DT)]
  const r = run([...grab, ...go, ...gone])
  assert.deepEqual(pages(r), ['next'])
  assert.ok(r.gestures[0]!.t <= end(go) + POSE_GAP_MS + DT, `page at ${r.gestures[0]!.t - end(go)} ms`)
  assert.equal(lastState(r).drag, null)
  // vers la droite, perdu dans un flou (une autre pose) : le tableau d'avant
  const right = move(end(grab) + DT, 400, 0.3, 0.5, 0.3 + xHands(0.8), 0.5, FIST)
  const grabRight = still(0, GRAB_MS + 3 * DT, 0.3, 0.5, FIST)
  const blur = still(end(right) + DT, 300, 0.3 + xHands(1.6), 0.5, { pose: 'other' })
  assert.deepEqual(pages(run([...grabRight, ...right, ...blur])), ['previous'])
  // le poing revu plus loin du même côté ne change pas de tableau une seconde fois
  const back = move(end(gone) + DT, 400, 0.7 - xHands(2), 0.5, 0.7 - xHands(3), 0.5, FIST)
  assert.deepEqual(pages(run([...grab, ...go, ...gone, ...back, ...still(end(back) + DT, 400, 0.7 - xHands(3), 0.5, OPEN)])), ['next'])
  // trop lent, ou en bas plus que de côté : pas de sens, la piste attend le poing comme avant
  const slow = move(end(grab) + DT, 400, 0.7, 0.5, 0.7 - xHands(HEADING_MIN * 0.8), 0.5, FIST)
  assert.equal(pages(run([...grab, ...slow, none(end(slow) + DT), none(end(slow) + 2 * DT), none(end(slow) + 3 * DT)])).length, 0)
  const low = move(end(grab) + DT, 400, 0.7, 0.5, 0.7 - xHands(0.5), 0.5 + 0.8 * SIZE, FIST)
  assert.equal(pages(run([...grab, ...low, none(end(low) + DT), none(end(low) + 2 * DT), none(end(low) + 3 * DT)])).length, 0)
})

test('a fist lost with no hand seen again is a release: past the commit the page changes, short of it the pages spring back', () => {
  // le poing s'arrête avant d'être perdu : il n'allait nulle part, c'est la course faite qui compte
  const drag = fistDrag(0.7, 0.5, 0.7 - xFor(0.9), 0.5, 2500, false)
  const far = [...drag, ...still(end(drag) + DT, FLICK_MS + 2 * DT, 0.7 - xFor(0.9), 0.5, FIST)]
  const gone = (a: HandSample[]): HandSample[] => Array.from({ length: Math.ceil((REGAIN_MS + 300) / DT) }, (_, k) => none(end(a) + (k + 1) * DT))
  const r = run([...far, ...gone(far)])
  assert.deepEqual(pages(r), ['next'])
  assert.ok(r.gestures[0]!.t > end(far) + REGAIN_MS)
  assert.equal(lastState(r).drag, null)
  const short = fistDrag(0.7, 0.5, 0.7 - xFor(PAGE_COMMIT / 2), 0.5, 1500, false)
  const s2 = run([...short, ...gone(short)])
  assert.equal(s2.gestures.length, 0)
  assert.equal(lastState(s2).drag, null)
  // un instant sans main ne lâche pas
  const blink = run([...far, none(end(far) + DT), ...still(end(far) + 2 * DT, 300, 0.7 - xFor(0.9), 0.5, FIST)])
  assert.ok(lastState(blink).drag)
  assert.equal(blink.gestures.length, 0)
})

test('where the page reads the fist itself, the fist grabs nothing, and a grab in progress is cancelled', () => {
  const r = run(fistDrag(0.7, 0.5, 0.7 - xFor(0.7), 0.5, 2000), { fist: false })
  assert.equal(r.gestures.length, 0)
  assert.ok(r.states.every((s) => !s.state.drag))
  const reader = createWallReader()
  const a = fistDrag(0.7, 0.5, 0.7 - xFor(0.7), 0.5, 2000, false)
  for (const s of a) reader.push(s)
  const out = reader.push(hand(end(a) + DT, 0.7 - xFor(0.7), 0.5, FIST), { fist: false })
  assert.equal(out.state.drag, null)
  assert.equal(reader.push(hand(end(a) + 2 * DT, 0.7 - xFor(0.7), 0.5, OPEN)).gestures.length, 0)
})

// _ le pincement : un geste à la place de la main

test('a quick pinch is a tap where it was taken, given when the fingers open, once per pinch', () => {
  const press = still(0, PINCH_MS + 3 * DT, 0.3, 0.6, PINCH)
  const r = run([...press, ...still(end(press) + DT, 500, 0.32, 0.6, OPEN)])
  assert.equal(kinds(r).join(), 'pinch')
  const g = r.gestures[0]!
  assert.ok(g.t > end(press) + POSE_GAP_MS && g.t <= end(press) + POSE_GAP_MS + 2 * DT, `at ${g.t}`)
  assert.ok(g.gesture.kind === 'pinch' && Math.abs(g.gesture.x - 0.3) < 0.01 && Math.abs(g.gesture.y - 0.6) < 0.01)
  assert.equal(r.states.find((s) => s.t === end(press))!.state.pinched, true)
  assert.equal(lastState(r).pinched, false)
  assert.ok(r.states.every((s) => !s.state.drag))
  const twice = run([...still(0, 400, 0.3, 0.6, PINCH), ...still(400, 400, 0.3, 0.6, OPEN), ...still(800, 400, 0.6, 0.4, PINCH), ...still(1200, 400, 0.6, 0.4, OPEN)])
  assert.deepEqual(twice.gestures.map((x) => x.gesture.kind), ['pinch', 'pinch'])
  // un doigt qui tremble entre les deux seuils ne relâche pas
  const shaky = run([...still(0, 300, 0.3, 0.6, PINCH), ...still(300, 200, 0.3, 0.6, { pinch: 0.4 }), ...still(500, 400, 0.3, 0.6, OPEN)])
  assert.deepEqual(kinds(shaky), ['pinch'])
})

test('a pinch held PINCH_HOLD_MS is a long press, once, and nothing when it opens', () => {
  const r = run([...still(0, PINCH_MS + PINCH_HOLD_MS + 600, 0.3, 0.6, PINCH), ...still(PINCH_MS + PINCH_HOLD_MS + 700, 500, 0.3, 0.6, OPEN)])
  assert.equal(kinds(r).join(), 'pinchHold')
  const g = r.gestures[0]!
  assert.ok(g.t >= PINCH_MS + PINCH_HOLD_MS && g.t < PINCH_MS + PINCH_HOLD_MS + 2 * DT, `at ${g.t}`)
  assert.ok(g.gesture.kind === 'pinchHold' && Math.abs(g.gesture.x - 0.3) < 0.01)
  // l'anneau se remplit pendant l'appui, puis disparaît
  const filling = r.states.filter((s) => s.state.pinchHold > 0).map((s) => s.state.pinchHold)
  assert.ok(filling.length > 4 && filling.every((v, i) => i === 0 || v >= filling[i - 1]!))
  assert.equal(r.states.find((s) => s.t > g.t)!.state.pinchHold, 0)
})

test('a pinch too short, moving, lost, or made by a fist presses nothing', () => {
  assert.equal(run([...still(0, PINCH_MS - 20, 0.5, 0.5, PINCH), ...still(PINCH_MS, 600, 0.5, 0.5, OPEN)]).gestures.length, 0)
  assert.equal(run(move(0, 600, 0.2, 0.5, 0.8, 0.5, PINCH)).gestures.length, 0)
  // pris, puis la main part en pinçant : ni appui court ni appui long
  const taken = still(0, PINCH_MS + 2 * DT, 0.3, 0.5, PINCH)
  const away = move(end(taken) + DT, 900, 0.3, 0.5, 0.3 + xHands(3), 0.5, PINCH)
  assert.equal(run([...taken, ...away, ...still(end(away) + DT, 400, 0.3 + xHands(3), 0.5, OPEN)]).gestures.length, 0)
  // pris, puis la main perdue
  assert.equal(run([...taken, none(end(taken) + DT), none(end(taken) + 3 * DT), none(end(taken) + 5 * DT), ...still(end(taken) + 6 * DT, 400, 0.3, 0.5, OPEN)]).gestures.length, 0)
  assert.equal(run(still(0, 2000, 0.5, 0.5, { pose: 'fist', pinch: 0.1, indexOut: false })).gestures.filter((g) => g.gesture.kind.startsWith('pinch')).length, 0)
  assert.equal(run(still(0, 2000, 0.5, 0.5, { pinch: 0.1, indexOut: false })).gestures.length, 0)
})

test('on a page without widgets the pinch pulls the pages instead: slow and released, or flicked', () => {
  const slow = run(pinchDrag(0.7, 0.5, 0.7 - xFor(0.6), 0.5, 2000), PAGES)
  assert.deepEqual(slow.gestures.map((g) => g.gesture), [{ kind: 'page', direction: 'next' }])
  assert.ok(slow.states.some((s) => s.state.drag?.by === 'pinch' && s.state.drag.axis === 'x'))
  const flick = run(pinchDrag(0.4, 0.5, 0.4 + xHands(1.2), 0.5, 200, false), PAGES)
  assert.deepEqual(flick.gestures.map((g) => g.gesture), [{ kind: 'page', direction: 'previous' }])
  // en haut ou en bas, le pincement ne règle rien
  const up = run(pinchDrag(0.5, 0.7, 0.5, 0.3, 800), PAGES)
  assert.equal(up.gestures.length, 0)
  // une main perdue annule
  const a = pinchDrag(0.6, 0.5, 0.6 - xFor(0.9), 0.5, 2500, false)
  assert.equal(run([...a, none(end(a) + DT), none(end(a) + 3 * DT), none(end(a) + 5 * DT)], PAGES).gestures.length, 0)
  // et là, pas d'appui
  assert.equal(run([...still(0, 1500, 0.3, 0.6, PINCH), ...still(1500, 400, 0.3, 0.6, OPEN)], PAGES).gestures.length, 0)
  assert.ok(run(still(0, 1500, 0.3, 0.6, PINCH), PAGES).states.every((s) => s.state.pinchHold === 0))
})

// _ pouce levé et V tenus

test('thumbs up held still fires once, and the lights are not asked again until the pose changes', () => {
  const r = run(still(0, THUMBS_MS * 2 + 500, 0.5, 0.5, THUMB))
  assert.deepEqual(kinds(r), ['thumbsUp'])
  const at = r.gestures[0]!.t
  assert.ok(at >= THUMBS_MS && at < THUMBS_MS + 3 * DT, `fired at ${at}`)
  // l'anneau se remplit avant
  const mid = r.states.find((s) => s.t > THUMBS_MS / 2)!
  assert.equal(mid.state.hold?.kind, 'thumbsUp')
  assert.ok(mid.state.hold.progress > 0.3 && mid.state.hold.progress < 0.8)
})

test('victory held still fires once', () => {
  const r = run(still(0, VICTORY_MS * 2, 0.5, 0.5, VICTORY))
  assert.deepEqual(kinds(r), ['victory'])
})

test('a hold needs the hand still, a good MediaPipe score, and a pose that stays', () => {
  const drifting = run(move(0, THUMBS_MS * 2, 0.2, 0.5, 0.8, 0.5, THUMB))
  assert.equal(drifting.gestures.length, 0)
  assert.equal(run(still(0, THUMBS_MS * 2, 0.5, 0.5, { pose: 'thumbup', score: 0.6 })).gestures.length, 0)
  assert.equal(run(still(0, THUMBS_MS * 2, 0.5, 0.5, { pose: 'victory', score: 0.6 })).gestures.length, 0)
  const brief = run([...still(0, THUMBS_MS - 200, 0.5, 0.5, THUMB), ...still(THUMBS_MS - 200, 800, 0.5, 0.5, OPEN)])
  assert.equal(brief.gestures.length, 0)
  // un échantillon douteux au milieu ne coupe pas la pause, ni ne la retarde
  const noisy = still(0, THUMBS_MS + 500, 0.5, 0.5, THUMB)
  noisy[3] = { ...noisy[3]!, pose: 'other', score: 0.2 }
  const n = run(noisy)
  assert.deepEqual(kinds(n), ['thumbsUp'])
  assert.ok(n.gestures[0]!.t < THUMBS_MS + 3 * DT)
})

test('a hold that loses its pose goes back smoothly instead of dropping, and takes up from where it is', () => {
  const fill = still(0, 600, 0.5, 0.5, THUMB)
  const gap = still(end(fill) + DT, 400, 0.5, 0.5, { pose: 'other', score: 0.4 })
  const again = still(end(gap) + DT, THUMBS_MS, 0.5, 0.5, THUMB)
  const r = run([...fill, ...gap, ...again])
  // pendant le trou, l'anneau reste et redescend sans à-coup
  const during = r.states.filter((s) => s.t > end(fill) && s.t <= end(gap)).map((s) => s.state.hold?.progress)
  assert.ok(during.every((p) => p !== undefined && p > 0), `${during.join()}`)
  assert.ok(during.every((p, i) => i === 0 || p! <= during[i - 1]! + 1e-9))
  assert.ok(during[0]! - during[during.length - 1]! < 400 / HOLD_DRAIN_MS + 0.01)
  // la pose revient : il repart de là, et aboutit bien avant une pause neuve
  assert.deepEqual(kinds(r), ['thumbsUp'])
  assert.ok(r.gestures[0]!.t < end(gap) + THUMBS_MS * 0.8, `fired at ${r.gestures[0]!.t}`)
})

test('a hold whose pose stays away drains to zero, then disappears', () => {
  const fill = still(0, 500, 0.5, 0.5, THUMB)
  const away = still(end(fill) + DT, 1200, 0.5, 0.5, OPEN)
  const r = run([...fill, ...away])
  const gone = r.states.find((s) => s.t > end(fill) && s.state.hold === null)!.t
  const expected = end(fill) + POSE_GAP_MS + 500 * (HOLD_DRAIN_MS / THUMBS_MS)
  assert.ok(Math.abs(gone - expected) < 3 * DT, `gone at ${gone}, expected about ${expected}`)
  assert.equal(r.gestures.length, 0)
})

test('after a hold fires nothing else fills for HOLD_COOLDOWN_MS', () => {
  const a = still(0, THUMBS_MS + 300, 0.5, 0.5, THUMB)
  const t1 = end(a)
  // la main passe au V juste après : rien ne se remplit pendant le repos
  const b = still(t1 + DT, 1500, 0.5, 0.5, VICTORY)
  const r = run([...a, ...b])
  assert.deepEqual(kinds(r), ['thumbsUp'])
  assert.ok(r.states.filter((s) => s.t > t1 && s.t < HOLD_COOLDOWN_MS).every((s) => s.state.hold === null))
  // le V tenu jusqu'à la fin du repos puis son temps : il part
  const long = run([...a, ...still(t1 + DT, HOLD_COOLDOWN_MS + VICTORY_MS + 600, 0.5, 0.5, VICTORY)])
  assert.deepEqual(kinds(long), ['thumbsUp', 'victory'])
  assert.ok(long.gestures[1]!.t >= HOLD_COOLDOWN_MS)
  // le même pouce levé gardé sans interruption ne repart pas après le repos, même s'il manque quelques images
  const kept = still(0, HOLD_COOLDOWN_MS + THUMBS_MS * 3, 0.5, 0.5, THUMB)
  for (const i of [30, 31, 32, 60, 61]) kept[i] = { ...kept[i]!, pose: 'other', score: 0.3 }
  assert.deepEqual(kinds(run(kept)), ['thumbsUp'])
  // changer de pose puis revenir après le repos refait partir
  const again = [...a, ...still(t1 + DT, 400, 0.5, 0.5, OPEN), ...still(t1 + DT + 400, HOLD_COOLDOWN_MS, 0.5, 0.5, OPEN)]
  const last = end(again)
  assert.deepEqual(kinds(run([...again, ...still(last + DT, THUMBS_MS + 400, 0.5, 0.5, THUMB)])), ['thumbsUp', 'thumbsUp'])
})

test('a pinching hand fills no hold', () => {
  const r = run(still(0, 2500, 0.5, 0.5, { pose: 'thumbup', score: 0.95, pinch: 0.1 }))
  assert.equal(r.gestures.filter((g) => g.gesture.kind === 'thumbsUp' || g.gesture.kind === 'victory').length, 0)
})

test('the second hand changes nothing', () => {
  const base = fistDrag(0.7, 0.5, 0.7 - xFor(0.6), 0.5, 2000)
  const other = { x: 0.2, y: 0.4, size: 0.1, pose: 'fist' as HandPose, score: 0.9, pinch: 0.1 }
  const withOther = base.map((s) => ({ ...s, other }))
  assert.deepEqual(run(withOther).gestures.map((g) => g.gesture), run(base).gestures.map((g) => g.gesture))
  assert.deepEqual(kinds(run(base)), ['page'])
  const holds = still(0, THUMBS_MS + 500, 0.5, 0.5, THUMB).map((s) => ({ ...s, other }))
  assert.deepEqual(kinds(run(holds)), ['thumbsUp'])
  assert.deepEqual(lastState(run(withOther)).other, { x: 0.2, y: 0.4, pose: 'fist' })
})

test('a long gap in the samples (a sleeping tab) is like a lost hand', () => {
  const a = fistDrag(0.7, 0.5, 0.7 - xFor(0.8), 0.5, 2500, false)
  const r = run([...a, ...still(end(a) + LOST_MS + 1000, 300, 0.5, 0.5, OPEN)])
  assert.equal(r.gestures.length, 0)
  assert.equal(lastState(r).drag, null)
})

// _ the fist as a click: closed and opened in place (grabTap), held still (grabHold), and both hands (fists)

const GRAB_HOLD_MS = W.grabHoldMs, GRAB_OPEN_MS = W.grabOpenMs, GRAB_RELEASE_MS = W.grabReleaseMs, GRAB_TAP_MS = W.grabTapMs, FISTS_MS = W.fistsMs

/** An open hand at (x, y), the same hand closed for `ms`, then open again at (x2, y2). */
function fistTap(ms: number, x = 0.5, y = 0.5, x2 = x, y2 = y): HandSample[] {
  const open = still(0, 400, x, y, OPEN)
  const fist = still(end(open) + DT, ms, x, y, FIST)
  return [...open, ...fist, ...still(end(fist) + DT, 500, x2, y2, OPEN)]
}
/** The same samples with a second hand at (x, y) in `pose`. */
const withOther = (samples: HandSample[], x: number, y: number, pose: HandPose, score = 0.9): HandSample[] =>
  samples.map((s) => ({ ...s, other: { x, y, size: SIZE, pose, score, pinch: 0.9 } }))

test('an open hand that closes and opens again in place is a click where it closed', () => {
  const quick = run(fistTap(200))
  assert.deepEqual(kinds(quick), ['grabTap'])
  const g = quick.gestures[0]!.gesture as { x: number; y: number }
  assert.ok(Math.abs(g.x - 0.5) < 0.01 && Math.abs(g.y - 0.5) < 0.01)
  assert.ok(GRAB_TAP_MS < 200 && 200 < GRAB_MS)
  // a fist that had the time to grab, opened before its hold, is a click too: the grab ends and nothing is dragged
  const slow = run(fistTap(GRAB_MS + 300))
  assert.deepEqual(kinds(slow), ['grabTap'])
  assert.equal(lastState(slow).drag, null)
  // a pose read as a fist for one image is nothing
  assert.deepEqual(kinds(run(fistTap(DT))), [])
  // twice in a row: two clicks
  const twice = fistTap(200)
  const again = fistTap(200).slice(6).map((s) => ({ ...s, t: s.t - 400 + end(twice) }))
  assert.deepEqual(kinds(run([...twice, ...again])), ['grabTap', 'grabTap'])
})

test('a fist is a click only as an engaged open hand that closed, stayed in place and was seen open again there', () => {
  // a hand that comes into view already closed
  const closed = still(0, 200, 0.5, 0.5, FIST)
  assert.deepEqual(kinds(run([...closed, ...still(end(closed) + DT, 500, 0.5, 0.5, OPEN)])), [])
  // open, then at rest for a while, then closed: it did not just close
  const idle = [...still(0, 400, 0.5, 0.5, OPEN), ...still(400 + DT, GRAB_OPEN_MS + 300, 0.5, 0.5, { pose: 'other' })]
  const late = still(end(idle) + DT, 200, 0.5, 0.5, FIST)
  assert.deepEqual(kinds(run([...idle, ...late, ...still(end(late) + DT, 500, 0.5, 0.5, OPEN)])), [])
  // open for an instant only: the hand was not followed yet
  const flash = still(0, 2 * DT, 0.5, 0.5, OPEN)
  const blink = still(end(flash) + DT, 200, 0.5, 0.5, FIST)
  assert.ok(end(blink) < ENGAGE_MS && end(blink) - blink[0]!.t >= GRAB_TAP_MS)
  assert.deepEqual(kinds(run([...flash, ...blink, ...still(end(blink) + DT, 500, 0.5, 0.5, OPEN)])), [])
  // the fist moved away before it opened
  const open = still(0, 400, 0.5, 0.5, OPEN)
  const go = move(end(open) + DT, 250, 0.5, 0.5, 0.5 + xHands(1.5), 0.5, FIST)
  assert.deepEqual(kinds(run([...open, ...go, ...still(end(go) + DT, 500, 0.5 + xHands(1.5), 0.5, OPEN)])), [])
  // it went away and came back before it opened: a drag given up, not a click
  const out = move(end(open) + DT, 200, 0.5, 0.5, 0.5 + xHands(1.5), 0.5, FIST)
  const back = move(end(out) + DT, 200, 0.5 + xHands(1.5), 0.5, 0.5, 0.5, FIST)
  assert.deepEqual(kinds(run([...open, ...out, ...back, ...still(end(back) + DT, 500, 0.5, 0.5, OPEN)])), [])
  // it opened somewhere else
  assert.deepEqual(kinds(run(fistTap(200, 0.5, 0.5, 0.5 + xHands(1.5), 0.5))), [])
  // not seen open again in time: another pose first, or the hand gone
  const fist = [...open, ...still(end(open) + DT, 200, 0.5, 0.5, FIST)]
  const other = still(end(fist) + DT, GRAB_RELEASE_MS + 400, 0.5, 0.5, { pose: 'other' })
  assert.deepEqual(kinds(run([...fist, ...other, ...still(end(other) + DT, 300, 0.5, 0.5, OPEN)])), [])
  assert.deepEqual(kinds(run([...fist, none(end(fist) + DT), none(end(fist) + 300), none(end(fist) + 600)])), [])
  // into a thumbs-up: the thumb's own hold, no click
  assert.deepEqual(kinds(run([...fist, ...still(end(fist) + DT, THUMBS_MS + 600, 0.5, 0.5, THUMB)])), ['thumbsUp'])
  // on a page that keeps the fist for itself, nothing
  assert.deepEqual(kinds(run(fistTap(200), { fist: false })), [])
  // `grabOpenMs: 0` watches any fist, once the hand is followed
  const any = still(0, ENGAGE_MS + 300, 0.5, 0.5, FIST)
  assert.deepEqual(kinds(run([...any, ...still(end(any) + DT, 500, 0.5, 0.5, OPEN)], {}, { grabOpenMs: 0 })), ['grabTap'])
})

test('a fist held still after it grabbed is a grabHold, once, and that fist then drags nothing', () => {
  const open = still(0, 400, 0.5, 0.5, OPEN)
  const t0 = end(open) + DT
  const fist = still(t0, GRAB_MS + GRAB_HOLD_MS + 600, 0.5, 0.5, FIST)
  const r = run([...open, ...fist])
  assert.deepEqual(kinds(r), ['grabHold'])
  const g = r.gestures[0]!.gesture as { x: number; y: number }
  assert.ok(Math.abs(g.x - 0.5) < 0.01 && Math.abs(g.y - 0.5) < 0.01)
  const at = r.gestures[0]!.t - t0
  assert.ok(at >= GRAB_MS + GRAB_HOLD_MS && at < GRAB_MS + GRAB_HOLD_MS + 3 * DT, `${at}`)
  // the ring fills from the grab to the hold, then it is gone with the drag
  const ring = r.states.filter((s) => s.t >= t0 && s.t < r.gestures[0]!.t).map((s) => s.state.grabHold)
  assert.ok(ring.every((v, i) => i === 0 || v >= ring[i - 1]!))
  assert.ok(ring[0] === 0 && ring[ring.length - 1]! > 0.8, ring.join())
  assert.equal(lastState(r).grabHold, 0)
  assert.equal(lastState(r).drag, null)
  // dragged after its hold, then opened: no page, no volume, no click
  const side = move(end(fist) + DT, 1500, 0.5, 0.5, 0.5 + xFor(0.6), 0.5, FIST)
  assert.deepEqual(kinds(run([...open, ...fist, ...side, ...still(end(side) + DT, 500, 0.5 + xFor(0.6), 0.5, OPEN)])), ['grabHold'])
  const up = move(end(fist) + DT, 600, 0.5, 0.5, 0.5, 0.5 - yGrab(4), FIST)
  assert.deepEqual(kinds(run([...open, ...fist, ...up])), ['grabHold'])
  // a fist that came into view closed never holds: it only grabs
  assert.deepEqual(kinds(run(still(0, GRAB_MS + GRAB_HOLD_MS + 600, 0.5, 0.5, FIST))), [])
})

test('a fist that moves off before its hold drags as before, with no click', () => {
  const open = still(0, 400, 0.7, 0.5, OPEN)
  const grab = still(end(open) + DT, GRAB_MS + 3 * DT, 0.7, 0.5, FIST)
  const go = move(end(grab) + DT, 2000, 0.7, 0.5, 0.7 - xFor(0.6), 0.5, FIST)
  const r = run([...open, ...grab, ...go, ...still(end(go) + DT, 500, 0.7 - xFor(0.6), 0.5, OPEN)])
  assert.deepEqual(r.gestures.map((g) => g.gesture), [{ kind: 'page', direction: 'next' }])
  assert.ok(r.states.every((s) => s.state.grabHold < 1))
  // up: the volume, as before
  const up = move(end(grab) + DT, 600, 0.7, 0.5, 0.7, 0.5 - yGrab(4.5), FIST)
  const v = run([...open, ...grab, ...up, ...still(end(up) + DT, 500, 0.7, 0.5 - yGrab(4.5), OPEN)])
  assert.equal(volumeSteps(v), 4)
  assert.ok(kinds(v).every((k) => k === 'volume'))
})

test('two open hands that close and hold still are a fists hold, once; a single fist does nothing meanwhile', () => {
  const open = withOther(still(0, 400, 0.6, 0.5, OPEN), 0.4, 0.5, 'open')
  const both = withOther(still(end(open) + DT, FISTS_MS + 600, 0.6, 0.5, FIST), 0.4, 0.5, 'fist')
  const r = run([...open, ...both])
  assert.deepEqual(kinds(r), ['fists'])
  assert.ok(r.gestures[0]!.t - both[0]!.t >= FISTS_MS)
  assert.ok(r.states.some((s) => s.state.hold?.kind === 'fists' && s.state.hold.progress > 0.5))
  assert.ok(r.states.every((s) => s.state.drag === null && s.state.grabHold === 0))
  // one hand opens, the other fist stays closed and still: no click and no hold of its own
  const tail = withOther(still(end(both) + DT, GRAB_MS + GRAB_HOLD_MS + 600, 0.6, 0.5, FIST), 0.4, 0.5, 'open')
  assert.deepEqual(kinds(run([...open, ...both, ...tail, ...still(end(tail) + DT, 500, 0.6, 0.5, OPEN)])), ['fists'])
  // the second hand closes a little later: the grab the first one had taken is let go
  const first = withOther(still(end(open) + DT, GRAB_MS + 200, 0.6, 0.5, FIST), 0.4, 0.5, 'open')
  const then = withOther(still(end(first) + DT, FISTS_MS + 400, 0.6, 0.5, FIST), 0.4, 0.5, 'fist')
  const late = run([...open, ...first, ...then])
  assert.deepEqual(kinds(late), ['fists'])
  assert.equal(lastState(late).drag, null)
  // while a fist drags the pages, a second fist changes nothing
  const grab = withOther(still(end(open) + DT, GRAB_MS + 3 * DT, 0.6, 0.5, FIST), 0.4, 0.5, 'open')
  const go = withOther(move(end(grab) + DT, 2500, 0.6, 0.5, 0.6 - xFor(0.6), 0.5, FIST), 0.4, 0.5, 'fist')
  assert.deepEqual(kinds(run([...open, ...grab, ...go.slice(0, 8).map((s) => ({ ...s, other: { ...s.other!, pose: 'open' as HandPose } })), ...go.slice(8), ...still(end(go) + DT, 500, 0.6 - xFor(0.6), 0.5, OPEN)])), ['page'])
})

test('two fists are a hold only when both closed from open hands, surely, and where the fist is not kept by the page', () => {
  const open = still(0, 400, 0.6, 0.5, OPEN)
  const fist = still(end(open) + DT, FISTS_MS + 1500, 0.6, 0.5, FIST)
  // a second hand at rest, closed from the start: the main fist is alone, and gives its own hold
  assert.deepEqual(kinds(run(withOther([...open, ...fist], 0.4, 0.8, 'fist'))), ['grabHold'])
  // both closed, but the second one read with little confidence: no hold of both, and no click either
  assert.deepEqual(kinds(run([...withOther(open, 0.4, 0.5, 'open'), ...withOther(fist, 0.4, 0.5, 'fist', 0.6)])), [])
  // both hands came into view already closed
  assert.deepEqual(kinds(run(withOther(still(0, FISTS_MS + 1500, 0.6, 0.5, FIST), 0.4, 0.5, 'fist'))), [])
  // a page that keeps the fist
  assert.deepEqual(kinds(run([...withOther(open, 0.4, 0.5, 'open'), ...withOther(fist, 0.4, 0.5, 'fist')], { fist: false })), [])
  // `grabOpenMs: 0`: any two sure fists
  assert.deepEqual(kinds(run(withOther(still(0, FISTS_MS + 600, 0.6, 0.5, FIST), 0.4, 0.5, 'fist'), {}, { grabOpenMs: 0 })), ['fists'])
  // the thumbs-up and the V are not disturbed by a second fist
  assert.deepEqual(kinds(run(withOther(still(0, THUMBS_MS + 500, 0.5, 0.5, THUMB), 0.2, 0.4, 'fist'))), ['thumbsUp'])
})
