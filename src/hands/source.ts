// Interchangeable hand sources. A source produces `HandFrame`s; `hands.attach(source)` feeds them to the recognizers.
// This file is DOM-free: the interface, a base the other sources share, and the network source (points received from
// somewhere else: an iPhone's Vision, a relay, a test). The device camera and the MJPEG stream are in camera.ts and
// mjpeg.ts (they touch the DOM), MediaPipe in mediapipe.ts.
//
// Privacy rule, for every source: no image ever leaves the page. A source reads pictures locally to find 21 points per
// hand; only those points travel (and only if the app sends them). Nothing here uploads, stores or draws a picture.
import { normalizeFrame } from './frame.ts'
import { frameFromPhone, parsePhoneHands } from './phone.ts'
import type { HandRange } from './phone.ts'
import type { HandFrame, Handedness } from './types.ts'

export type SourceStatus = 'off' | 'loading' | 'connecting' | 'live' | 'error'

export interface HandSource {
  readonly kind: string
  readonly status: SourceStatus
  /** Why it is in error (a short message), '' otherwise. */
  readonly error: string
  start(): Promise<void>
  stop(): void
  onFrame(fn: (frame: HandFrame) => void): () => void
  onStatus(fn: (status: SourceStatus, error: string) => void): () => void
}

/** What the sources share: listeners, status. */
export function createSourceBase(kind: string): {
  source: Pick<HandSource, 'kind' | 'status' | 'error' | 'onFrame' | 'onStatus'>
  emit(frame: HandFrame): void
  set(status: SourceStatus, error?: string): void
} {
  const frames = new Set<(f: HandFrame) => void>()
  const statuses = new Set<(s: SourceStatus, e: string) => void>()
  let status: SourceStatus = 'off'
  let error = ''
  return {
    source: {
      kind,
      get status() { return status },
      get error() { return error },
      onFrame(fn) { frames.add(fn); return () => frames.delete(fn) },
      onStatus(fn) { statuses.add(fn); return () => statuses.delete(fn) },
    },
    emit(frame) {
      for (const fn of [...frames]) { try { fn(frame) } catch (e) { console.error(e) } }
    },
    set(next, message = '') {
      if (next === status && message === error) return
      status = next
      error = message
      for (const fn of [...statuses]) { try { fn(status, error) } catch (e) { console.error(e) } }
    },
  }
}

/** The handedness of a detector that reports the label for a mirrored picture (MediaPipe) on an unflipped frame: swapped. */
export const swapSide = (side: Handedness | null): Handedness | null => (side === 'left' ? 'right' : side === 'right' ? 'left' : null)

export interface NetworkSource extends HandSource {
  /** Push a frame received from the network (already in the common format). It is re-read by `normalizeFrame`, so a
   *  malformed one is dropped; returns whether it was taken. */
  push(frame: unknown): boolean
  /** Push an iPhone's Vision message (`{ type: 'hands', … }`): same path, same classifier. `now`: ms on the receiver's clock. */
  pushPhone(message: unknown, now: number): boolean
}
export interface NetworkSourceOptions {
  /** `'as-reported'` (default): the points' sender says the user's real hand. `'swap'`: the sender reports MediaPipe-style labels of a mirrored picture. */
  handedness?: 'as-reported' | 'swap'
  /** For phone messages: the wrist depth range kept, default 0.5-3.5 m, `null` for no filter. */
  range?: HandRange | null
}

/** Points received from the network. Starts at once (nothing to load); `stop()` stops taking frames. */
export function createNetworkSource(options: NetworkSourceOptions = {}): NetworkSource {
  const base = createSourceBase('network')
  let on = false
  const give = (frame: HandFrame | null): boolean => {
    if (!on || !frame) return false
    const f = options.handedness === 'swap' ? { ...frame, hands: frame.hands.map((h) => ({ ...h, handedness: swapSide(h.handedness) })) } : frame
    base.emit(f)
    return true
  }
  return {
    ...base.source,
    get status() { return base.source.status },
    get error() { return base.source.error },
    async start() { on = true; base.set('live') },
    stop() { on = false; base.set('off') },
    push(frame) { return give(normalizeFrame(frame)) },
    pushPhone(message, now) {
      const m = parsePhoneHands(message)
      return give(m ? normalizeFrame(frameFromPhone(m, now, { range: options.range })) : null)
    },
  }
}
