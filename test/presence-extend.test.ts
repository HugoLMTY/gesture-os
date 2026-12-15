// The low-level hook of a presence for modules built on it (the shared document): a message type of its own, delivered
// with the sender's role, only from participants of the session.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { rig, screen, raw } from './presence-fixtures.ts'

test('extend: a typed message reaches the others with the sender role; unknown senders and other types do not', () => {
  const r = rig()
  const a = screen(r, 'a'), b = screen(r, 'b', { role: 'comment' }), c = screen(r, 'c', { session: 'elsewhere' })
  r.flush()
  const got: unknown[] = []
  const xa = a.p.extend('x:test', (m) => got.push(m))
  const xb = b.p.extend('x:test', () => {})
  assert.equal(xb.send({ n: 1 }), true)
  assert.equal(xb.send({ n: 2 }, 'a'), true)
  assert.equal(xb.send({ n: 3 }, 'nobody'), false)
  raw(c, 'x:test', { n: 4 })                                    // another session: never said hello here
  raw(b, 'x:other', { n: 5 })
  r.flush()
  assert.deepEqual(got, [{ from: 'b', role: 'comment', body: { n: 1 } }, { from: 'b', role: 'comment', body: { n: 2 } }])
  xa.off()
  xb.send({ n: 6 }); r.flush()
  assert.equal(got.length, 2)
  assert.equal(typeof xa.now(), 'number')
})

test('extend: only x: types are allowed, a throwing handler is contained, and destroy runs onDestroy and stops everything', () => {
  const r = rig()
  const a = screen(r, 'a'), b = screen(r, 'b'); r.flush()
  for (const bad of ['op', 'hello', 'x:', 'shared', '']) assert.throws(() => a.p.extend(bad, () => {}), RangeError)
  const log = console.error; console.error = () => {}
  let destroyed = 0, seen = 0
  try {
    const xa = a.p.extend('x:test', () => { seen++; throw new Error('handler') }, () => { destroyed++ })
    b.p.extend('x:test', () => {}).send({}); r.flush()
    assert.equal(seen, 1)
    a.p.destroy()
    assert.equal(destroyed, 1)
    assert.equal(xa.send({}), false)
    a.p.destroy()
    assert.equal(destroyed, 1)
  } finally { console.error = log }
  const late = a.p.extend('x:test', () => { seen++ })           // on a destroyed presence: inert
  b.p.extend('x:test', () => {}).send({}); r.flush()
  assert.equal(seen, 1); assert.equal(late.send({}), false)
})
