// An MJPEG stream (multipart/x-mixed-replace) as a hand source: the parser cuts the stream into JPEG pictures as the chunks
// arrive; the source decodes each one locally, gives it to the detector and drops it. Teardown's camera board (an ESP32-S3
// through a relay) and HomeSku's wall camera (a Pi Zero running ustreamer) are such streams. Two ways to read one:
//   'fetch' (default): `fetch` + a stream reader + this parser, one picture at a time (the latest wins, nothing piles up);
//   'img': an `<img>` pointed at the stream, drawn to a canvas of at most `maxWidth` px at `intervalMs`.
// No picture leaves the page: the stream comes in, only the points go to the recognizers.
// Failure is told, not hidden: no picture within `graceMs` of starting, or none for `stallMs` while live, sets the status to
// `error` with the code `stalled`; the source keeps retrying and goes `live` again when pictures come back.
// The parser is DOM-free and has no Node dependency; the source touches the DOM only through `MjpegEnv`.
import { createSourceBase } from './source.ts'
import type { HandSource } from './source.ts'
import type { Detector } from './mediapipe.ts'
import { frameOf } from './mediapipe.ts'


const enc = new TextEncoder()
export const BOUNDARY = 'frame'
export const MJPEG_TYPE = `multipart/x-mixed-replace; boundary=${BOUNDARY}`

/** The header of one picture in a stream we serve again (same as the camera's), for relays and tests. */
export function partHead(size: number): Uint8Array {
  return enc.encode(`\r\n--${BOUNDARY}\r\nContent-Type: image/jpeg\r\nContent-Length: ${size}\r\n\r\n`)
}

export const MAX_FRAME = 1_500_000

const MAX_HEAD = 4096
const CRLF2 = [13, 10, 13, 10]

function find(buf: Uint8Array, pat: number[], from = 0): number {
  outer: for (let i = from; i <= buf.length - pat.length; i++) {
    for (let j = 0; j < pat.length; j++) if (buf[i + j] !== pat[j]) continue outer
    return i
  }
  return -1
}

function ascii(buf: Uint8Array): string {
  let s = ''
  for (let i = 0; i < buf.length; i++) s += String.fromCharCode(buf[i])
  return s
}

export function createMjpegParser() {
  let buf = new Uint8Array(0)

  let need = -1

  const take = (n: number) => {
    const out = buf.slice(0, n)
    buf = buf.slice(n)
    return out
  }

  return {
    push(chunk: Uint8Array): Uint8Array[] {
      if (!chunk.length) return []
      const next = new Uint8Array(buf.length + chunk.length)
      next.set(buf)
      next.set(chunk, buf.length)
      buf = next
      const frames: Uint8Array[] = []
      for (;;) {
        if (need >= 0) {
          if (buf.length < need) break
          frames.push(take(need))
          need = -1
          continue
        }
        if (need === -2) {
          let end = -1
          for (let i = 2; i < buf.length - 1; i++) if (buf[i] === 0xff && buf[i + 1] === 0xd9) { end = i + 2; break }
          if (end < 0) {
            if (buf.length > MAX_FRAME) { buf = new Uint8Array(0); need = -1 }
            break
          }
          frames.push(take(end))
          need = -1
          continue
        }

        const end = find(buf, CRLF2)
        if (end < 0) {
          if (buf.length > MAX_HEAD) buf = buf.slice(buf.length - 3)
          break
        }
        const head = ascii(buf.subarray(0, end))
        buf = buf.slice(end + 4)
        const len = /content-length:\s*(\d+)/i.exec(head)
        if (len) {
          const n = Number(len[1])
          need = n > 0 && n <= MAX_FRAME ? n : -1
          if (need < 0) buf = new Uint8Array(0)
        } else if (/content-type:\s*image\/jpeg/i.test(head) || (buf[0] === 0xff && buf[1] === 0xd8)) need = -2
      }
      return frames
    },
    reset() {
      buf = new Uint8Array(0)
      need = -1
    },
  }
}

export interface ImageLike { width: number; height: number; close?(): void }
export interface MjpegEnv {
  fetch(url: string, init: { signal: AbortSignal; cache: string }): Promise<{ ok: boolean; status: number; body: { getReader(): { read(): Promise<{ value?: Uint8Array; done: boolean }> } } | null }>
  /** Decodes one JPEG (default: `createImageBitmap`). */
  decode(jpeg: Uint8Array): Promise<ImageLike>
  /** 'fetch' mode: an image at most `maxWidth` px wide, the same one when it already is (default: an OffscreenCanvas or a canvas where there is one, else the same image). */
  scale(image: ImageLike, maxWidth: number): ImageLike
  wait(ms: number, signal: AbortSignal): Promise<void>
  now(): number
  /** 'img' mode: an image element and a canvas. */
  createImage?(): { src: string; complete: boolean; naturalWidth: number; naturalHeight: number; onerror: (() => void) | null }
  createCanvas?(w: number, h: number): { getContext(kind: '2d'): { drawImage(img: unknown, x: number, y: number, w: number, h: number): void }; width: number; height: number }
  every?(fn: () => void, ms: number): () => void
}

export interface MjpegSourceOptions {
  url: string
  detector: Detector | (() => Detector | Promise<Detector>)
  mode?: 'fetch' | 'img'
  mirror?: boolean
  flipped?: boolean
  /** 'img' mode: the time between two pictures (66 ms). */
  intervalMs?: number
  /** Detect at most this many pictures a second (both modes; in 'img' mode it raises `intervalMs` if needed). Default: no cap. */
  maxFps?: number
  /** The widest picture given to the detector, px (960): 'img' draws to a canvas that wide, 'fetch' scales down a wider decoded image. */
  maxWidth?: number
  /** Status `error` / `stalled` when no picture was decoded within this long of starting (3000 ms). */
  graceMs?: number
  /** ... or when none came for this long while live (4000 ms). The source keeps retrying. */
  stallMs?: number
  env?: Partial<MjpegEnv>
}

function defaultEnv(): MjpegEnv {
  const g = globalThis as unknown as Record<string, any>
  return {
    fetch: (url, init) => g.fetch(url, init),
    decode: (jpeg) => g.createImageBitmap(new g.Blob([jpeg], { type: 'image/jpeg' })),
    scale: (image, maxWidth) => {
      if (image.width <= maxWidth) return image
      const w = maxWidth
      const h = Math.max(1, Math.round((image.height * w) / image.width))
      const canvas = g.OffscreenCanvas ? new g.OffscreenCanvas(w, h) : g.document?.createElement ? g.document.createElement('canvas') : null
      const ctx = canvas?.getContext?.('2d')
      if (!canvas || !ctx) return image
      canvas.width = w; canvas.height = h
      ctx.drawImage(image, 0, 0, w, h)
      return canvas
    },
    wait: (ms, signal) => new Promise<void>((done) => {
      const timer = setTimeout(done, ms)
      signal.addEventListener('abort', () => { clearTimeout(timer); done() }, { once: true })
    }),
    now: () => g.performance?.now() ?? Date.now(),
    createImage: () => { const img = new g.Image(); img.crossOrigin = 'anonymous'; return img },
    createCanvas: (w, h) => { const c = g.document.createElement('canvas'); c.width = w; c.height = h; return c },
    every: (fn, ms) => { const h = setInterval(fn, ms); (h as { unref?(): void }).unref?.(); return () => clearInterval(h) },
  }
}

export function createMjpegSource(options: MjpegSourceOptions): HandSource {
  const env: MjpegEnv = { ...defaultEnv(), ...options.env }
  const base = createSourceBase('mjpeg')
  let ac: AbortController | null = null

  const grace = options.graceMs ?? 3000
  const stall = options.stallMs ?? 4000
  const gap = options.maxFps && options.maxFps > 0 ? 1000 / options.maxFps : 0
  const maxWidth = options.maxWidth ?? 960
  // Pictures arriving tell `alive()`; a timer says when none did for too long. Retries go on while stalled.
  let stalled = false
  let aliveAt: number | null = null
  const connecting = () => { if (!stalled) base.set('connecting') }
  const alive = () => { aliveAt = env.now() }
  const live = () => { stalled = false; base.set('live') }
  function watch(signal: AbortSignal, since: number) {
    const stop = env.every!(() => {
      if (signal.aborted) return
      const now = env.now()
      if (aliveAt === null ? now - since >= grace : now - aliveAt >= stall) {
        stalled = true
        base.set('error', 'Camera stream stalled', 'stalled')
      }
    }, 250)
    signal.addEventListener('abort', stop, { once: true })
  }

  const frameFrom = (detector: Detector, hands: Awaited<ReturnType<Detector['detect']>>, t: number, w: number, h: number) =>
    frameOf(hands, t, w / Math.max(1, h), { mirror: options.mirror, flipped: options.flipped ?? detector.flipped, source: 'mjpeg' })

  async function runFetch(detector: Detector, signal: AbortSignal) {
    // one picture at a time: the newest waits for the one being read
    let latest: Uint8Array | null = null
    let busy = false
    let taken = -Infinity
    const next = async (): Promise<void> => {
      if (busy || !latest || signal.aborted) return
      busy = true
      const jpeg = latest
      latest = null
      try {
        const decoded = await env.decode(jpeg)
        let image = decoded
        try {
          if (signal.aborted) return
          image = env.scale(decoded, maxWidth)
          alive()
          const t = env.now()
          const hands = await detector.detect(image, t)
          if (!signal.aborted) { live(); base.emit(frameFrom(detector, hands, t, image.width, image.height)) }
        } finally { if (image !== decoded) image.close?.(); decoded.close?.() }
      } catch { /* an unreadable picture: the next one */ } finally {
        busy = false
        if (latest) void next()
      }
    }
    let retry = 0
    while (!signal.aborted) {
      if (base.source.status !== 'live') connecting()
      try {
        const res = await env.fetch(options.url, { signal, cache: 'no-store' })
        if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`)
        const reader = res.body.getReader()
        const parser = createMjpegParser()
        for (;;) {
          const { value, done } = await reader.read()
          if (done) break
          for (const jpeg of parser.push(value!)) {
            retry = 0
            const t = env.now()
            if (gap && t - taken < gap) { alive(); continue } // over the cap: the stream is alive, the picture is skipped
            taken = t
            latest = jpeg
            void next()
          }
        }
      } catch { /* cut: try again */ }
      if (signal.aborted) break
      connecting()
      await env.wait(Math.min(4000, 500 * 2 ** retry++), signal)
    }
  }

  async function runImg(detector: Detector, signal: AbortSignal) {
    const img = env.createImage!()
    let tries = 0
    let busy = false
    let failed = false // the stream ended: the image keeps its last picture, which must not count as alive
    const open = () => { failed = false; img.src = `${options.url}${options.url.includes('?') ? '&' : '?'}r=${tries++}` }
    img.onerror = () => { if (!signal.aborted) { failed = true; connecting(); void env.wait(3000, signal).then(() => { if (!signal.aborted) open() }) } }
    open()
    const stop = env.every!(async () => {
      if (busy || signal.aborted || failed || !img.complete || !img.naturalWidth) return
      busy = true
      try {
        alive()
        const w = Math.min(maxWidth, img.naturalWidth)
        const h = Math.round((img.naturalHeight * w) / img.naturalWidth)
        const canvas = env.createCanvas!(w, h)
        canvas.getContext('2d').drawImage(img, 0, 0, w, h)
        const t = env.now()
        const hands = await detector.detect(canvas, t)
        if (!signal.aborted) { live(); base.emit(frameFrom(detector, hands, t, w, h)) }
      } catch { /* a picture missed */ } finally { busy = false }
    }, Math.max(options.intervalMs ?? 66, gap))
    await new Promise<void>((done) => signal.addEventListener('abort', () => { stop(); img.src = ''; done() }, { once: true }))
  }

  return {
    ...base.source,
    get status() { return base.source.status },
    get error() { return base.source.error },
    get errorCode() { return base.source.errorCode },
    async start() {
      if (ac) return
      const mine = (ac = new AbortController())
      base.set('loading')
      let detector: Detector
      try { detector = typeof options.detector === 'function' ? await options.detector() : options.detector } catch (e) {
        if (ac === mine) { ac = null; base.set('error', `Hand tracking unavailable: ${e instanceof Error ? e.message : String(e)}`, 'detector') }
        return
      }
      if (mine.signal.aborted) return
      stalled = false
      aliveAt = null
      base.set('connecting')
      watch(mine.signal, env.now())
      void (options.mode === 'img' ? runImg(detector, mine.signal) : runFetch(detector, mine.signal))
    },
    stop() { ac?.abort(); ac = null; base.set('off') },
  }
}
