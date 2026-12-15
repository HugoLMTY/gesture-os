// `TransferEvent.message`: the same free text as `TransferResult.message` on a failed transfer, and no key without one.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHandoff } from '../src/handoff/core.ts'
import type { TransferEvent } from '../src/handoff/core.ts'
import { createMemoryHub } from '../src/transport/memory.ts'
import { screen } from './handoff-fixtures.ts'

const quiet = async <T>(fn: () => Promise<T>): Promise<T> => {   // the library logs a throwing serialize / hydrate
  const log = console.error
  console.error = () => undefined
  try { return await fn() } finally { console.error = log }
}
const record = (h: { on(k: 'transfer', fn: (e: TransferEvent) => void): unknown }) => {
  const events: TransferEvent[] = []
  h.on('transfer', (e) => events.push(e))
  return events
}

test('a serialize that throws: the result and the source event carry the same message', async () => {
  const hub = createMemoryHub()
  const A = screen(hub, 'a', 'doc', 1)
  screen(hub, 'b', 'doc', null)
  A.h.register(A.key, { kind: 'doc', serialize: () => { throw new Error('too heavy') }, hydrate: () => {} })
  const events = record(A.h)
  const r = await quiet(() => A.h.send('b'))
  assert.equal(!r.ok && r.reason, 'failed')
  assert.equal(!r.ok && r.message, 'too heavy')
  const failed = events.filter((e) => e.phase === 'failed')
  assert.equal(failed.length, 1)
  assert.equal(failed[0].reason, 'failed')
  assert.equal(failed[0].message, 'too heavy')
})

test('a nack with a message reaches the source event; the target event carries the error it nacked with', async () => {
  const hub = createMemoryHub()
  const A = screen(hub, 'a', 'doc', 1)
  const B = screen(hub, 'b', 'doc', null)
  B.h.register(B.key, { kind: 'doc', serialize: () => 0, hydrate: () => { throw new Error('no room') } })
  const a = record(A.h), b = record(B.h)
  const r = await quiet(() => A.h.send('b'))
  assert.equal(!r.ok && r.message, 'no room')
  assert.equal(a.find((e) => e.phase === 'failed')?.message, 'no room')
  const target = b.find((e) => e.phase === 'failed')
  assert.equal(target?.reason, 'failed')
  assert.equal(target?.message, 'no room')
})

test('a failure without a message has no message key; a refusal on the source too', async () => {
  const hub = createMemoryHub()
  const A = screen(hub, 'a', 'doc', 1)
  const B = screen(hub, 'b', 'doc', null, { accept: () => false })
  const a = record(A.h), b = record(B.h)
  const r = await A.h.send('b')
  assert.equal(!r.ok && r.reason, 'refused')
  assert.equal('message' in r, false)
  for (const e of [...a, ...b].filter((e) => e.phase === 'failed')) { assert.equal(e.reason, 'refused'); assert.equal('message' in e, false) }
  assert.equal(a.filter((e) => e.phase === 'failed').length, 1)
  assert.equal(b.filter((e) => e.phase === 'failed').length, 1)
})

test('a successful transfer: events unchanged, none has a message', async () => {
  const hub = createMemoryHub()
  const A = screen(hub, 'a', 'doc', 7)
  const B = screen(hub, 'b', 'doc', null)
  const a = record(A.h), b = record(B.h)
  assert.equal((await A.h.send('b')).ok, true)
  assert.deepEqual(a.map((e) => e.phase), ['offering', 'done'])
  assert.deepEqual(b.map((e) => e.phase), ['receiving', 'done'])
  for (const e of [...a, ...b]) { assert.equal('message' in e, false); assert.equal('reason' in e, false) }
  assert.equal(B.v.content.value, 7)
})

test('a timeout carries its message on the event too', async () => {
  const hub = createMemoryHub({ drop: (env) => env.channel === 'handoff' && env.type === 'offer' })
  const timers: (() => void)[] = []
  const A = screen(hub, 'a', 'doc', 1, { setTimer: (fn: () => void) => timers.push(fn), clearTimer: () => undefined })
  screen(hub, 'b', 'doc', null)
  const a = record(A.h)
  const p = A.h.send('b')
  await new Promise<void>((r) => setImmediate(r))
  timers.forEach((f) => f())
  const r = await p
  assert.equal(!r.ok && r.reason, 'timeout')
  assert.equal(a.find((e) => e.phase === 'failed')?.message, !r.ok ? r.message : undefined)
  assert.equal(typeof a.find((e) => e.phase === 'failed')?.message, 'string')
})
