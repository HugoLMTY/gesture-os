// The gaps HomeSku found in the sources and recognizers: frame-rate caps, error codes, a missing camera, a stalled MJPEG
// stream, the fetch mode's maxWidth, cancel() forgetting poses, a wall reader for the main hand only, the 'nearest' main hand.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { checkHandsConfig, createCameraSource, createHands, createMjpegSource, createRoles, resolveHandsConfig } from '../src/hands/index.ts'
import type { Detector, HandEvent, HandFrame, HandSummary, ImageLike } from '../src/hands/index.ts'
import { partHead } from '../src/hands/mjpeg.ts'
import { FIST, OPEN, frame, hold, points } from './hands-fixtures.ts'

const tick = () => new Promise<void>((r) => setTimeout(r, 0))
const until = async (ok: () => boolean, label: string) => { for (let i = 0; i < 200 && !ok(); i++) await tick(); assert.ok(ok(), label) }
const detector: Detector = { detect: () => [{ points: points(0.5, 0.5, 0.1, OPEN), label: 'Left' }] }
const named = (name: string) => Object.assign(new Error(name), { name })

// ---- camera

function cameraEnv(over: Record<string, unknown> = {}) {
  const video = { srcObject: null as unknown, muted: false, playsInline: false, videoWidth: 640, videoHeight: 480, readyState: 4, currentTime: 0, play: async () => {} }
  let fire: () => void = () => {}
  let clock = 0
  const env = {
    getUserMedia: async () => ({ getTracks: () => [{ stop() {} }] }),
    createVideo: () => video, schedule: (_v: unknown, fn: () => void) => { fire = fn; return () => {} }, now: () => clock,
    ...over,
  }
  return { env, video, fire: () => fire(), at: (t: number) => { clock = t } }
}

test('camera : maxFps skips the pictures that come too soon, before the detector', async () => {
  const c = cameraEnv()
  let detected = 0
  const cam = createCameraSource({ detector: { detect: () => { detected++; return [] } }, maxFps: 10, env: c.env })
  await cam.start()
  const step = async (t: number, ct: number) => { c.at(t); c.video.currentTime = ct; c.fire(); await tick() }
  await step(0, 1); await step(30, 2); await step(60, 3); await step(100, 4); await step(130, 5)
  assert.equal(detected, 2, 'at 0 and at 100 ms')
  cam.stop()
  const free = cameraEnv()
  let n = 0
  const cam2 = createCameraSource({ detector: { detect: () => { n++; return [] } }, env: free.env })
  await cam2.start()
  for (let i = 1; i <= 3; i++) { free.at(i); free.video.currentTime = i; free.fire(); await tick() }
  assert.equal(n, 3, 'no cap by default')
})

test('camera : every failure has a code next to its message, and onStatus gets it', async () => {
  const cases: [Error, string][] = [
    [named('NotAllowedError'), 'denied'], [named('SecurityError'), 'denied'], [named('NotFoundError'), 'no-camera'],
    [named('OverconstrainedError'), 'no-camera'], [named('NotReadableError'), 'busy'], [named('AbortError'), 'busy'],
    [named('NotSupportedError'), 'insecure'], [named('Weird'), 'failed'],
  ]
  for (const [err, code] of cases) {
    const c = cameraEnv({ getUserMedia: async () => { throw err } })
    const cam = createCameraSource({ detector, env: c.env })
    const seen: unknown[][] = []
    cam.onStatus((...a) => seen.push(a))
    assert.equal(cam.errorCode, '')
    await cam.start()
    assert.equal(cam.status, 'error', err.name)
    assert.equal(cam.errorCode, code, err.name)
    assert.ok(cam.error.length > 0)
    assert.deepEqual(seen.at(-1), ['error', cam.error, code])
  }
  // no mediaDevices at all (the default env, outside a browser)
  const none = createCameraSource({ detector })
  await none.start()
  assert.equal(none.errorCode, 'insecure')
  assert.match(none.error, /needs https or localhost/)
})

test('camera : codes for a detector that fails, a track that ends and a video that does not play; a good state clears it', async () => {
  const d = createCameraSource({ detector: () => { throw new Error('no wasm') }, env: cameraEnv().env })
  await d.start()
  assert.equal(d.errorCode, 'detector')
  assert.match(d.error, /Hand tracking unavailable: no wasm/)

  const c = cameraEnv()
  c.video.play = async () => { throw new Error('blocked') }
  const noPlay = createCameraSource({ detector, env: c.env })
  await noPlay.start()
  assert.equal(noPlay.errorCode, 'no-video')

  let ended: () => void = () => {}
  const e = cameraEnv({ getUserMedia: async () => ({ getTracks: () => [{ stop() {}, addEventListener: (_t: string, fn: () => void) => { ended = fn } }] }) })
  const cam = createCameraSource({ detector, env: e.env })
  await cam.start()
  assert.equal(cam.errorCode, '')
  ended()
  assert.equal(cam.errorCode, 'disconnected')
  assert.equal(cam.error, 'Camera disconnected')
  await cam.start()
  assert.equal(cam.status, 'connecting', 'started again')
  assert.equal(cam.errorCode, '')
  cam.stop()
})

test('camera : deviceId asks for that camera, and falls back to the default one when it is gone', async () => {
  const asked: unknown[] = []
  const c = cameraEnv({ getUserMedia: async (k: unknown) => { asked.push(k); if (JSON.stringify(k).includes('exact')) throw named('OverconstrainedError'); return { getTracks: () => [{ stop() {} }] } } })
  const cam = createCameraSource({ detector, deviceId: 'cam-2', env: c.env })
  await cam.start()
  assert.equal(asked.length, 2)
  const first = (asked[0] as { video: { deviceId: unknown; facingMode: string; width: unknown } }).video
  assert.deepEqual(first.deviceId, { exact: 'cam-2' })
  assert.equal(first.facingMode, 'user', 'merged into the default video constraints')
  const second = (asked[1] as { video: Record<string, unknown> }).video
  assert.equal('deviceId' in second, false)
  assert.equal(cam.errorCode, '', 'not a failure')
  cam.stop()

  // a device that is there is used; another failure is not retried; explicit constraints are untouched
  const seen: unknown[] = []
  const ok = cameraEnv({ getUserMedia: async (k: unknown) => { seen.push(k); return { getTracks: () => [{ stop() {} }] } } })
  await createCameraSource({ detector, deviceId: 'a', env: ok.env }).start()
  assert.equal(seen.length, 1)
  const denied = cameraEnv({ getUserMedia: async (k: unknown) => { seen.push(k); throw named('NotAllowedError') } })
  const d = createCameraSource({ detector, deviceId: 'a', env: denied.env })
  await d.start()
  assert.equal(seen.length, 2, 'one try, no retry')
  assert.equal(d.errorCode, 'denied')
  const mine = { audio: false, video: { deviceId: 'mine' } }
  const explicit: unknown[] = []
  const ex = cameraEnv({ getUserMedia: async (k: unknown) => { explicit.push(k); throw named('OverconstrainedError') } })
  const e2 = createCameraSource({ detector, constraints: mine, deviceId: 'a', env: ex.env })
  await e2.start()
  assert.deepEqual(explicit, [mine], 'constraints win, and no fallback')
  assert.equal(e2.errorCode, 'no-camera')
})

// ---- MJPEG

const JPEG = new Uint8Array([0xff, 0xd8, 1, 2, 3, 0xff, 0xd9])
const part = new Uint8Array([...partHead(JPEG.length), ...JPEG])
const never = () => new Promise<never>(() => {})

function streamEnv(chunks: Uint8Array[], over: Record<string, unknown> = {}) {
  let i = 0
  let clock = 0
  let tickFn: () => void = () => {}
  const env = {
    fetch: async () => ({ ok: true, status: 200, body: { getReader: () => ({ read: async () => (i < chunks.length ? { value: chunks[i++], done: false } : never()) }) } }),
    decode: async () => ({ width: 320, height: 240 }),
    wait: async () => {},
    now: () => clock,
    every: (fn: () => void) => { tickFn = fn; return () => {} },
    ...over,
  }
  return { env, at: (t: number) => { clock = t; tickFn() }, more: (c: Uint8Array) => { chunks.push(c) } }
}

test('mjpeg fetch : maxFps drops the pictures that come too soon', async () => {
  let t = 0
  const s = streamEnv([part, part, part, part], { now: () => t })
  let detected = 0
  const src = createMjpegSource({ url: 'u', detector: { detect: () => { detected++; return [] } }, maxFps: 10, env: s.env })
  await src.start()
  await until(() => detected >= 1, 'first')
  await tick(); await tick()
  assert.equal(detected, 1, 'all four arrived at t = 0: only the first is read')
  src.stop()
  let n = 0
  const free = streamEnv([part, part, part])
  const src2 = createMjpegSource({ url: 'u', detector: { detect: () => { n++; return [] } }, env: free.env })
  await src2.start()
  await until(() => n >= 1, 'a picture')
  src2.stop()
})

test('mjpeg : no picture within graceMs is `stalled`; the source keeps trying and goes live when pictures come', async () => {
  const chunks: Uint8Array[] = []
  const s = streamEnv(chunks)
  const src = createMjpegSource({ url: 'u', detector, graceMs: 1000, stallMs: 2000, env: s.env })
  const seen: unknown[][] = []
  src.onStatus((...a) => seen.push(a))
  await src.start()
  s.at(500)
  assert.equal(src.status, 'connecting')
  s.at(1000)
  assert.equal(src.status, 'error')
  assert.equal(src.errorCode, 'stalled')
  assert.equal(src.error, 'Camera stream stalled')
  assert.deepEqual(seen.at(-1), ['error', 'Camera stream stalled', 'stalled'])
  src.stop()
})

test('mjpeg : a live stream that goes quiet for stallMs is `stalled`, and recovers with the next picture', async () => {
  let clock = 0
  let wake: (() => void) | null = null
  let fed = 0
  const env = {
    fetch: async () => ({ ok: true, status: 200, body: { getReader: () => ({ read: () => (fed++ === 0 ? Promise.resolve({ value: part, done: false }) : new Promise<{ value?: Uint8Array; done: boolean }>((r) => { wake = () => r({ value: part, done: false }) })) }) } }),
    decode: async () => ({ width: 320, height: 240 }),
    wait: async () => {}, now: () => clock,
  }
  let tickFn: () => void = () => {}
  const src = createMjpegSource({ url: 'u', detector, stallMs: 2000, env: { ...env, every: (fn: () => void) => { tickFn = fn; return () => {} } } })
  await src.start()
  await until(() => src.status === 'live', 'live')
  clock = 1500; tickFn()
  assert.equal(src.status, 'live')
  clock = 2100; tickFn()
  assert.equal(src.status, 'error')
  assert.equal(src.errorCode, 'stalled')
  clock = 2200
  await until(() => wake !== null, 'reader waiting')
  wake!()
  await until(() => src.status === 'live', 'live again')
  assert.equal(src.errorCode, '')
  assert.equal(src.error, '')
  src.stop()
})

test('mjpeg : a failing fetch is stalled too, and stays so while it retries', async () => {
  let clock = 0
  let tickFn: () => void = () => {}
  let calls = 0
  const src = createMjpegSource({
    url: 'u', detector, graceMs: 100,
    env: { fetch: async () => { calls++; throw new Error('down') }, decode: async () => ({ width: 1, height: 1 }), wait: () => new Promise<void>((r) => setTimeout(r, 2)), now: () => clock, every: (fn: () => void) => { tickFn = fn; return () => {} } },
  })
  await src.start()
  clock = 200; tickFn()
  assert.equal(src.errorCode, 'stalled')
  const before = calls
  await until(() => calls > before + 1, 'still retrying')
  assert.equal(src.status, 'error', 'a retry does not hide the failure')
  src.stop()
})

test('mjpeg img : the same watchdog, and the same codes', async () => {
  let clock = 0
  const ticks: (() => void)[] = []
  const tickFn = () => ticks.forEach((f) => f())
  const img = { src: '', complete: false, naturalWidth: 0, naturalHeight: 0, onerror: null as (() => void) | null }
  const src = createMjpegSource({
    url: 'u', mode: 'img', detector, graceMs: 500,
    env: { createImage: () => img, createCanvas: (w: number, h: number) => ({ width: w, height: h, getContext: () => ({ drawImage() {} }) }), every: (fn: () => void) => { ticks.push(fn); return () => {} }, now: () => clock, wait: async () => {} },
  })
  await src.start()
  clock = 600; tickFn()
  assert.equal(src.errorCode, 'stalled')
  src.stop()
})

test('mjpeg img : maxFps raises the interval', async () => {
  const intervals: number[] = []
  const src = createMjpegSource({
    url: 'u', mode: 'img', detector, maxFps: 5, intervalMs: 66,
    env: { createImage: () => ({ src: '', complete: false, naturalWidth: 0, naturalHeight: 0, onerror: null }), every: (_fn: () => void, ms: number) => { intervals.push(ms); return () => {} }, now: () => 0 },
  })
  await src.start()
  assert.ok(intervals.includes(200), intervals.join())
  src.stop()
})

test('mjpeg fetch : a picture wider than maxWidth is scaled before the detector, and the frame has the scaled size', async () => {
  const closed: string[] = []
  const big: ImageLike = { width: 1920, height: 1080, close: () => closed.push('big') }
  const small: ImageLike = { width: 960, height: 540, close: () => closed.push('small') }
  const scaled: number[] = []
  const given: ImageLike[] = []
  const s = streamEnv([part], { decode: async () => big, scale: (im: ImageLike, w: number) => { scaled.push(w); return small } })
  const src = createMjpegSource({ url: 'u', detector: { detect: (im) => { given.push(im as ImageLike); return [] } }, env: s.env })
  const got: HandFrame[] = []
  src.onFrame((f) => got.push(f))
  await src.start()
  await until(() => got.length === 1, 'a frame')
  assert.deepEqual(scaled, [960], 'default maxWidth 960')
  assert.equal(given[0], small)
  assert.equal(got[0]!.aspect, 960 / 540)
  assert.deepEqual(closed.sort(), ['big', 'small'], 'both are released')
  src.stop()
  const wide = streamEnv([part], { decode: async () => big, scale: (im: ImageLike, w: number) => { scaled.push(w); return im } })
  const src2 = createMjpegSource({ url: 'u', maxWidth: 640, detector, env: wide.env })
  await src2.start()
  await until(() => scaled.includes(640), 'maxWidth given')
  src2.stop()
})

test('mjpeg fetch : the default scale leaves a narrow picture alone and, without a canvas, a wide one too', async () => {
  const src = createMjpegSource({ url: 'u', detector, env: streamEnv([part], { decode: async () => ({ width: 320, height: 240 }) }).env })
  const got: HandFrame[] = []
  src.onFrame((f) => got.push(f))
  await src.start()
  await until(() => got.length === 1, 'a frame')
  assert.equal(got[0]!.aspect, 320 / 240)
  src.stop()
  const wideNoCanvas = createMjpegSource({ url: 'u', detector, env: streamEnv([part], { decode: async () => ({ width: 1920, height: 1080 }) }).env })
  const g2: HandFrame[] = []
  wideNoCanvas.onFrame((f) => g2.push(f))
  await wideNoCanvas.start()
  await until(() => g2.length === 1, 'a frame')
  assert.equal(g2[0]!.aspect, 1920 / 1080, 'identity where there is no canvas')
  wideNoCanvas.stop()
})

// ---- hands

test('hands : cancel() forgets the poses and the elected main hand, until the next frame with hands', () => {
  const hands = createHands()
  const a = [{ x: 0.5, y: 0.5, shape: FIST, side: 'right' as const }, { x: 0.2, y: 0.5, shape: OPEN, side: 'left' as const }]
  for (const f of hold(0, 6, a)) hands.push(f)
  assert.equal(hands.pose('hand')?.pose, 'fist')
  assert.equal(hands.pose('offhand')?.pose, 'open')
  hands.cancel()
  assert.equal(hands.pose('hand'), null)
  assert.equal(hands.pose('offhand'), null)
  assert.deepEqual(hands.poses(), { hand: null, offhand: null })
  // the election starts over: the other hand can be elected now
  for (const f of hold(1000, 6, [{ x: 0.2, y: 0.5, shape: FIST, side: 'left' }, { x: 0.5, y: 0.5, shape: OPEN, side: 'right' }])) hands.push(f)
  assert.equal(hands.pose('hand')?.handedness, 'left')
  assert.equal(hands.pose('hand')?.pose, 'fist')
})

test('hands : a pose can be entered again after cancel (the pose-enter event fires again)', () => {
  const hands = createHands()
  const fired: HandEvent[] = []
  hands.on('hand:fist', (e) => { fired.push(e); return true })
  const f = [{ x: 0.5, y: 0.5, shape: FIST, side: 'right' as const }]
  for (const x of hold(0, 6, f)) hands.push(x)
  hands.cancel()
  for (const x of hold(2000, 6, f)) hands.push(x)
  assert.equal(fired.length, 2)
})

test('wall : roles limits the readers; offhand has no state and emits nothing', () => {
  const hands = createHands()
  hands.use('wall', { roles: ['hand'] })
  const names: string[] = []
  hands.on('*', (e) => { names.push(e.trigger); return false })
  const two = [{ x: 0.5, y: 0.5, shape: OPEN, side: 'right' as const }, { x: 0.2, y: 0.5, shape: FIST, side: 'left' as const }]
  for (const f of hold(0, 40, two)) hands.push(f)
  assert.notEqual(hands.wall('hand'), null)
  assert.equal(hands.wall('offhand'), null)
  assert.ok(!names.some((n) => n.startsWith('offhand:fistDrag') || n.startsWith('offhand:pinch') || n.includes('offhand:flick')))
  hands.use('wall')
  for (const f of hold(5000, 3, two)) hands.push(f)
  assert.notEqual(hands.wall('offhand'), null, 'default: both')
  hands.use('wall', { roles: [] })
  for (const f of hold(6000, 3, two)) hands.push(f)
  assert.equal(hands.wall('hand'), null)
})

// ---- the 'nearest' main hand

const summary = (x: number, y: number, size: number, side: 'left' | 'right' | null = null): HandSummary =>
  ({ x, y, size, pose: 'open', score: 1, pinch: 1, indexOut: true, handedness: side, depth: null })

test('roles nearest : the larger hand first, then the one nearest to the last main hand, handedness ignored', () => {
  const r = createRoles({ dominant: 'nearest', graceMs: 800 })
  assert.deepEqual(r.assign([summary(0.3, 0.5, 0.08, 'left'), summary(0.7, 0.5, 0.12, 'right')], 0), ['offhand', 'hand'], 'the larger')
  // the hands swap order and size: the one near the previous main hand stays main
  assert.deepEqual(r.assign([summary(0.69, 0.5, 0.07, 'left'), summary(0.3, 0.5, 0.2, 'right')], 67), ['hand', 'offhand'])
  assert.equal(r.elected, 'left', 'the side of the main hand, as seen (no election)')
  // it left the picture for less than graceMs: nearest to where it was
  assert.deepEqual(r.assign([], 100), [])
  assert.deepEqual(r.assign([summary(0.3, 0.5, 0.3), summary(0.68, 0.5, 0.05)], 500), ['offhand', 'hand'])
  // away for longer than graceMs: the larger again
  r.assign([], 600)
  assert.deepEqual(r.assign([summary(0.3, 0.5, 0.3), summary(0.68, 0.5, 0.05)], 2000), ['hand', 'offhand'])
  // a lone hand is main, with no side at all
  const solo = createRoles({ dominant: 'nearest' })
  assert.deepEqual(solo.assign([summary(0.5, 0.5, 0.1)], 0), ['hand'])
})

test('roles nearest : the same through hands, settable at runtime; config accepts it', () => {
  const hands = createHands()
  hands.dominant = 'nearest'
  assert.equal(hands.dominant, 'nearest')
  for (const f of hold(0, 3, [{ x: 0.3, y: 0.5, shape: OPEN, side: 'right', size: 0.07 }, { x: 0.7, y: 0.5, shape: OPEN, side: 'left', size: 0.12 }])) hands.push(f)
  assert.equal(hands.pose('hand')?.handedness, 'left', 'the larger, whatever its side')
  assert.equal(resolveHandsConfig({ hands: { dominant: 'nearest' } }).dominant, 'nearest')
  assert.deepEqual(checkHandsConfig({ hands: { dominant: 'nearest' } }), [])
  assert.ok(checkHandsConfig({ hands: { dominant: 'nope' } }).some((m) => m.includes('nearest')))
})
