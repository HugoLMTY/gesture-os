// Ported from HomeSku's remote-hand.test.ts (the iPhone's Vision points). The pose now comes from the shared classifier
// (`classifyPose`), which names the fist too and returns `other` (not null) when nothing matches; the V-hold scenario drives
// the wall reader. Changed scenarios are commented where they are.
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { createWallReader, PHONE_ASPECT, classifyPose as shared, createPhoneHandReader, keepsHand, parseHandRange, parseHandSample, parsePhoneHands } from '../src/hands/index.ts'
import type { Landmark, PhoneHand } from '../src/hands/index.ts'

/** Old signature: a pose or null when nothing is named. 'fist' and 'other' are not named here (the old reader left the fist to another path). */
function classifyPose(points: Landmark[], aspect: number) {
  const r = shared(points, aspect)
  return r.pose === 'other' ? null : r
}
const createGestureReader = createWallReader
type Finger = 'out' | 'in'
interface Shape {
  /** Index, majeur, annulaire, auriculaire. */
  fingers: [Finger, Finger, Finger, Finger]
  thumb: 'in' | 'up' | 'side'
  /** L'axe de la main (du poignet aux doigts), en hauteurs d'image ; par défaut vers le haut. */
  axis?: { x: number; y: number }
}

/**
 * Une main de 21 points : le poignet en (cx, cy), de taille `size` (poignet à base du majeur, en hauteurs d'image), les doigts le long de `axis`. Un doigt tendu a son bout à
 * 2 tailles du poignet et sa deuxième articulation à 1,25 ; replié, son bout revient à 0,95.
 */
function hand(cx: number, cy: number, size: number, shape: Shape, aspect = PHONE_ASPECT): Landmark[] {
  const a = shape.axis ?? { x: 0, y: -1 }
  const side = { x: -a.y, y: a.x } // perpendiculaire
  const at = (along: number, across: number): Landmark => ({ x: cx + ((a.x * along + side.x * across) * size) / aspect, y: cy + (a.y * along + side.y * across) * size })
  const points: Landmark[] = Array.from({ length: 21 }, () => ({ x: cx, y: cy }))
  const across = [-0.3, 0, 0.25, 0.5]
  shape.fingers.forEach((finger, i) => {
    const base = 5 + i * 4
    points[base] = at(1, across[i]!)
    points[base + 1] = at(1.25, across[i]!)
    points[base + 2] = at(finger === 'out' ? 1.65 : 1.15, across[i]!)
    points[base + 3] = at(finger === 'out' ? 2 : 0.95, across[i]!)
  })
  const knuckle = points[5]!
  points[1] = at(0.3, -0.3)
  points[2] = at(0.6, -0.5)
  points[3] = at(0.8, -0.55)
  if (shape.thumb === 'in') points[4] = { x: knuckle.x + (0.2 * size) / aspect, y: knuckle.y + 0.2 * size }
  else if (shape.thumb === 'up') points[4] = { x: knuckle.x, y: knuckle.y - 0.9 * size }
  else points[4] = { x: knuckle.x - (0.9 * size) / aspect, y: knuckle.y }
  return points
}

const FIST: Shape = { fingers: ['in', 'in', 'in', 'in'], thumb: 'in' }
const OPEN: Shape = { fingers: ['out', 'out', 'out', 'out'], thumb: 'side' }
const VICTORY: Shape = { fingers: ['out', 'out', 'in', 'in'], thumb: 'in' }
const POINT: Shape = { fingers: ['out', 'in', 'in', 'in'], thumb: 'in' }
/** Le poing couché (les doigts vers la gauche de l'image), le pouce dressé. */
const THUMB_UP: Shape = { fingers: ['in', 'in', 'in', 'in'], thumb: 'up', axis: { x: -1, y: 0 } }

function phone(points: Landmark[], depth: number | null = 2, confidence = 0.9): PhoneHand {
  return { points, confidence: points.map(() => confidence), depth, chirality: 'right' }
}
const message = (...hands: PhoneHand[]) => ({ t: 1, aspect: PHONE_ASPECT, hands })

describe('classifyPose', () => {
  it('nomme la paume, le V, l\'index et le pouce levé, avec un bon score', () => {
    for (const [shape, pose] of [[OPEN, 'open'], [VICTORY, 'victory'], [POINT, 'point'], [THUMB_UP, 'thumbup']] as const) {
      const found = classifyPose(hand(0.5, 0.6, 0.06, shape), PHONE_ASPECT)
      assert.equal(found?.pose, pose)
      assert.ok(found.score >= 0.7, `${pose} : ${found.score}`)
    }
  })

  it('nomme le poing (poing au pouce sorti de côté compris), ne nomme pas une main à moitié fermée', () => {
    // Changed: the old iPhone classifier left the fist to another path; the shared one names it.
    assert.equal(classifyPose(hand(0.5, 0.6, 0.06, FIST), PHONE_ASPECT)?.pose, 'fist')
    assert.equal(classifyPose(hand(0.5, 0.6, 0.06, { ...FIST, thumb: 'side' }), PHONE_ASPECT)?.pose, 'fist')
    assert.equal(classifyPose(hand(0.5, 0.6, 0.06, { fingers: ['out', 'in', 'out', 'in'], thumb: 'in' }), PHONE_ASPECT), null)
  })

  it('ne dépend pas de la taille de la main ni de sa place', () => {
    for (const size of [0.02, 0.05, 0.15]) assert.equal(classifyPose(hand(0.3, 0.4, size, VICTORY), PHONE_ASPECT)?.pose, 'victory')
  })
})

describe('parsePhoneHands', () => {
  const wire = (points: Landmark[], extra: object = {}) => ({ points: points.map((p) => [p.x, p.y, 0.8]), depth: 1.8, chirality: 'left', ...extra })

  it('lit un message de l\'iPhone', () => {
    const read = parsePhoneHands({ type: 'hands', t: 12.5, hands: [wire(hand(0.5, 0.5, 0.05, OPEN))] })
    assert.equal(read?.hands.length, 1)
    assert.equal(read?.aspect, PHONE_ASPECT)
    assert.equal(read?.hands[0]!.depth, 1.8)
    assert.equal(read?.hands[0].chirality, 'left')
    assert.equal(read?.hands[0].confidence[4], 0.8)
  })

  it('laisse ce qui n\'en est pas un, et une main mal formée', () => {
    assert.equal(parsePhoneHands(null), null)
    assert.equal(parsePhoneHands({ type: 'other', hands: [] }), null)
    assert.equal(parsePhoneHands({ type: 'hands' }), null)
    const read = parsePhoneHands({
      type: 'hands',
      t: 1,
      hands: [{ points: [[0, 0, 1]] }, wire(hand(0.5, 0.5, 0.05, OPEN), { depth: 'loin', chirality: 3 }), { points: Array.from({ length: 21 }, () => ['x', 0, 1]) }],
    })
    assert.equal(read?.hands.length, 1)
    assert.equal(read?.hands[0]!.depth, null)
    assert.equal(read?.hands[0].chirality, null)
    assert.deepEqual(parsePhoneHands({ type: 'hands', t: 1, hands: [] })?.hands, [])
  })
})

describe('la plage du LiDAR', () => {
  it('se lit de l\'environnement', () => {
    assert.deepEqual(parseHandRange(undefined), { min: 0.5, max: 3.5 })
    assert.deepEqual(parseHandRange('0.8-2.5'), { min: 0.8, max: 2.5 })
    assert.deepEqual(parseHandRange('1, 4'), { min: 1, max: 4 })
    assert.equal(parseHandRange('off'), null)
    assert.deepEqual(parseHandRange('n\'importe quoi'), { min: 0.5, max: 3.5 })
    assert.deepEqual(parseHandRange('3-1'), { min: 0.5, max: 3.5 })
  })

  it('garde une main dans la plage ou sans profondeur, pas une main trop près, trop loin ou mal vue', () => {
    const points = hand(0.5, 0.5, 0.05, OPEN)
    const range = { min: 0.5, max: 3.5 }
    assert.equal(keepsHand(phone(points, 2), range), true)
    assert.equal(keepsHand(phone(points, null), range), true)
    assert.equal(keepsHand(phone(points, 0.3), range), false)
    assert.equal(keepsHand(phone(points, 4.2), range), false)
    assert.equal(keepsHand(phone(points, 4.2), null), true)
    assert.equal(keepsHand(phone(points, 2, 0.1), range), false)
  })
})

describe('createPhoneHandReader', () => {
  it('rend un échantillon sans main quand il n\'y en a pas, ou qu\'elle est hors de la plage', () => {
    const reader = createPhoneHandReader()
    assert.deepEqual(reader.push(message(), 100), { t: 100, hand: false, x: 0, y: 0, size: 0, pose: 'other', score: 0, pinch: 0 })
    assert.equal(reader.push(message(phone(hand(0.5, 0.5, 0.05, OPEN), 5)), 170).hand, false)
  })

  it('rend le même échantillon que la caméra : en miroir, la taille en hauteurs d\'image, la pose, le rapport de l\'image', () => {
    const reader = createPhoneHandReader()
    const sample = reader.push(message(phone(hand(0.2, 0.6, 0.06, VICTORY))), 100)
    assert.equal(sample.hand, true)
    assert.equal(sample.t, 100)
    assert.ok(sample.x > 0.7, 'une main à gauche de l\'image est à la droite de la personne')
    assert.ok(Math.abs(sample.size - 0.06) < 1e-3)
    assert.equal(sample.pose, 'victory')
    assert.ok(sample.score >= 0.7)
    assert.equal(sample.aspect, PHONE_ASPECT)
    assert.equal(sample.indexOut, true)
    assert.equal(reader.push(message(phone(hand(0.5, 0.6, 0.06, FIST))), 170).pose, 'fist')
    assert.equal(reader.push(message(phone(hand(0.5, 0.6, 0.06, THUMB_UP))), 240).pose, 'thumbup')
  })

  it('garde la même main principale quand l\'iPhone change leur ordre, et porte l\'autre', () => {
    const reader = createPhoneHandReader()
    const left = phone(hand(0.25, 0.6, 0.05, OPEN))
    const right = phone(hand(0.75, 0.6, 0.07, FIST))
    const first = reader.push(message(left, right), 0)
    assert.equal(first.pose, 'fist', 'sans passé, la plus grande')
    assert.equal(first.other?.pose, 'open')
    const second = reader.push(message(left, right), 70)
    const swapped = reader.push(message(right, left), 140)
    assert.equal(second.pose, 'fist')
    assert.equal(swapped.pose, 'fist')
    assert.ok(Math.abs(swapped.x - first.x) < 1e-6)
    // la main la plus proche de l'iPhone sort de la plage : l'autre devient la principale
    const alone = reader.push(message({ ...right, depth: 0.2 }, left), 210)
    assert.equal(alone.pose, 'open')
    assert.equal(alone.other, undefined)
  })

  it('un V tenu immobile par l\'iPhone fait le geste du lecteur', () => {
    const reader = createPhoneHandReader()
    const gestures = createGestureReader()
    const seen: string[] = []
    for (let t = 0; t <= 2500; t += 66) {
      const sample = parseHandSample(JSON.parse(JSON.stringify(reader.push(message(phone(hand(0.5, 0.6, 0.06, VICTORY))), t))))
      assert.ok(sample)
      for (const g of gestures.push(sample).gestures) seen.push(g.kind)
    }
    assert.deepEqual(seen, ['victory'])
  })

  it('un pincement tiré d\'une largeur d\'image de portrait compte moins qu\'en 16:9', () => {
    const pinched = (x: number): PhoneHand => {
      const points = hand(x, 0.6, 0.06, { fingers: ['out', 'out', 'out', 'out'], thumb: 'in' })
      points[4] = { ...points[8]! }
      return phone(points)
    }
    const drag = (aspect: number | undefined): number => {
      const reader = createPhoneHandReader()
      const gestures = createGestureReader()
      let offset = 0
      for (let i = 0; i <= 30; i += 1) {
        const sample = reader.push(message(pinched(0.6 - Math.max(0, i - 10) * 0.004)), i * 66)
        // un pincement ne tire la piste que sur une page sans widget (ailleurs c'est un appui) : la course y compte de même
        const state = gestures.push(aspect === undefined ? sample : { ...sample, aspect }, { pinchDrags: true, fist: false }).state
        if (state.drag) offset = state.drag.offset
      }
      return offset
    }
    const portrait = drag(undefined)
    assert.ok(portrait > 0, 'la main va vers la droite de la personne')
    const wide = drag(16 / 9)
    assert.ok(wide > portrait * 1.5, `${wide} / ${portrait}`)
  })
})

describe('parseHandSample', () => {
  it('relit un échantillon, sans rien laisser passer d\'autre', () => {
    const sample = { t: 5, hand: true, x: 0.31234567, y: 0.5, size: 0.06, pose: 'open', score: 0.9, pinch: 1.2, indexOut: true, aspect: 0.75, other: { x: 0.7, y: 0.4, size: 0.05, pose: 'fist', score: 0.6, pinch: 0.4, secret: 1 }, image: 'non' }
    assert.deepEqual(parseHandSample(sample), { t: 5, hand: true, x: 0.3123, y: 0.5, size: 0.06, pose: 'open', score: 0.9, pinch: 1.2, indexOut: true, other: { x: 0.7, y: 0.4, size: 0.05, pose: 'fist', score: 0.6, pinch: 0.4 }, aspect: 0.75 })
    assert.deepEqual(parseHandSample({ t: 5, hand: false, x: 9 }), { t: 5, hand: false, x: 0, y: 0, size: 0, pose: 'other', score: 0, pinch: 0 })
  })

  it('refuse ce qui est mal formé', () => {
    assert.equal(parseHandSample(null), null)
    assert.equal(parseHandSample({ hand: true }), null)
    assert.equal(parseHandSample({ t: 1, hand: 'oui' }), null)
    assert.equal(parseHandSample({ t: 1, hand: true, x: 0.5, y: 0.5, size: 0.1, pose: 'wave', score: 1, pinch: 1 }), null)
    assert.equal(parseHandSample({ t: 1, hand: true, x: Infinity, y: 0.5, size: 0.1, pose: 'open', score: 1, pinch: 1 }), null)
    assert.equal(parseHandSample({ t: 1, hand: true, x: 0.5, y: 0.5, size: 0.1, pose: 'open', score: 7, pinch: 1 }), null)
  })
})
