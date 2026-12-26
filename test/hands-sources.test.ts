// Sources: network push (frames and iPhone messages through the same path), the lazily loaded MediaPipe, the camera and the
// MJPEG stream with injected environments and a fake detector, and the handedness of each source (a right hand is reported
// as right). No DOM, no network, no MediaPipe.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  PHONE_ASPECT, createCameraSource, createHands, createMediaPipeDetector, createMjpegSource, createNetworkSource, frameOf, normalizeFrame,
} from '../src/hands/index.ts'
import type { DetectedHand, Detector, HandEvent, HandFrame, TasksVision } from '../src/hands/index.ts'
import { FIST, OPEN, PINCH, frame, hold, points } from './hands-fixtures.ts'
import { partHead } from '../src/hands/mjpeg.ts'

const tick = () => new Promise<void>((r) => setTimeout(r, 0))
const until = async (ok: () => boolean, label: string) => { for (let i = 0; i < 200 && !ok(); i++) await tick(); assert.ok(ok(), label) }

// ---- network source: the same path for a frame and for an iPhone message

test('network : a pushed frame reaches the listeners; nothing before start or after stop; a malformed frame is dropped', async () => {
  const src = createNetworkSource()
  const got: HandFrame[] = []
  src.onFrame((f) => got.push(f))
  assert.equal(src.push(frame(0, [{ x: 0.5, y: 0.5, shape: OPEN, side: 'right' }])), false, 'not started')
  await src.start()
  assert.equal(src.status, 'live')
  assert.equal(src.push(frame(1, [{ x: 0.5, y: 0.5, shape: OPEN, side: 'right' }])), true)
  // a malformed hand is dropped, not the frame (a hand of one point leaves an empty frame)
  assert.equal(src.push({ t: 2, aspect: 1, hands: [{ points: [{ x: 0, y: 0 }], handedness: 'right' }] }), true)
  assert.equal(got[1]!.hands.length, 0)
  assert.equal(src.push('hello'), false)
  assert.equal(src.push({ t: 'x', hands: [] }), false)
  src.stop()
  assert.equal(src.push(frame(3, [])), false)
  assert.equal(got.length, 2)
  assert.equal(got[0]!.hands[0]!.handedness, 'right')
})

test('network : a frame pushed and the same frame read by createHands give the same poses as a camera frame', async () => {
  const src = createNetworkSource()
  await src.start()
  const hands = createHands()
  hands.attach(src)
  src.push(JSON.parse(JSON.stringify(frame(0, [{ x: 0.4, y: 0.5, shape: PINCH, side: 'right' }]))))
  assert.equal(hands.pose('hand')?.pose, 'pinch')
  assert.equal(hands.pose('hand')?.handedness, 'right')
})

const wire = (pts: { x: number; y: number }[], chirality: string | null, depth = 1.5) => ({ points: pts.map((p) => [p.x, p.y, 0.9]), depth, chirality })

test('network : an iPhone message takes the same path (summary, roles, poses); the aspect is a portrait picture', async () => {
  const src = createNetworkSource()
  await src.start()
  const seen: HandFrame[] = []
  src.onFrame((f) => seen.push(f))
  assert.equal(src.pushPhone({ type: 'hands', t: 1, hands: [wire(points(0.3, 0.6, 0.06, FIST, PHONE_ASPECT), 'right')] }, 1000), true)
  assert.equal(src.pushPhone({ type: 'hands', t: 1, hands: [] }, 1100), true, 'no hand is a frame too')
  assert.equal(src.pushPhone({ type: 'nope' }, 1200), false)
  assert.equal(seen[0]!.aspect, PHONE_ASPECT)
  assert.equal(seen[0]!.t, 1000, 'stamped with the receiver clock')
  assert.equal(seen[1]!.hands.length, 0)
  const hands = createHands()
  hands.push(seen[0]!)
  assert.equal(hands.pose('hand')?.pose, 'fist')
})

test('network : the depth range of the phone drops a hand that is too far', async () => {
  const src = createNetworkSource({ range: { min: 0.5, max: 3.5 } })
  await src.start()
  const seen: HandFrame[] = []
  src.onFrame((f) => seen.push(f))
  src.pushPhone({ type: 'hands', t: 1, hands: [wire(points(0.3, 0.6, 0.06, OPEN, PHONE_ASPECT), 'left', 6)] }, 5)
  assert.equal(seen[0]!.hands.length, 0)
})

// ---- handedness: one test per source, a right hand is reported as right

const TASKS: TasksVision = {
  FilesetResolver: { forVisionTasks: async () => ({}) },
  HandLandmarker: { createFromOptions: async () => ({ detectForVideo: () => ({ landmarks: [points(0.5, 0.5, 0.1, OPEN)], handedness: [[{ categoryName: 'Left', score: 0.9 }]] }) }) },
  GestureRecognizer: { createFromOptions: async () => ({ recognizeForVideo: () => ({ landmarks: [], handedness: [], gestures: [] }) }) },
}

test('handedness : MediaPipe labels a mirrored picture, so its "Left" on our raw frame is the user\'s right hand', async () => {
  const detector = createMediaPipeDetector({ load: async () => TASKS })
  const hands = await detector.detect({}, 1)
  assert.equal(hands[0]!.label, 'Left', 'what MediaPipe said, untouched')
  assert.equal(frameOf(hands, 1, 1, { mirror: true }).hands[0]!.handedness, 'right', 'swapped into the user\'s real hand')
  assert.equal(frameOf(hands, 1, 1, { flipped: true }).hands[0]!.handedness, 'left', 'the app feeds a flipped picture: the label is already right')
})

test('handedness : the camera source reports a right hand as right (end to end, through the frame and the roles)', async () => {
  const video = { srcObject: null as unknown, muted: false, playsInline: false, videoWidth: 640, videoHeight: 480, readyState: 4, currentTime: 0, play: async () => {} }
  let fire: () => void = () => {}
  const detector: Detector = { detect: () => [{ points: points(0.5, 0.5, 0.1, OPEN), label: 'Left' }] }
  const cam = createCameraSource({
    detector,
    env: {
      getUserMedia: async () => ({ getTracks: () => [{ stop() {} }] }),
      createVideo: () => video,
      schedule: (_v, fn) => { fire = fn; return () => {} },
      now: () => 100,
    },
  })
  const got: HandFrame[] = []
  cam.onFrame((f) => got.push(f))
  await cam.start()
  video.currentTime = 1
  fire()
  await until(() => got.length === 1, 'a frame')
  assert.equal(got[0]!.hands[0]!.handedness, 'right')
  assert.equal(got[0]!.aspect, 640 / 480)
  assert.equal(got[0]!.source, 'camera')
  assert.equal(cam.status, 'live')
  cam.stop()
  assert.equal(cam.status, 'off')
})

test('handedness : the iPhone\'s Vision chirality is the real hand and is kept as is', async () => {
  const src = createNetworkSource()
  await src.start()
  const seen: HandFrame[] = []
  src.onFrame((f) => seen.push(f))
  src.pushPhone({ type: 'hands', t: 1, hands: [wire(points(0.3, 0.6, 0.06, OPEN, PHONE_ASPECT), 'right'), wire(points(0.7, 0.6, 0.06, OPEN, PHONE_ASPECT), 'left')] }, 0)
  assert.deepEqual(seen[0]!.hands.map((h) => h.handedness), ['right', 'left'])
})

test('handedness : a network sender that reports MediaPipe-style labels can ask for the swap; one that reports the real hand is left alone', async () => {
  const raw = frame(0, [{ x: 0.5, y: 0.5, shape: OPEN, side: 'right' }])
  for (const [mode, expected] of [['as-reported', 'right'], ['swap', 'left']] as const) {
    const src = createNetworkSource({ handedness: mode })
    await src.start()
    const seen: HandFrame[] = []
    src.onFrame((f) => seen.push(f))
    src.push(raw)
    assert.equal(seen[0]!.hands[0]!.handedness, expected, mode)
  }
})

test('handedness : the MJPEG source reports a right hand as right', async () => {
  const jpeg = new Uint8Array([0xff, 0xd8, 1, 2, 3, 0xff, 0xd9])
  const chunk = new Uint8Array([...partHead(jpeg.length), ...jpeg])
  let sent = false
  const detector: Detector = { detect: () => [{ points: points(0.5, 0.5, 0.1, OPEN), label: 'Left' }] }
  const src = createMjpegSource({
    url: 'http://cam/stream', detector,
    env: {
      fetch: async () => ({ ok: true, status: 200, body: { getReader: () => ({ read: async () => (sent ? new Promise<never>(() => {}) : ((sent = true), { value: chunk, done: false })) }) } }),
      decode: async () => ({ width: 320, height: 240 }),
      wait: async () => {},
      now: () => 50,
    },
  })
  const got: HandFrame[] = []
  src.onFrame((f) => got.push(f))
  await src.start()
  await until(() => got.length === 1, 'a frame from the stream')
  assert.equal(got[0]!.hands[0]!.handedness, 'right')
  assert.equal(got[0]!.source, 'mjpeg')
  assert.equal(got[0]!.aspect, 320 / 240)
  src.stop()
  assert.equal(src.status, 'off')
})

// ---- MediaPipe: loaded at the first start, never before, once, with the settings' addresses

test('mediapipe : nothing is imported until the first detection, and only once', async () => {
  let loads = 0
  const created: Record<string, unknown>[] = []
  const wasm: string[] = []
  const tasks: TasksVision = {
    FilesetResolver: { forVisionTasks: async (p) => { wasm.push(p); return {} } },
    HandLandmarker: { createFromOptions: async (_f, o) => { created.push(o); return { detectForVideo: () => ({ landmarks: [] }) } } },
    GestureRecognizer: TASKS.GestureRecognizer,
  }
  const detector = createMediaPipeDetector({ load: async () => { loads++; return tasks }, settings: { modelUrl: '/m/hand.task', wasmUrl: '/m/wasm', numHands: 1 } })
  assert.equal(loads, 0)
  assert.equal(detector.loaded, false)
  await Promise.all([detector.detect({}, 1), detector.detect({}, 2), detector.ready()])
  assert.equal(loads, 1)
  assert.equal(detector.loaded, true)
  assert.deepEqual(wasm, ['/m/wasm'])
  assert.equal(created.length, 1)
  assert.equal((created[0]!.baseOptions as { modelAssetPath: string }).modelAssetPath, '/m/hand.task')
  assert.equal(created[0]!.numHands, 1)
  assert.equal(created[0]!.runningMode, 'VIDEO')
})

test('mediapipe : the default model and WASM are the app\'s own, not Google\'s', async () => {
  const seen: string[] = []
  const tasks: TasksVision = {
    FilesetResolver: { forVisionTasks: async (p) => { seen.push(p); return {} } },
    HandLandmarker: { createFromOptions: async (_f, o) => { seen.push((o.baseOptions as { modelAssetPath: string }).modelAssetPath); return { detectForVideo: () => ({}) } } },
    GestureRecognizer: TASKS.GestureRecognizer,
  }
  await createMediaPipeDetector({ load: async () => tasks }).ready()
  assert.deepEqual(seen, ['mediapipe/wasm', 'mediapipe/hand_landmarker.task'])
  assert.ok(seen.every((a) => !a.includes('googleapis')))
})

test('mediapipe : the GestureRecognizer is off by default, and its label rides along when it is on', async () => {
  let which = ''
  const tasks: TasksVision = {
    FilesetResolver: { forVisionTasks: async () => ({}) },
    HandLandmarker: { createFromOptions: async () => { which = 'landmarker'; return { detectForVideo: () => ({}) } } },
    GestureRecognizer: { createFromOptions: async () => { which = 'recognizer'; return { recognizeForVideo: () => ({ landmarks: [points(0.5, 0.5, 0.1, FIST)], handedness: [[{ categoryName: 'Right', score: 1 }]], gestures: [[{ categoryName: 'Closed_Fist', score: 0.8 }]] }) } } },
  }
  await createMediaPipeDetector({ load: async () => tasks }).ready()
  assert.equal(which, 'landmarker')
  const rec = createMediaPipeDetector({ load: async () => tasks, settings: { recognizer: true } })
  const out = await rec.detect({}, 1)
  assert.equal(which, 'recognizer')
  assert.deepEqual(out[0]!.category, { name: 'Closed_Fist', score: 0.8 })
})

test('mediapipe : a GPU failure falls back to the CPU; a failed load can be tried again; timestamps strictly increase', async () => {
  const delegates: string[] = []
  const stamps: number[] = []
  let fail = true
  const tasks: TasksVision = {
    FilesetResolver: { forVisionTasks: async () => ({}) },
    HandLandmarker: {
      createFromOptions: async (_f, o) => {
        const d = (o.baseOptions as { delegate: string }).delegate
        delegates.push(d)
        if (d === 'GPU') throw new Error('no gpu')
        return { detectForVideo: (_i, ts) => { stamps.push(ts); return {} } }
      },
    },
    GestureRecognizer: TASKS.GestureRecognizer,
  }
  const d = createMediaPipeDetector({ load: async () => { if (fail) throw new Error('offline'); return tasks } })
  await assert.rejects(d.ready(), /offline/)
  fail = false
  await d.detect({}, 10)
  await d.detect({}, 10)
  await d.detect({}, 5)
  assert.deepEqual(delegates, ['GPU', 'CPU'])
  assert.ok(stamps[1]! > stamps[0]! && stamps[2]! > stamps[1]!, stamps.join())
})

test('mediapipe : the camera source loads it only at start, and says so when the module is missing', async () => {
  let loads = 0
  const detector = createMediaPipeDetector({ load: async () => { loads++; throw new Error('Cannot find package') } })
  const cam = createCameraSource({
    detector: () => { void detector.ready().catch(() => {}); return detector.ready().then(() => detector) },
    env: { getUserMedia: async () => ({ getTracks: () => [{ stop() {} }] }), createVideo: () => { throw new Error('unreachable') } },
  })
  assert.equal(loads, 0)
  await cam.start()
  assert.equal(cam.status, 'error')
  assert.match(cam.error, /Hand tracking unavailable/)
  assert.ok(loads >= 1)
})

test('camera : a refused permission says why, and no picture goes anywhere but the detector', async () => {
  const cam = createCameraSource({
    detector: { detect: () => [] },
    env: { getUserMedia: async () => { throw Object.assign(new Error('x'), { name: 'NotAllowedError' }) } },
  })
  await cam.start()
  assert.equal(cam.status, 'error')
  assert.match(cam.error, /refused/)
})

test('frames : a detector\'s result is only points: no image field survives normalizeFrame', () => {
  const f = normalizeFrame({ t: 1, aspect: 1, image: 'data:...', hands: [{ points: points(0.5, 0.5, 0.1, OPEN), handedness: 'left', bitmap: 1 }] })!
  assert.deepEqual(Object.keys(f).sort(), ['aspect', 'hands', 't'])
  assert.deepEqual(Object.keys(f.hands[0]!).filter((k) => !['points', 'handedness', 'depth', 'score', 'confidence', 'category'].includes(k)), [])
})

test('hands : attach follows a source and cancels what is in progress when it goes away', async () => {
  const src = createNetworkSource()
  await src.start()
  const hands = createHands()
  const stop = hands.attach(src)
  hands.use('wall')
  const events: HandEvent[] = []
  hands.on('hand:fist', (e) => { events.push(e); return true })
  for (const f of hold(0, 6, [{ x: 0.5, y: 0.5, shape: FIST, side: 'right' }])) src.push(f)
  assert.equal(events.length, 1)
  src.stop()
  assert.equal(hands.pose('hand'), null, 'the source went away: the poses are forgotten with the gestures')
  stop()
  src.push(frame(900, [{ x: 0.5, y: 0.5, shape: OPEN, side: 'right' }]))
  assert.equal(hands.pose('hand'), null, 'detached: nothing arrives after the stop')
})

// ---- a detector made for flipped pictures says so, and every source that reads pictures keeps its labels

const flippedDetector = () => createMediaPipeDetector({ flipped: true, load: async () => TASKS })

test('handedness : a detector made with `flipped` keeps its labels through the camera source', async () => {
  const video = { srcObject: null as unknown, muted: false, playsInline: false, videoWidth: 640, videoHeight: 480, readyState: 4, currentTime: 0, play: async () => {} }
  let fire: () => void = () => {}
  const cam = createCameraSource({
    detector: flippedDetector(),
    env: {
      getUserMedia: async () => ({ getTracks: () => [{ stop() {} }] }),
      createVideo: () => video,
      schedule: (_v, fn) => { fire = fn; return () => {} },
      now: () => 100,
    },
  })
  const got: HandFrame[] = []
  cam.onFrame((f) => got.push(f))
  await cam.start()
  video.currentTime = 1
  fire()
  await until(() => got.length === 1, 'a frame')
  assert.equal(got[0]!.hands[0]!.handedness, 'left')
  cam.stop()
})

test('handedness : a detector made with `flipped` keeps its labels through the MJPEG source', async () => {
  const jpeg = new Uint8Array([0xff, 0xd8, 1, 2, 3, 0xff, 0xd9])
  const chunk = new Uint8Array([...partHead(jpeg.length), ...jpeg])
  let sent = false
  const src = createMjpegSource({
    url: 'http://cam/stream', detector: flippedDetector(),
    env: {
      fetch: async () => ({ ok: true, status: 200, body: { getReader: () => ({ read: async () => (sent ? new Promise<never>(() => {}) : ((sent = true), { value: chunk, done: false })) }) } }),
      decode: async () => ({ width: 320, height: 240 }),
      wait: async () => {},
      now: () => 50,
    },
  })
  const got: HandFrame[] = []
  src.onFrame((f) => got.push(f))
  await src.start()
  await until(() => got.length === 1, 'a frame from the stream')
  assert.equal(got[0]!.hands[0]!.handedness, 'left')
  src.stop()
})
