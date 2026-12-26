// The device camera as a hand source (`getUserMedia`, a `<video>` that is never put in the page's layout). Touches the DOM,
// but only through `CameraEnv`, which tests replace. No frame of the video leaves this function: each is given to the
// detector and dropped; only the 21 points per hand come out. Needs a secure context (https or localhost).
import { createSourceBase } from './source.ts'
import type { HandSource, SourceErrorCode } from './source.ts'
import type { Detector } from './mediapipe.ts'
import { frameOf } from './mediapipe.ts'

export interface VideoLike {
  srcObject: unknown
  muted: boolean
  playsInline: boolean
  videoWidth: number
  videoHeight: number
  readyState: number
  currentTime: number
  play(): Promise<void>
  remove?(): void
  requestVideoFrameCallback?(cb: () => void): unknown
}
export interface StreamLike { getTracks(): { stop(): void; addEventListener?(type: string, fn: () => void): void }[] }
export interface CameraEnv {
  getUserMedia(constraints: unknown): Promise<StreamLike>
  /** A video element, kept out of the way (Safari on iPad wants it in the page, inline and muted, to play it). */
  createVideo(): VideoLike
  /** Calls `fn` for the next picture (default: the video's own frame callback, else the next animation frame); returns a cancel. */
  schedule(video: VideoLike, fn: () => void): () => void
  now(): number
}

export interface CameraSourceOptions {
  /** A detector, or a function that makes it (called at `start`, so MediaPipe loads only then). */
  detector: Detector | (() => Detector | Promise<Detector>)
  /** Full `getUserMedia` constraints; when given they are used as they are (no `deviceId` handling, no fallback). */
  constraints?: unknown
  /** A camera to ask for (`{ deviceId: { exact } }` merged into the default video constraints). If it is gone
   *  (`NotFoundError` / `OverconstrainedError`) the device's default camera is used instead. Ignored with `constraints`. */
  deviceId?: string
  /** Detect at most this many pictures a second; the others are skipped before the detector. Default: no cap. */
  maxFps?: number
  /** The camera faces the person: x is flipped (default: the config's `mirror`, true). */
  mirror?: boolean
  /** The detector reads a flipped picture's labels (see `frameOf`). Default: the detector's `flipped`, else false. */
  flipped?: boolean
  env?: Partial<CameraEnv>
}

function defaultEnv(): CameraEnv {
  const g = globalThis as unknown as {
    navigator?: { mediaDevices?: { getUserMedia(c: unknown): Promise<StreamLike> } }
    document?: { createElement(tag: string): unknown; body: { append(el: unknown): void } }
    requestAnimationFrame?: (cb: () => void) => number
    cancelAnimationFrame?: (h: number) => void
  }
  return {
    getUserMedia: (c) => {
      const md = g.navigator?.mediaDevices
      if (!md?.getUserMedia) return Promise.reject(Object.assign(new Error('no camera API'), { name: 'NotSupportedError' }))
      return md.getUserMedia(c)
    },
    createVideo() {
      const video = g.document!.createElement('video') as VideoLike & { setAttribute(k: string, v: string): void; style: Record<string, string> }
      video.muted = true
      video.playsInline = true
      video.setAttribute('playsinline', '')
      video.setAttribute('aria-hidden', 'true')
      Object.assign(video.style, { position: 'fixed', left: '0', top: '0', width: '1px', height: '1px', opacity: '0', pointerEvents: 'none' })
      g.document!.body.append(video)
      return video
    },
    schedule(video, fn) {
      if (video.requestVideoFrameCallback) { let on = true; video.requestVideoFrameCallback(function again() { if (!on) return; fn(); video.requestVideoFrameCallback!(again) }); return () => { on = false } }
      let h = 0
      const loop = () => { fn(); h = g.requestAnimationFrame!(loop) }
      h = g.requestAnimationFrame!(loop)
      return () => g.cancelAnimationFrame?.(h)
    },
    now: () => (globalThis as { performance?: { now(): number } }).performance?.now() ?? Date.now(),
  }
}

const CODES: Record<string, SourceErrorCode> = {
  NotAllowedError: 'denied', SecurityError: 'denied',
  NotFoundError: 'no-camera', OverconstrainedError: 'no-camera',
  NotReadableError: 'busy', AbortError: 'busy',
  NotSupportedError: 'insecure',
}
const codeOf = (e: unknown): SourceErrorCode => CODES[(e as { name?: string })?.name ?? ''] ?? 'failed'

const REASONS: Record<string, string> = {
  NotAllowedError: 'Camera access refused (browser settings)',
  NotFoundError: 'No camera on this device',
  NotReadableError: 'Camera in use by another app',
  NotSupportedError: 'No camera API here (needs https or localhost)',
}

export function createCameraSource(options: CameraSourceOptions): HandSource {
  const env: CameraEnv = { ...defaultEnv(), ...options.env }
  const base = createSourceBase('camera')
  let run: { cancel: () => void; stop: () => void } | null = null

  async function start(): Promise<void> {
    if (run) return
    let stopped = false
    const cleanup: (() => void)[] = []
    run = { cancel: () => {}, stop: () => { stopped = true; for (const f of cleanup.splice(0)) f() } }
    const self = run
    base.set('loading')
    // ask for the camera at once (the browser's consent answers the touch), load the detector meanwhile
    const video0 = { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30, max: 30 } }
    const open = async (): Promise<StreamLike> => {
      if (options.constraints !== undefined || !options.deviceId) return env.getUserMedia(options.constraints ?? { audio: false, video: video0 })
      try { return await env.getUserMedia({ audio: false, video: { ...video0, deviceId: { exact: options.deviceId } } }) } catch (e) {
        const name = (e as { name?: string })?.name
        if (name !== 'OverconstrainedError' && name !== 'NotFoundError') throw e
        return env.getUserMedia({ audio: false, video: video0 }) // the device is gone: the default camera
      }
    }
    const asked = open()
    asked.catch(() => {})
    let detector: Detector
    try {
      detector = typeof options.detector === 'function' ? await options.detector() : options.detector
    } catch (e) {
      asked.then((s) => s.getTracks().forEach((t) => t.stop()), () => {})
      if (!stopped) base.set('error', `Hand tracking unavailable: ${e instanceof Error ? e.message : String(e)}`, 'detector')
      run = null
      return
    }
    base.set('connecting')
    let stream: StreamLike
    try { stream = await asked } catch (e) {
      if (!stopped) base.set('error', REASONS[(e as { name?: string })?.name ?? ''] ?? 'Camera unavailable', codeOf(e))
      run = null
      return
    }
    cleanup.push(() => stream.getTracks().forEach((t) => t.stop()))
    if (stopped) { self.stop(); return }
    const video = env.createVideo()
    video.srcObject = stream
    cleanup.push(() => { video.srcObject = null; video.remove?.() })
    // the camera unplugged or taken by another app: say so, the app can start again
    stream.getTracks()[0]?.addEventListener?.('ended', () => { if (!stopped) { self.stop(); run = null; base.set('error', 'Camera disconnected', 'disconnected') } })
    try { await video.play() } catch {
      if (!stopped) base.set('error', 'The camera video does not start', 'no-video')
      self.stop(); run = null
      return
    }
    if (stopped) return
    let last = -1
    let busy = false
    let taken = -Infinity
    const gap = options.maxFps && options.maxFps > 0 ? 1000 / options.maxFps : 0
    const each = async () => {
      if (stopped || busy || video.readyState < 2 || video.currentTime === last || !video.videoWidth) return
      const t = env.now()
      if (gap && t - taken < gap) return
      taken = t
      last = video.currentTime
      busy = true
      try {
        const hands = await detector.detect(video, t)
        if (stopped) return
        base.set('live')
        base.emit(frameOf(hands, t, video.videoWidth / Math.max(1, video.videoHeight), { mirror: options.mirror, flipped: options.flipped ?? detector.flipped, source: 'camera' }))
      } catch { /* a picture missed: the next one */ } finally { busy = false }
    }
    cleanup.push(env.schedule(video, () => { void each() }))
  }

  return {
    ...base.source,
    get status() { return base.source.status },
    get error() { return base.source.error },
    get errorCode() { return base.source.errorCode },
    start,
    stop() { const r = run; run = null; r?.stop(); base.set('off') },
  }
}
