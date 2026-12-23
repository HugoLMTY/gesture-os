// Tunables of the hands layer (`hands` in gesture-os.config.json). Same rules as the core resolveConfig: defaults < app json
// < user settings, never throws, invalid values are ignored (the previous layer wins). Every threshold of the pose
// classifier and of the two recognizers is here: they were guesses, to be tuned in front of the screen.
import type { Dominant } from './types.ts'

/** The shared pose classifier (`classifyHand`). Ratios are wrist-to-tip over wrist-to-PIP of a finger, sizes are in hand sizes. */
export interface PoseConfig {
  extended: number      // 1.25: a finger whose ratio is at least this is out (an extended finger gives 1.5 to 1.9)
  folded: number        // 1.05: at most this is folded (folded gives 0.6 to 0.95); between the two it is undecided
  indexOut: number      // 0.95: the index counts as not folded above this (a pinching index is curved, so lower than `folded`)
  marginFull: number    // 0.3: how far past its threshold the least clear finger must be for a score of 1 (at the threshold: 0.4)
  thumbOut: number      // 0.6: the thumb tip this far (hand sizes) from the index knuckle is out
  thumbUp: number       // 0.35: ... and this far above the index knuckle: thumbs-up
  pinchOn: number       // 0.3: thumb tip to index tip over hand size under this: pinch
  pinchOthers: number   // 1.05: a pinch ("OK") also needs the three other fingers at least this out (0: not required)
  minScore: number      // 0.5: below it a pose is not trusted by the roles and the held poses
  categoryScore: number // 0.5: a GestureRecognizer category below this does not override the fingers (fist)
}

/** Held poses and pose-enter events of the always-on poses recognizer. */
export interface HoldConfig {
  poseMs: number        // 120: a pose must stay this long before `<role>:<pose>` is emitted (one noisy frame is not a pose)
  holdMs: number        // 1000: a pose held still this long emits `<role>:<pose>Hold`, once
  holdSlop: number      // 0.5: travel tolerated during a hold, in hand sizes
  gapMs: number         // 150: a pose missing for up to this long does not restart a hold
}

/** The Teardown view recognizer. Distances in image heights, angles in degrees unless said. */
export interface ViewConfig {
  pinchIn: number       // 0.3: thumb-index gap under this share of the palm pinches; released above `pinchOut` (hysteresis)
  pinchOut: number      // 0.45
  pinchOpen: number     // 1.1: the other three fingers out (tip farther than the middle joint x this) to start a pinch
  pinchKeep: number     // 0.95: ... and to keep it (a finger relaxing a little does not release; folded does)
  firm: number          // 0.36: a pinch tighter than this drives the view; looser, the gesture disengages
  dead: number          // 0.015: dead zone at the start of a gesture: pinching without moving does not rotate
  accelSlow: number     // 0.15: below this speed (image heights a second) each step counts `accelLo` times
  accelFast: number     // 1.5: above it `accelHi` times; a smooth curve between
  accelLo: number       // 0.9
  accelHi: number       // 2.5
  curl: number          // 1: fist: each tip closer to the wrist than its knuckle x this
  pinchFrames: number   // 2: frames in a row before a pinch (or a fist) is believed
  openFrames: number    // 3: ... before a hand is open
  grace: number         // 300: a lost hand keeps its gesture this long (ms)
  graceHeld: number     // 600: ... during a grab or an open pair
  findFar: number       // 1: a lost hand is looked for up to this far (image heights); a tracked one up to 0.5
  maxSpeed: number      // 4: faster than this (image heights a second) a step is a tracker glitch, not a gesture
  thumbOut: number      // 0.6: L: the thumb tip this far from the index knuckle (palm sizes)
  up: number            // 40: a finger is up under this angle to the palm
  down: number          // 75: ... down over this
  folded: number        // 60: ring and little finger are folded over this
  aimFrames: number     // 3: frames to aim (the L held), to count
  clickFrames: number   // 2: frames with the index lowered for a click
  aimLeave: number      // 6: frames without an L before the finder is left
  crookMin: number      // 35: C hand: fingers curved on themselves by at least this to enter
  crookKeep: number     // 25: ... to stay
  crookFold: number     // 80: ... none folded into the palm over this angle
  leverStart: number    // 0.21 rad: the C hand does nothing before it has turned this much
  leverEnds: number     // 0.26 rad: fingers within this of up or down: gathered or fully exploded
  leverFlat: number     // 0.5: pointing at the camera (axis share in the image plane under this): the lever stays where it is
  settleMs: number      // 250: two open hands that stop this long (within `calm`) may recenter
  calm: number          // 0.02
  twistDead: number     // 0.1 rad: the two-hand grab only turns past this angle
  thumbIn: number       // 0.6: counting: the thumb folded into the palm (tip near the little finger knuckle x palm)
  pickMs: number        // 700: a number of fingers shown is held this long to open that project
  dolly: number         // 2.5: one-hand zoom: rising by an image height multiplies the distance by e^-dolly
  clickBack: number     // 90: the click aims where the finder was this long (ms) before the finger went down
  aimTurnX: number      // 0.7 rad: turning the hand this much crosses the screen in width (40 degrees)
  aimTurnY: number      // 0.5 rad: ... in height (29 degrees)
  aimMove: number       // 0.8: a hand crossing the image without turning moves the finder by this share of the screen
  aimKeep: number       // 1500: an L made again within this long (ms) restarts from where the finder was, else from the middle
  holdMs: number        // 1000: recenter: open hands held this long (ms) within `still`
  settle: number        // 180: a gesture starts only after its pose is held this long (ms), the hand slower than `settleSpeed`, whole in the image
  settleSpeed: number   // 0.6
  frameMargin: number   // 0.02: a hand whose points are within this of the border (or beyond) has guessed points
  crookOpen: number     // 0.8: C hand: thumb tip far from the index tip (palm sizes)
  still: number         // 0.05: open hands that move less than this do not count as moving
}

/** The HomeSku wall recognizer. Distances in hand sizes, times in ms. */
export interface WallConfig {
  minScore: number        // 0.5: minimal pose confidence to count
  engageMs: number        // 300: a deliberate pose for this long before the hand is followed (ignores passers-by)
  lostMs: number          // 500: a hand missing (or a gap between samples) beyond this is lost
  pinchOn: number         // 0.3: thumb-index over hand size under this to pinch
  pinchOff: number        // 0.55: ... under this to stay pinched
  pinchMs: number         // 150: a pinch must hold this long, hand still, to count
  pinchHoldMs: number     // 600: a pinch held this much longer is a pinchHold
  pageTravel: number      // 4: hand travel that makes a whole page
  pageCommit: number      // 0.3333: share of a page past which releasing changes page
  axisLock: number        // 0.35: travel that fixes the axis of a drag
  axisRatio: number       // 1.3: minimal ratio between the winning axis and the other
  flickSpeed: number      // 3: hand sizes a second over `flickMs`
  flickMin: number        // 0.6: ... after this much travel from the grab
  flickMs: number         // 200
  regainMs: number        // 700: a lost fist is waited for this long
  regainMin: number       // 0.8: seen again this far to the side, the page changes
  headingMin: number      // 0.25: lost while going sideways at least this far in `flickMs`: the page changes at once
  grabMs: number          // 300: a fist held still this long grabs
  grabStep: number        // 0.25: one volume step per this much vertical travel
  grabOpenMs: number      // 600: a fist is a click (grabTap, grabHold) only when an open hand was seen at most this long before it closed; 0: any fist
  grabTapMs: number       // 120: a fist shorter than this is not a grabTap
  grabHoldMs: number      // 700: a fist held still this much longer after it grabbed is a grabHold
  grabReleaseMs: number   // 400: after the fist, the open hand must be seen in place within this for a grabTap
  fistsMs: number         // 1000: two fists held still together
  thumbsMs: number        // 1000: thumbs-up held still
  victoryMs: number       // 1000: V held still
  holdDrainMs: number     // 1000: a full ring empties in this time when the pose is missing or the hand moves
  holdScore: number       // 0.7: minimal score for a held thumbs-up or V
  holdCooldownMs: number  // 3000: after a held pose fired, nothing fills for this long
  holdSlop: number        // 0.5: travel tolerated since the start of a hold, a pinch or a fist
  poseGapMs: number       // 150: a pose or score in doubt for at most this long cuts nothing
  aspect: number          // 1.7778: width / height of the image when the sample does not say
}

export interface MediaPipeConfig {
  modelUrl: string            // 'mediapipe/hand_landmarker.task': served by the app (offline). Google's address stays an option.
  recognizerModelUrl: string  // 'mediapipe/gesture_recognizer.task': only read when `recognizer` is true
  wasmUrl: string             // 'mediapipe/wasm': the folder of vision_wasm_internal.js / .wasm
  recognizer: boolean         // false: GestureRecognizer instead of HandLandmarker (adds MediaPipe's pose labels)
  delegate: 'auto' | 'GPU' | 'CPU'   // auto: the GPU, the CPU if it fails
  numHands: number            // 2
  minDetection: number        // 0.6
  minPresence: number         // 0.6
  minTracking: number         // 0.5
}

export interface HandsConfig {
  dominant: Dominant      // 'auto': the first hand to make an action gesture (pinch, fist, L) is the main hand; 'nearest': the hand nearest to the previous main hand, else the largest, handedness ignored
  graceMs: number         // 800: the main hand stays main this long after it left the picture
  mirror: boolean         // true: cameras face the person (the frame can say otherwise)
  poses: PoseConfig
  holds: HoldConfig
  view: ViewConfig
  wall: WallConfig
  mediapipe: MediaPipeConfig
}

export const DEFAULT_POSES: PoseConfig = Object.freeze({
  extended: 1.25, folded: 1.05, indexOut: 0.95, marginFull: 0.3, thumbOut: 0.6, thumbUp: 0.35,
  pinchOn: 0.3, pinchOthers: 1.05, minScore: 0.5, categoryScore: 0.5,
})
export const DEFAULT_HOLDS: HoldConfig = Object.freeze({ poseMs: 120, holdMs: 1000, holdSlop: 0.5, gapMs: 150 })
export const DEFAULT_VIEW: ViewConfig = Object.freeze({
  pinchIn: 0.3, pinchOut: 0.45, pinchOpen: 1.1, pinchKeep: 0.95, firm: 0.36, dead: 0.015,
  accelSlow: 0.15, accelFast: 1.5, accelLo: 0.9, accelHi: 2.5, curl: 1, pinchFrames: 2, openFrames: 3,
  grace: 300, graceHeld: 600, findFar: 1, maxSpeed: 4, thumbOut: 0.6, up: 40, down: 75, folded: 60,
  aimFrames: 3, clickFrames: 2, aimLeave: 6, crookMin: 35, crookKeep: 25, crookFold: 80,
  leverStart: 0.21, leverEnds: 0.26, leverFlat: 0.5, settleMs: 250, calm: 0.02, twistDead: 0.1, thumbIn: 0.6,
  pickMs: 700, dolly: 2.5, clickBack: 90, aimTurnX: 0.7, aimTurnY: 0.5, aimMove: 0.8, aimKeep: 1500,
  holdMs: 1000, settle: 180, settleSpeed: 0.6, frameMargin: 0.02, crookOpen: 0.8, still: 0.05,
})
export const DEFAULT_WALL: WallConfig = Object.freeze({
  minScore: 0.5, engageMs: 300, lostMs: 500, pinchOn: 0.3, pinchOff: 0.55, pinchMs: 150, pinchHoldMs: 600,
  pageTravel: 4, pageCommit: 1 / 3, axisLock: 0.35, axisRatio: 1.3, flickSpeed: 3, flickMin: 0.6, flickMs: 200,
  regainMs: 700, regainMin: 0.8, headingMin: 0.25, grabMs: 300, grabStep: 0.25, thumbsMs: 1000, victoryMs: 1000,
  grabOpenMs: 600, grabTapMs: 120, grabHoldMs: 700, grabReleaseMs: 400, fistsMs: 1000,
  holdDrainMs: 1000, holdScore: 0.7, holdCooldownMs: 3000, holdSlop: 0.5, poseGapMs: 150, aspect: 16 / 9,
})
export const DEFAULT_MEDIAPIPE: MediaPipeConfig = Object.freeze({
  modelUrl: 'mediapipe/hand_landmarker.task',
  recognizerModelUrl: 'mediapipe/gesture_recognizer.task',
  wasmUrl: 'mediapipe/wasm',
  recognizer: false, delegate: 'auto', numHands: 2, minDetection: 0.6, minPresence: 0.6, minTracking: 0.5,
})
export const DEFAULT_HANDS: HandsConfig = Object.freeze({
  dominant: 'auto', graceMs: 800, mirror: true,
  poses: DEFAULT_POSES, holds: DEFAULT_HOLDS, view: DEFAULT_VIEW, wall: DEFAULT_WALL, mediapipe: DEFAULT_MEDIAPIPE,
})

/** Google's addresses, for an app that accepts a request to Google for its model (the default is the app's own copy). */
export const GOOGLE_MODELS = Object.freeze({
  handLandmarker: 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
  gestureRecognizer: 'https://storage.googleapis.com/mediapipe-models/gesture_recognizer/gesture_recognizer/float16/1/gesture_recognizer.task',
})

// ---- validation: one table, read by resolve and check ----

type Rule = 'number' | 'unit' | 'positive' | 'int' | 'bool' | 'string' | readonly string[]
const SECTIONS = ['poses', 'holds', 'view', 'wall', 'mediapipe'] as const
const SCALARS: Record<string, Rule> = { dominant: ['auto', 'left', 'right', 'nearest'], graceMs: 'number', mirror: 'bool' }
const DEFAULTS_OF: Record<(typeof SECTIONS)[number], Record<string, unknown>> = {
  poses: DEFAULT_POSES as unknown as Record<string, unknown>, holds: DEFAULT_HOLDS as unknown as Record<string, unknown>,
  view: DEFAULT_VIEW as unknown as Record<string, unknown>, wall: DEFAULT_WALL as unknown as Record<string, unknown>,
  mediapipe: DEFAULT_MEDIAPIPE as unknown as Record<string, unknown>,
}
// Rules other than "a finite number >= 0" (booleans, strings and enums come from the default's type)
const SPECIAL: Record<string, Rule> = {
  'mediapipe.delegate': ['auto', 'GPU', 'CPU'],
  'mediapipe.numHands': ['1', '2'],
  'mediapipe.minDetection': 'unit', 'mediapipe.minPresence': 'unit', 'mediapipe.minTracking': 'unit',
  'poses.minScore': 'unit', 'poses.categoryScore': 'unit',
  'wall.minScore': 'unit', 'wall.holdScore': 'unit', 'wall.pageCommit': 'unit',
  'wall.aspect': 'positive', 'poses.marginFull': 'positive', 'wall.pageTravel': 'positive',
  'wall.grabStep': 'positive', 'wall.holdDrainMs': 'positive', 'wall.thumbsMs': 'positive', 'wall.victoryMs': 'positive',
  'wall.pinchHoldMs': 'positive', 'wall.grabHoldMs': 'positive', 'wall.fistsMs': 'positive', 'holds.holdMs': 'positive', 'view.holdMs': 'positive', 'view.aimTurnX': 'positive',
  'view.aimTurnY': 'positive', 'view.pickMs': 'positive',
}
function ruleOf(path: string, def: unknown): Rule {
  if (SPECIAL[path]) return SPECIAL[path]!
  return typeof def === 'boolean' ? 'bool' : typeof def === 'string' ? 'string' : 'number'
}
function valid(rule: Rule, v: unknown): boolean {
  if (Array.isArray(rule)) return typeof v === 'string' ? rule.includes(v) : typeof v === 'number' && rule.includes(String(v))
  switch (rule) {
    case 'bool': return typeof v === 'boolean'
    case 'string': return typeof v === 'string' && v.trim() !== ''
    case 'unit': return typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1
    case 'positive': return typeof v === 'number' && Number.isFinite(v) && v > 0
    case 'int': return typeof v === 'number' && Number.isInteger(v) && v >= 0
    default: return typeof v === 'number' && Number.isFinite(v) && v >= 0
  }
}
const describe = (rule: Rule): string =>
  Array.isArray(rule) ? `one of ${rule.join(', ')}` : rule === 'bool' ? 'a boolean' : rule === 'string' ? 'a non-empty string'
    : rule === 'unit' ? 'a number between 0 and 1' : rule === 'positive' ? 'a finite number > 0' : 'a finite number >= 0'

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}
const own = (src: Record<string, unknown>, k: string) => (Object.prototype.hasOwnProperty.call(src, k) ? src[k] : undefined)

/** A fresh, complete copy of the defaults. */
export function defaultHandsConfig(): HandsConfig {
  return {
    dominant: DEFAULT_HANDS.dominant, graceMs: DEFAULT_HANDS.graceMs, mirror: DEFAULT_HANDS.mirror,
    poses: { ...DEFAULT_POSES }, holds: { ...DEFAULT_HOLDS }, view: { ...DEFAULT_VIEW }, wall: { ...DEFAULT_WALL },
    mediapipe: { ...DEFAULT_MEDIAPIPE },
  }
}

/** Defaults < app json < user settings, reading `layer.hands`. Never throws; always a complete, fresh object. */
export function resolveHandsConfig(...layers: unknown[]): HandsConfig {
  const out = defaultHandsConfig()
  const flat = out as unknown as Record<string, unknown>
  for (const layer of layers) {
    if (!isRecord(layer)) continue
    const hands = own(layer, 'hands')
    if (!isRecord(hands)) continue
    for (const [k, rule] of Object.entries(SCALARS)) {
      const v = own(hands, k)
      if (valid(rule, v)) flat[k] = v
    }
    for (const section of SECTIONS) {
      const src = own(hands, section)
      if (!isRecord(src)) continue
      const dst = flat[section] as Record<string, unknown>
      for (const k of Object.keys(DEFAULTS_OF[section])) {
        const v = own(src, k)
        const rule = ruleOf(`${section}.${k}`, DEFAULTS_OF[section][k])
        if (valid(rule, v)) dst[k] = Array.isArray(rule) && typeof v === 'string' && /^\d+$/.test(rule[0]!) ? Number(v) : v
      }
    }
  }
  return out
}

/** Human-readable warnings about `layer.hands` (unknown keys, bad values); [] when clean. */
export function checkHandsConfig(layer: unknown): string[] {
  const out: string[] = []
  if (layer === null || layer === undefined) return out
  if (!isRecord(layer)) return ['config must be an object']
  if (!('hands' in layer)) return out
  const hands = layer.hands
  if (!isRecord(hands)) return ['"hands" must be an object']
  for (const key of Object.keys(hands)) {
    if (key in SCALARS) {
      if (!valid(SCALARS[key]!, hands[key])) out.push(`"hands.${key}" must be ${describe(SCALARS[key]!)} (got ${JSON.stringify(hands[key])}); default used`)
    } else if ((SECTIONS as readonly string[]).includes(key)) {
      const section = key as (typeof SECTIONS)[number]
      const src = hands[key]
      if (!isRecord(src)) { out.push(`"hands.${key}" must be an object`); continue }
      for (const k of Object.keys(src)) {
        if (!(k in DEFAULTS_OF[section])) out.push(`unknown key "hands.${key}.${k}"`)
        else {
          const rule = ruleOf(`${key}.${k}`, DEFAULTS_OF[section][k])
          if (!valid(rule, src[k])) out.push(`"hands.${key}.${k}" must be ${describe(rule)} (got ${JSON.stringify(src[k])}); default used`)
        }
      }
    } else out.push(`unknown key "hands.${key}"`)
  }
  return out
}
