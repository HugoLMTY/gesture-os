// MediaPipe as a detector: an optional peer dependency (`@mediapipe/tasks-vision` 1.4.0), loaded by a dynamic `import()` the
// first time a detector is needed, never at import time. The model and the WASM folder are settings (`hands.mediapipe`),
// served by the app by default (offline, no picture leaves the page); Google's address remains an option (`GOOGLE_MODELS`).
// HandLandmarker by default, GestureRecognizer as an option (`recognizer: true`), whose labels only ever confirm the fingers.
// A `Detector` is anything that finds hands in a picture: sources take one injected, tests use a fake. No picture is kept or sent.
import { defaultHandsConfig } from './config.ts'
import type { MediaPipeConfig } from './config.ts'
import { swapSide } from './source.ts'
import type { HandFrame, Handedness, Hand, Landmark } from './types.ts'

/** One hand as a detector reports it. `label` is MediaPipe's own: it assumes a MIRRORED picture (see `frameOf`). */
export interface DetectedHand {
  points: Landmark[]
  label: 'Left' | 'Right' | null
  score?: number
  category?: { name: string; score: number }
}
export interface Detector {
  /** The hands of one picture (a video, a canvas, an image bitmap); `t`: ms, increasing. */
  detect(image: unknown, t: number): DetectedHand[] | Promise<DetectedHand[]>
  close?(): void
  /** The labels in its results are for a flipped picture: a source keeps them (its own `flipped` option wins). */
  readonly flipped?: boolean
}

/**
 * Detected hands as a `HandFrame`. **Handedness**: MediaPipe's label is right for a mirrored (selfie) picture; our frames
 * are the camera's own, unflipped, so the label is swapped (`flipped: true` when the app really feeds a flipped picture:
 * then it is kept). The side is the user's real hand either way; the x flip for the user's view is the frame's `mirror`.
 */
export function frameOf(hands: DetectedHand[], t: number, aspect: number, opts: { flipped?: boolean; mirror?: boolean; source?: string } = {}): HandFrame {
  const out: Hand[] = hands.slice(0, 2).map((h) => {
    const label: Handedness | null = h.label === 'Left' ? 'left' : h.label === 'Right' ? 'right' : null
    const hand: Hand = { points: h.points, handedness: opts.flipped ? label : swapSide(label) }
    if (h.score !== undefined) hand.score = h.score
    if (h.category) hand.category = h.category
    return hand
  })
  return { t, aspect, ...(opts.mirror === undefined ? {} : { mirror: opts.mirror }), hands: out, ...(opts.source ? { source: opts.source } : {}) }
}

// ---- the module, structurally (the package is a peer: its types are not imported)
interface Category { categoryName?: string; displayName?: string; score?: number }
interface TasksResult { landmarks?: Landmark[][]; handedness?: Category[][]; handednesses?: Category[][]; gestures?: Category[][] }
interface TasksModel {
  detectForVideo?(image: unknown, ts: number): TasksResult
  recognizeForVideo?(image: unknown, ts: number): TasksResult
  close?(): void
}
export interface TasksVision {
  FilesetResolver: { forVisionTasks(wasmPath: string): Promise<unknown> }
  HandLandmarker: { createFromOptions(fileset: unknown, options: Record<string, unknown>): Promise<TasksModel> }
  GestureRecognizer: { createFromOptions(fileset: unknown, options: Record<string, unknown>): Promise<TasksModel> }
}

export interface MediaPipeDetectorOptions {
  settings?: Partial<MediaPipeConfig>
  /** Loads the module; default `import('@mediapipe/tasks-vision')`. Inject a fake in tests. */
  load?: () => Promise<TasksVision>
  /** The picture the app feeds is already flipped (see `frameOf`). */
  flipped?: boolean
}
export interface MediaPipeDetector extends Detector {
  /** Load the module and the model (once; a failure can be retried). Called by `detect` when needed. */
  ready(): Promise<void>
  readonly loaded: boolean
  /** The labels in this detector's results are for a flipped picture (`MediaPipeDetectorOptions.flipped`). */
  readonly flipped: boolean
}

export function createMediaPipeDetector(options: MediaPipeDetectorOptions = {}): MediaPipeDetector {
  const s: MediaPipeConfig = { ...defaultHandsConfig().mediapipe, ...options.settings }
  const load = options.load ?? (() => import('@mediapipe/tasks-vision') as unknown as Promise<TasksVision>)
  let model: TasksModel | null = null
  let loading: Promise<void> | null = null
  let lastTs = 0

  async function make(): Promise<TasksModel> {
    const mp = await load()
    const fileset = await mp.FilesetResolver.forVisionTasks(s.wasmUrl)
    const build = (delegate: 'GPU' | 'CPU'): Promise<TasksModel> => {
      const base = {
        baseOptions: { modelAssetPath: s.recognizer ? s.recognizerModelUrl : s.modelUrl, delegate },
        runningMode: 'VIDEO', numHands: s.numHands,
        minHandDetectionConfidence: s.minDetection, minHandPresenceConfidence: s.minPresence, minTrackingConfidence: s.minTracking,
      }
      return s.recognizer ? mp.GestureRecognizer.createFromOptions(fileset, base) : mp.HandLandmarker.createFromOptions(fileset, base)
    }
    if (s.delegate !== 'auto') return build(s.delegate)
    try { return await build('GPU') } catch { return build('CPU') }
  }

  return {
    ready() {
      if (model) return Promise.resolve()
      return (loading ??= make().then((m) => { model = m }).catch((e) => { loading = null; throw e }))
    },
    get loaded() { return model !== null },
    get flipped() { return options.flipped === true },
    async detect(image, t) {
      if (!model) await this.ready()
      // MediaPipe wants strictly increasing times
      lastTs = Math.max(lastTs + 1, Math.round(t))
      const r = s.recognizer ? model!.recognizeForVideo!(image, lastTs) : model!.detectForVideo!(image, lastTs)
      const sides = r.handedness ?? r.handednesses ?? []
      return (r.landmarks ?? []).map((points, i): DetectedHand => {
        const label = sides[i]?.[0]?.categoryName
        const gesture = r.gestures?.[i]?.[0]
        return {
          points: points.map((p) => ({ x: p.x, y: p.y, z: p.z })),
          label: label === 'Left' || label === 'Right' ? label : null,
          ...(sides[i]?.[0]?.score !== undefined ? { score: sides[i]![0]!.score } : {}),
          ...(gesture?.categoryName ? { category: { name: gesture.categoryName, score: gesture.score ?? 0 } } : {}),
        }
      })
    },
    close() { model?.close?.(); model = null; loading = null },
  }
}
