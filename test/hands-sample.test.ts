// Ported from HomeSku's hand-sample.test.ts. The summary is now `summarizeHand` (one shared classifier) and `sampleOf`.
// Changed scenarios (noted where they are): `handSample` -> `sampleOf(summarizeHand(...))`; `fingerPose` (fist only) ->
// `classifyPose` (every pose); the label scenario goes through `hand.category` (the optional GestureRecognizer).
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { classifyPose, indexOut, mainHand, noHand, poseOfCategory, sampleOf, summarizeHand } from '../src/hands/index.ts'
import type { Hand, HandSample, Landmark } from '../src/hands/index.ts'

type Cat = { name: string; score: number }
/** Compatibility with the old call: summary of one hand, read as a sample. */
function handSample(t: number, points: Landmark[] | undefined, categories: Cat[], aspect: number): HandSample {
  if (!points || points.length < 21) return noHand(t)
  const hand: Hand = { points, handedness: null, ...(categories[0] ? { category: categories[0] } : {}) }
  const s = summarizeHand(hand, aspect, true)
  return s ? sampleOf(t, [s], 0) : noHand(t)
}
/** MediaPipe's categories alone, with the old name. */
const poseOf = poseOfCategory
/** The fist reading of the old `fingerPose`: the fist from the shared classifier, null for any other pose. */
function fingerPose(points: Landmark[], aspect: number): { pose: 'fist'; score: number } | null {
  const r = classifyPose(points, aspect)
  return r.pose === 'fist' ? { pose: 'fist', score: r.score } : null
}
/** Wrap hands for `handsSample`: the old call took raw detections; summaries now come first. */
function handsSample(t: number, hands: { landmarks: Landmark[]; categories: Cat[] }[], aspect: number, prev: { x: number; y: number } | null): HandSample {
  const sums = hands.map((h) => summarizeHand({ points: h.landmarks, handedness: null }, aspect, true))
  const main = mainHand(sums, aspect, prev)
  return main < 0 ? noHand(t) : sampleOf(t, sums, main)
}
/** Une main à plat, 21 repères, dont le poignet est en (cx, cy) et dont le majeur monte de `reach` (en hauteurs d'image). */
function hand(cx: number, cy: number, reach = 0.2, aspect = 16 / 9): Landmark[] {
  const points: Landmark[] = Array.from({ length: 21 }, () => ({ x: cx, y: cy }))
  points[0] = { x: cx, y: cy }
  points[5] = { x: cx - 0.02 / aspect, y: cy - reach }
  points[9] = { x: cx, y: cy - reach }
  points[13] = { x: cx + 0.02 / aspect, y: cy - reach }
  points[17] = { x: cx + 0.04 / aspect, y: cy - reach * 0.9 }
  points[4] = { x: cx - 0.05 / aspect, y: cy - reach * 0.5 }
  points[8] = { x: cx - 0.05 / aspect, y: cy - reach * 1.5 }
  return points
}

describe('handSample', () => {
  it('sans repères : pas de main', () => {
    assert.deepEqual(handSample(5, undefined, [], 16 / 9), noHand(5))
    assert.deepEqual(handSample(5, [], [], 16 / 9), noHand(5))
    assert.equal(noHand(1).hand, false)
  })

  it('x est en miroir', () => {
    const left = handSample(0, hand(0.2, 0.7), [], 16 / 9)
    const right = handSample(0, hand(0.8, 0.7), [], 16 / 9)
    assert.ok(Math.abs(left.x - 0.8) < 0.02)
    assert.ok(Math.abs(right.x - 0.2) < 0.02)
    assert.ok(left.x > right.x)
    assert.ok(left.y > 0.4 && left.y < 0.7)
  })

  it('la taille ne dépend pas de l\'endroit où est la main, et se corrige du rapport', () => {
    const a = handSample(0, hand(0.3, 0.8), [], 16 / 9)
    const b = handSample(0, hand(0.7, 0.9), [], 16 / 9)
    assert.ok(Math.abs(a.size - b.size) < 1e-9)
    assert.ok(Math.abs(a.size - 0.2) < 1e-9)
    // Poignet et majeur côte à côte : la longueur vaut dx × rapport.
    const flat = hand(0.5, 0.5, 0)
    flat[9] = { x: 0.6, y: 0.5 }
    assert.ok(Math.abs(handSample(0, flat, [], 2).size - 0.2) < 1e-9)
  })

  it('le pincement est petit quand les bouts se touchent', () => {
    const open = handSample(0, hand(0.5, 0.7), [], 16 / 9)
    const touching = hand(0.5, 0.7)
    touching[8] = { ...touching[4]! }
    const closed = handSample(0, touching, [], 16 / 9)
    assert.ok(closed.pinch < 0.01)
    assert.ok(open.pinch > 0.5)
  })

  it('les catégories donnent la pose et le score', () => {
    assert.equal(poseOf('Open_Palm'), 'open')
    assert.equal(poseOf('Closed_Fist'), 'fist')
    assert.equal(poseOf('Pointing_Up'), 'point')
    assert.equal(poseOf('Victory'), 'victory')
    assert.equal(poseOf('Thumb_Up'), 'thumbup')
    assert.equal(poseOf('Thumb_Down'), 'other')
    assert.equal(poseOf('None'), 'other')
    assert.equal(poseOf(undefined), 'other')
    const sample = handSample(3, hand(0.5, 0.5), [{ name: 'Closed_Fist', score: 0.9 }], 16 / 9)
    assert.equal(sample.pose, 'fist')
    assert.equal(sample.score, 0.9)
    assert.equal(sample.t, 3)
    assert.equal(handSample(3, hand(0.5, 0.5), [], 16 / 9).pose, 'other')
  })
})

interface Flags { thumb: boolean; index: boolean; middle: boolean; ring: boolean; little: boolean }
const KNUCKLES: [number, number][] = [[-0.3, -0.95], [0, -1], [0.28, -0.95], [0.52, -0.85]]

/** Une main plausible (poignet en (0,0), longueur de paume 1, doigts vers le haut) tournée de `angle` degrés, à l'échelle `scale` (hauteurs d'image), centrée en (cx, cy). */
function posed(flags: Flags, angle = 0, scale = 0.2, cx = 0.5, cy = 0.5, aspect = 16 / 9): Landmark[] {
  const local: [number, number][] = Array.from({ length: 21 }, () => [0, 0])
  local[1] = [-0.3, -0.3]
  local[2] = [-0.6, -0.5]
  local[3] = flags.thumb ? [-0.85, -0.7] : [-0.3, -0.6]
  local[4] = flags.thumb ? [-1.1, -0.85] : [-0.1, -0.7]
  const on = [flags.index, flags.middle, flags.ring, flags.little]
  KNUCKLES.forEach(([kx, ky], f) => {
    const base = 5 + f * 4
    local[base] = [kx, ky]
    local[base + 1] = [kx, ky - 0.45]
    local[base + 3] = on[f] ? [kx, ky - 1.0] : [kx + 0.05, ky + 0.2]
    local[base + 2] = [(local[base + 1]![0] + local[base + 3]![0]) / 2, (local[base + 1]![1] + local[base + 3]![1]) / 2]
  })
  const a = (angle * Math.PI) / 180
  return local.map(([x, y]) => {
    const rx = (x * Math.cos(a) - y * Math.sin(a)) * scale
    const ry = (x * Math.sin(a) + y * Math.cos(a)) * scale
    return { x: cx + rx / aspect, y: cy + ry }
  })
}

const F = (thumb: boolean, index: boolean, middle: boolean, ring: boolean, little: boolean): Flags => ({ thumb, index, middle, ring, little })
const FIST = F(false, false, false, false, false)
const OPEN = F(true, true, true, true, true)

describe('finger poses from the landmarks', () => {
  for (const angle of [0, 25, -40, 90, 180, 250]) {
    for (const scale of [0.08, 0.2, 0.4]) {
      it(`fist at ${angle} degrees, size ${scale}`, () => {
        const fist = fingerPose(posed(FIST, angle, scale), 16 / 9)
        assert.equal(fist?.pose, 'fist')
        assert.ok(fist.score >= 0.5)
        // a fist with the thumb out is still a fist
        // Changed: the shared classifier also reads a thumbs-up from the landmarks, so a thumb-out fist whose thumb ends up pointing
        // up on screen (the hand turned 90 degrees) is a thumbs-up; every other angle stays a fist.
        const thumbOut = classifyPose(posed(F(true, false, false, false, false), angle, scale), 16 / 9).pose
        assert.equal(thumbOut, angle === 90 ? 'thumbup' : 'fist', `thumb out at ${angle}`)
        // the index is folded in a fist, out in an open hand
        assert.equal(indexOut(posed(FIST, angle, scale), 16 / 9), false)
        assert.equal(indexOut(posed(OPEN, angle, scale), 16 / 9), true)
      })
    }
  }

  it('other finger combinations are not a fist', () => {
    const none = [OPEN, F(false, true, false, false, false), F(true, true, false, false, false), F(true, true, true, false, false), F(false, false, false, false, true)]
    for (const flags of none) assert.equal(fingerPose(posed(flags), 16 / 9), null, JSON.stringify(flags))
  })

  it('handSample: the fist falls back to the fingers, the index flag follows, pinch reads thumb to index', () => {
    const fistLm = posed(FIST)
    const fist = handSample(0, fistLm, [{ name: 'None', score: 0.3 }], 16 / 9)
    assert.equal(fist.pose, 'fist')
    assert.equal(fist.indexOut, false)
    assert.equal(handSample(0, fistLm, [{ name: 'Closed_Fist', score: 0.9 }], 16 / 9).score, 0.9)
    assert.equal(handSample(0, fistLm, [{ name: 'Closed_Fist', score: 0.3 }], 16 / 9).pose, 'fist')
    assert.equal(handSample(0, posed(OPEN), [{ name: 'Open_Palm', score: 0.9 }], 16 / 9).pose, 'open')
    assert.equal(handSample(0, posed(OPEN), [], 16 / 9).indexOut, true)
    // MediaPipe's own categories are kept: thumbs up and victory are not read from the landmarks
    const thumb = handSample(0, posed(F(true, false, false, false, false)), [{ name: 'Thumb_Up', score: 0.9 }], 16 / 9)
    assert.equal(thumb.pose, 'thumbup') // folded fingers with the thumb out look like a fist: MediaPipe's name wins
    assert.equal(handSample(0, posed(F(true, false, false, false, false)), [{ name: 'Thumb_Up', score: 0.3 }], 16 / 9).pose, 'fist')
    const victory = handSample(0, posed(F(false, true, true, false, false)), [{ name: 'Victory', score: 0.9 }], 16 / 9)
    assert.equal(victory.pose, 'victory')
    assert.equal(victory.score, 0.9)
    // a pinch (tips together, index still out) is not a fist
    const lm = posed(OPEN)
    lm[8] = { ...lm[4]! }
    const pinched = handSample(0, lm, [], 16 / 9)
    assert.ok(pinched.pinch < 0.01)
    assert.equal(pinched.indexOut, true)
    assert.notEqual(pinched.pose, 'fist')
  })
})

describe('handsSample', () => {
  const A = 16 / 9
  const left = { landmarks: hand(0.3, 0.8, 0.2), categories: [] }
  const right = { landmarks: hand(0.7, 0.8, 0.12), categories: [] }

  it('une seule main : principale, sans other', () => {
    const s = handsSample(1, [left], A, null)
    assert.equal(s.hand, true)
    assert.equal(s.other, undefined)
    assert.equal(handsSample(1, [], A, null).hand, false)
  })

  it('sans repère précédent, la plus grande est la principale', () => {
    const s = handsSample(1, [right, left], A, null)
    assert.ok(Math.abs(s.size - 0.2) < 1e-9)
    assert.ok(s.other && Math.abs(s.other.size - 0.12) < 1e-9)
  })

  it("l'ordre de MediaPipe qui change n'échange pas principale et autre", () => {
    const first = handsSample(1, [left, right], A, null)
    const prev = { x: first.x, y: first.y }
    const swapped = handsSample(2, [right, left], A, prev)
    assert.ok(Math.abs(swapped.x - first.x) < 1e-9)
    assert.ok(swapped.other && Math.abs(swapped.other.x - first.other!.x) < 1e-9)
  })

  it('la principale suit la plus proche, même plus petite', () => {
    assert.equal(mainHand([{ x: 0.2, y: 0.5, size: 0.3 }, { x: 0.8, y: 0.5, size: 0.1 }], A, { x: 0.78, y: 0.5 }), 1)
  })
})

describe('drawnHand (the testing guide\'s drawn hands)', () => {
  it('draws a thumbs-up that the classifier reads as one', async () => {
    // By URL: the file imports `gesture-os/hands`, which only `tsconfig.examples.json` resolves.
    const { drawnHand } = await import(new URL('../docs/examples/testing/drawn-hand.ts', import.meta.url).href)
    for (const [shape, pose] of [['open', 'open'], ['fist', 'fist'], ['pinch', 'pinch'], ['thumbup', 'thumbup']] as const) {
      assert.equal(classifyPose(drawnHand(0.5, 0.6, shape), 1).pose, pose, shape)
    }
  })
})
