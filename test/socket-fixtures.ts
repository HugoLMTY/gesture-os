// Fake sockets for the socket transport and hub: a pair (client end, server end) joined in memory, delivered synchronously.
import { createSocketHub, socketTransport } from '../src/transport/index.ts'
import type { SocketHub, SocketHubOptions, SocketLike, SocketTransportOptions, Transport } from '../src/transport/index.ts'
import { createFakeClock } from './direct-fixtures.ts'

type Fn = (e: any) => void

export class FakeSocket implements SocketLike {
  readyState = 0
  bufferedAmount?: number
  other?: FakeSocket
  sent: string[] = []
  closedWith?: { code?: number; reason?: string }
  private fns = new Map<string, Fn[]>()
  addEventListener(type: string, fn: Fn): void { this.fns.set(type, [...(this.fns.get(type) ?? []), fn]) }
  fire(type: string, e: unknown = {}): void { for (const fn of this.fns.get(type) ?? []) fn(e) }
  send(data: string): void {
    if (this.readyState !== 1) throw new Error('not open')
    this.sent.push(data)
    this.other?.fire('message', { data })
  }
  close(code?: number, reason?: string): void {
    if (this.readyState > 1) return
    this.readyState = 3
    this.closedWith = { code, reason }
    const o = this.other
    this.fire('close', { code, reason })
    if (o && o.readyState <= 1) { o.readyState = 3; o.fire('close', { code, reason }) }
  }
}

export interface Pair { client: FakeSocket; server: FakeSocket; open(): void }
const pairUp = (): Pair => {
  const client = new FakeSocket(), server = new FakeSocket()
  client.other = server; server.other = client
  return { client, server, open() { client.readyState = 1; server.readyState = 1 } }
}

/** A hub plus a way to make clients that reach it. `autoOpen` (default) opens each socket as soon as the client has attached its listeners. */
export function createWorld(hubOptions: SocketHubOptions = {}, autoOpen = true) {
  const clock = createFakeClock()
  const hub: SocketHub = createSocketHub({ now: clock.now, ...hubOptions })
  const pairs: Pair[] = []
  const urls: string[] = []
  const factory = (room?: string) => (url: string): SocketLike => {
    const p = pairUp()
    pairs.push(p); urls.push(url)
    if (autoOpen) queueMicrotask(() => { if (p.client.readyState === 0) openPair(p, room) })
    return p.client
  }
  const openPair = (p: Pair, room?: string) => { p.open(); hub.accept(p.server, room === undefined ? undefined : { room }); p.client.fire('open') }
  const client = (o: SocketTransportOptions = {}, url = 'ws://hub'): Transport =>
    socketTransport(url, { socket: factory(), now: clock.now, setTimer: clock.setTimer, clearTimer: clock.clearTimer, ...o })
  return { clock, hub, pairs, urls, client, factory, openPair, last: () => pairs[pairs.length - 1] }
}
export const settle = () => new Promise<void>((r) => setImmediate(r))
