// A relay client wired to fakes: an EventSource the test drives by hand and a fetch that answers 200 and records the calls.
import { relayTransport } from '../src/transport/relay.ts'
import type { EventSourceLike, RelayTransport, RelayTransportOptions } from '../src/transport/relay.ts'
import type { Peer } from '../src/transport/types.ts'

export class FakeSource implements EventSourceLike {
  static all: FakeSource[] = []
  onerror: ((ev: unknown) => void) | null = null
  closed = false
  private fns = new Map<string, ((ev: { data?: string }) => void)[]>()
  url: string
  constructor(url: string) { this.url = url; FakeSource.all.push(this) }
  addEventListener(type: string, fn: (ev: { data?: string }) => void): void { this.fns.set(type, [...(this.fns.get(type) ?? []), fn]) }
  close(): void { this.closed = true }
  emit(type: string, data: unknown): void { for (const fn of this.fns.get(type) ?? []) fn({ data: JSON.stringify(data) }) }
  fail(): void { this.onerror?.({}) }
}
export const lastSource = (): FakeSource => FakeSource.all[FakeSource.all.length - 1]

export function fakeClient(opts: Partial<RelayTransportOptions> = {}, answer: (url: string) => Record<string, unknown> = () => ({ ok: true })) {
  FakeSource.all = []
  const calls: { url: string; body: unknown }[] = []
  const fetcher = (async (url: string, init: RequestInit) => {
    let body: unknown
    try { body = JSON.parse(String(init.body)) } catch { body = undefined }
    calls.push({ url, body })
    const json = answer(url)
    return { ok: json.ok === true, status: json.ok === true ? 200 : 404, json: async () => json } as Response
  }) as unknown as typeof fetch
  const t: RelayTransport = relayTransport('/api/gos?token=k', {
    device: 'dev', name: 'Me', EventSource: FakeSource, fetch: fetcher, retryMs: 100, leaveOnPageHide: false,
    setTimer: () => 0, clearTimer: () => undefined, ...opts,
  })
  return { t, calls, es: lastSource() }
}
export const peer = (id: string, kind: 'own' | 'bridge' = 'own', extra: Partial<Peer> = {}): Peer => ({ id, name: id, kind, ...extra })
export const helloOf = (es: FakeSource, extra: Record<string, unknown> = {}) =>
  es.emit('hello', { self: { id: 'S1', name: 'Me', kind: 'own' }, peers: [], resumed: false, resume: 0, ...extra })
