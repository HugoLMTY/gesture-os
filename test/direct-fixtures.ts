// An in-memory WebRTC for the direct transport tests: two fakes connect once each has the other's description and
// has received a candidate of the other. Switches make an attempt fail, stall, or lose its messages.
import type { RTCDataChannelLike, RTCPeerConnectionCtor, RTCPeerConnectionLike } from '../src/transport/direct.ts'

export class FakeChannel implements RTCDataChannelLike {
  readyState = 'connecting'
  bufferedAmount = 0
  onopen: ((ev: unknown) => void) | null = null
  onclose: ((ev: unknown) => void) | null = null
  onerror: ((ev: unknown) => void) | null = null
  onmessage: ((ev: unknown) => void) | null = null
  twin: FakeChannel | null = null
  sent: string[] = []
  private rtc: FakeRtc
  constructor(rtc: FakeRtc) { this.rtc = rtc }
  send(data: string): void {
    if (this.readyState !== 'open') throw new Error('InvalidStateError')
    this.sent.push(data)
    const twin = this.twin
    if (this.rtc.drop || !twin) return
    queueMicrotask(() => twin.onmessage?.({ data }))
  }
  open() { this.readyState = 'open'; this.onopen?.({}) }
  /** Closes this end and tells the other, as a real channel does. */
  close(): void {
    if (this.readyState === 'closed') return
    this.readyState = 'closed'
    const twin = this.twin
    queueMicrotask(() => this.onclose?.({}))
    if (twin) queueMicrotask(() => { if (twin.readyState !== 'closed') { twin.readyState = 'closed'; twin.onclose?.({}) } })
  }
}

export class FakePC implements RTCPeerConnectionLike {
  connectionState = 'new'
  onicecandidate: ((ev: unknown) => void) | null = null
  ondatachannel: ((ev: unknown) => void) | null = null
  onconnectionstatechange: ((ev: unknown) => void) | null = null
  closed = false
  local: { type: string; sdp?: string } | null = null
  remote: FakePC | null = null
  gotCandidate = false
  channel: FakeChannel | null = null
  readonly n: number
  readonly rtc: FakeRtc
  readonly config?: unknown
  constructor(rtc: FakeRtc, config?: unknown) { this.rtc = rtc; this.config = config; this.n = rtc.instances.length; rtc.instances.push(this) }
  async createOffer() { return { type: 'offer', sdp: `fake:${this.n}` } }
  async createAnswer() { return { type: 'answer', sdp: `fake:${this.n}` } }
  async setLocalDescription(d: { type: string; sdp?: string }) {
    this.local = d
    queueMicrotask(() => { if (!this.closed) this.onicecandidate?.({ candidate: { candidate: `cand:${this.n}`, sdpMid: '0', sdpMLineIndex: 0 } }) })
    this.maybeConnect()
  }
  async setRemoteDescription(d: { sdp?: string }) {
    const m = /^fake:(\d+)$/.exec(d.sdp ?? '')
    if (!m) throw new Error('bad sdp')
    this.remote = this.rtc.instances[Number(m[1])]
    this.maybeConnect()
  }
  async addIceCandidate(c: { candidate: string }) {
    if (!/^cand:\d+$/.test(c.candidate)) throw new Error('bad candidate')
    this.gotCandidate = true
    this.maybeConnect()
  }
  createDataChannel() { return (this.channel = new FakeChannel(this.rtc)) }
  close() {
    if (this.closed) return
    this.closed = true
    this.connectionState = 'closed'
    this.channel?.close()
  }
  private ready(): boolean { return !this.closed && !!this.local && !!this.remote && this.remote.local !== null && this.gotCandidate }
  private maybeConnect() {
    const other = this.remote
    if (!other || !this.ready() || !other.ready() || this.rtc.mode === 'stall') return
    if (this.connectionState === 'connected' || other.connectionState === 'connected') return
    const [offerer, answerer] = this.channel ? [this, other] : [other, this]
    if (!offerer.channel) return
    if (this.rtc.mode === 'fail') {
      for (const pc of [this, other]) { pc.connectionState = 'failed'; pc.onconnectionstatechange?.({}) }
      return
    }
    this.connectionState = other.connectionState = 'connected'
    const dc = new FakeChannel(this.rtc)
    dc.twin = offerer.channel; offerer.channel.twin = dc
    answerer.channel = dc
    queueMicrotask(() => {
      if (offerer.closed || answerer.closed) return
      answerer.ondatachannel?.({ channel: dc })
      offerer.channel?.open()
      dc.open()
    })
  }
}

export class FakeRtc {
  instances: FakePC[] = []
  mode: 'ok' | 'fail' | 'stall' = 'ok'
  drop = false
  readonly Ctor: RTCPeerConnectionCtor
  constructor() {
    const rtc = this
    this.Ctor = class extends FakePC { constructor(config?: unknown) { super(rtc, config) } }
  }
  /** Connections not closed. */
  get live() { return this.instances.filter((p) => !p.closed) }
  /** Channels open (offerer ends). */
  get openChannels() { return this.instances.filter((p) => !p.closed && p.channel?.readyState === 'open').length }
}

export const createFakeRtc = (): FakeRtc => new FakeRtc()

/** A manual clock for `now`, `setTimer`, `clearTimer`: nothing runs until `advance`. */
export function createFakeClock() {
  let t = 1000
  let seq = 0
  const timers = new Map<number, { at: number; fn: () => void }>()
  return {
    now: () => t,
    setTimer: (fn: () => void, ms: number): unknown => { const id = ++seq; timers.set(id, { at: t + ms, fn }); return id },
    clearTimer: (h: unknown) => { timers.delete(h as number) },
    get pending() { return timers.size },
    advance(ms: number) {
      const end = t + ms
      for (;;) {
        const next = [...timers.entries()].filter(([, v]) => v.at <= end).sort((a, b) => a[1].at - b[1].at)[0]
        if (!next) break
        timers.delete(next[0]); t = Math.max(t, next[1].at); next[1].fn()
      }
      t = end
    },
  }
}
