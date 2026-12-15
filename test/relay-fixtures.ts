// Shared by the relay tests: a real relay on an ephemeral port, and an EventSource for Node.
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import type { IncomingMessage, Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { createRelay } from '../src/relay/http.ts'
import { createRelayCore } from '../src/relay/core.ts'
import type { BridgeOptions } from '../src/relay/core.ts'
import type { Relay } from '../src/relay/http.ts'
import { relayTransport } from '../src/transport/relay.ts'
import type { EventSourceLike } from '../src/transport/relay.ts'
import type { RelayTransport } from '../src/transport/relay.ts'
import type { Transport } from '../src/transport/types.ts'

// A minimal EventSource on top of fetch streaming (Node 22 has none without a flag). No reconnection of its own:
// the transport owns it. `drop()` simulates a network cut.
export const sources: TestEventSource[] = []
export class TestEventSource implements EventSourceLike {
  onerror: ((ev: unknown) => void) | null = null
  status = 0
  private fns = new Map<string, ((ev: { data?: string }) => void)[]>()
  private abort = new AbortController()
  private done = false
  constructor(url: string) {
    sources.push(this)
    void this.run(url)
  }
  addEventListener(type: string, fn: (ev: { data?: string }) => void): void { this.fns.set(type, [...(this.fns.get(type) ?? []), fn]) }
  close(): void { this.done = true; this.abort.abort() }
  drop(): void { this.abort.abort(); this.fail() }
  private fail(): void { if (!this.done) { this.done = true; this.onerror?.({}) } }
  private async run(url: string): Promise<void> {
    try {
      const res = await fetch(url, { signal: this.abort.signal, headers: { Accept: 'text/event-stream' } })
      this.status = res.status
      if (res.status !== 200 || !res.body) { await res.body?.cancel(); this.fail(); return }
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader()
      let buf = ''
      for (;;) {
        const { value, done } = await reader.read()
        if (done) break
        buf += value
        let i: number
        while ((i = buf.indexOf('\n\n')) >= 0) {
          const block = buf.slice(0, i)
          buf = buf.slice(i + 2)
          let type = 'message'
          const data: string[] = []
          for (const line of block.split('\n')) {
            if (line.startsWith('event: ')) type = line.slice(7)
            else if (line.startsWith('data: ')) data.push(line.slice(6))
          }
          if (data.length === 0 || this.done) continue
          for (const fn of this.fns.get(type) ?? []) fn({ data: data.join('\n') })
        }
      }
      this.fail()
    } catch { this.fail() }
  }
}

export const Who = (req: IncomingMessage) => {
  const u = new URL(req.url ?? '/', 'http://x')
  const account = u.searchParams.get('account') ?? req.headers['x-account']
  return typeof account === 'string' && account !== '' ? { account } : null
}

export const open: { server: Server; relay: Relay; transports: Transport[] }[] = []
// The address of a test screen is its `addr` query parameter (join(..., { addr: 'home' })): a test chooses who is "nearby".
export const AddressOf = (req: IncomingMessage) => new URL(req.url ?? '/', 'http://x').searchParams.get('addr') ?? undefined
export async function setup(opts: { maxBytes?: number; rate?: { messages: number; perMs: number }; heartbeatMs?: number; bridge?: BridgeOptions; now?: () => number; resumeMs?: number; resumeQueue?: { messages?: number; bytes?: number }; defaultAddress?: boolean; address?: (req: IncomingMessage) => string | undefined } = {}) {
  const core = opts.rate || opts.bridge || opts.now || opts.resumeQueue ? createRelayCore({ rate: opts.rate, maxBytes: opts.maxBytes, bridge: opts.bridge, now: opts.now, resumeMs: opts.resumeMs, resumeQueue: opts.resumeQueue }) : undefined
  const relay = createRelay({ authenticate: Who, core, maxBytes: opts.maxBytes, resumeMs: opts.resumeMs, heartbeatMs: opts.heartbeatMs, address: opts.address ?? (opts.defaultAddress ? undefined : AddressOf) })
  const mount = relay.http('/api/gos')
  const server = createServer((req, res) => { if (!mount(req, res)) { res.statusCode = 404; res.end('other') } })
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r))
  const ctx = { server, relay, transports: [] as Transport[] }
  open.push(ctx)
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  const join = (account: string, name: string, extra: Record<string, unknown> = {}): RelayTransport => {
    const { addr, ...rest } = extra
    const t = relayTransport(`${origin}/api/gos?account=${account}${typeof addr === 'string' ? `&addr=${addr}` : ''}`, { name, EventSource: TestEventSource, retryMs: 10, ...rest })
    ctx.transports.push(t)
    return t
  }
  return { ...ctx, origin, join }
}
export async function teardown() {
  for (const c of open.splice(0)) {
    for (const t of c.transports) t.close()
    c.relay.close()
    c.server.closeAllConnections()
    await new Promise((r) => c.server.close(r))
  }
  sources.length = 0
}
export const until = async (cond: () => boolean, what: string, ms = 3000) => {
  const end = Date.now() + ms
  while (!cond()) {
    if (Date.now() > end) assert.fail(`timeout: ${what}`)
    await new Promise((r) => setTimeout(r, 4))
  }
}
