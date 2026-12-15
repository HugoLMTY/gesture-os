import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createPresence } from '../src/presence/core.ts'
import { rig, screen, of } from './presence-fixtures.ts'

test('join and leave: everybody sees everybody, self first, then by name', () => {
  const r = rig()
  const a = screen(r, 'a', { name: 'Zed' }), b = screen(r, 'b', { name: 'Amy' }), c = screen(r, 'c', { name: 'Bob' })
  r.flush()
  assert.deepEqual(a.p.participants().map((p) => p.id), ['a', 'b', 'c'])      // self, then Amy, Bob
  assert.deepEqual(b.p.participants().map((p) => p.id), ['b', 'c', 'a'])
  assert.equal(a.p.self.self, true)
  assert.equal(a.p.self.kind, 'self')
  assert.equal(a.p.get('b')?.name, 'Amy')
  assert.equal(a.p.get('b')?.kind, 'own')
  assert.equal(a.p.get('nobody'), undefined)
  c.p.destroy()
  r.flush()
  assert.deepEqual(a.p.participants().map((p) => p.id), ['a', 'b'])
  assert.equal(a.p.get('c'), undefined)
})

test('a peer that leaves the transport leaves the participants', () => {
  const r = rig()
  const a = screen(r, 'a')
  const t = r.hub.join({ id: 'b', name: 'b' })
  const b = createPresence({ transport: t })
  r.flush()
  assert.equal(a.p.participants().length, 2)
  t.close()                                                   // no bye: a crash
  assert.deepEqual(a.p.participants().map((p) => p.id), ['a'])
  b.destroy()
})

test('two sessions on one hub do not see each other', () => {
  const r = rig()
  const a = screen(r, 'a', { session: 'one' }), b = screen(r, 'b', { session: 'one' }), c = screen(r, 'c', { session: 'two' })
  r.flush()
  assert.deepEqual(a.p.participants().map((p) => p.id), ['a', 'b'])
  assert.deepEqual(c.p.participants().map((p) => p.id), ['c'])
  c.p.cursor({ x: 1, y: 1 }); c.p.op('x'); r.flush()
  assert.equal(of(a, 'cursor').length, 0)
  assert.equal(of(a, 'op').length, 0)
  assert.equal(b.p.session, 'one')
})

test('defaults: name from the transport, a palette color from the id, owner and full', () => {
  const r = rig()
  const t = r.hub.join({ id: 'p1', name: 'Tablet' })
  const p = createPresence({ transport: t })
  assert.equal(p.self.name, 'Tablet')
  assert.match(p.self.color, /^#[0-9a-f]{6}$/)
  assert.equal(p.self.role, 'full'); assert.equal(p.self.owner, true)
  assert.equal(p.session, 'default')
  const q = createPresence({ transport: r.hub.join({ id: 'p1x', name: 'x' }), color: 'rgb(1, 2, 3)' })
  assert.equal(q.self.color, 'rgb(1, 2, 3)')
  const bad = createPresence({ transport: r.hub.join({ id: 'p1y', name: 'x' }), color: 'red; background:url(x)' })
  assert.match(bad.self.color, /^#/)
  p.destroy(); q.destroy(); bad.destroy()
})

test('hello is answered once: three screens, no storm', () => {
  const r = rig()
  screen(r, 'a'); r.flush()
  screen(r, 'b'); r.flush()
  const before = r.log.length
  const c = screen(r, 'c'); r.flush()
  const types = r.log.slice(before).map((e) => `${e.type}:${e.from}>${e.to ?? '*'}${(e.body as { re?: boolean }).re ? ':re' : ''}`).sort()
  // c's hello, addressed to each of the two screens of its audience (never a broadcast); a and b each tell c they saw it appear, and answer c's hello. Nobody answers an answer.
  assert.deepEqual(types, ['hello:a>c:re', 'hello:a>c:re', 'hello:b>c:re', 'hello:b>c:re', 'hello:c>a', 'hello:c>b'])
  const total = r.log.length
  for (let i = 0; i < 3; i++) r.flush()
  assert.equal(r.log.length, total)                            // quiet
  assert.equal(r.log.filter((e) => e.type !== 'hello').length, 0)
  assert.deepEqual(c.p.participants().map((p) => p.id), ['c', 'a', 'b'])
})

test('participants() keeps its identity across cursor moves and changes on a real change', () => {
  const r = rig()
  const a = screen(r, 'a'), b = screen(r, 'b'); r.flush()
  const list = a.p.participants()
  const seen = of(a, 'participants').length
  b.p.cursor({ x: 0.1, y: 0.2 }); r.flush()
  assert.equal(a.p.participants(), list)
  assert.deepEqual(a.p.get('b')?.cursor, { x: 0.1, y: 0.2 })
  assert.equal(of(a, 'participants').length, seen)             // never for a cursor
  assert.deepEqual(of(a, 'cursor'), [{ id: 'b', cursor: { x: 0.1, y: 0.2 } }])
  b.p.update({ name: 'Bee' }); r.flush()
  assert.notEqual(a.p.participants(), list)
  assert.equal(a.p.get('b')?.name, 'Bee')
  assert.deepEqual(a.p.get('b')?.cursor, { x: 0.1, y: 0.2 })   // kept across the rebuild
  assert.equal(of(a, 'participants').length, seen + 1)
  b.p.update({ name: 'Bee' }); r.flush()                       // nothing changed: nothing said
  assert.equal(of(a, 'participants').length, seen + 1)
  b.p.update({ meta: { tool: 'pen' } }); r.flush()
  assert.deepEqual(a.p.get('b')?.meta, { tool: 'pen' })
})

test('the cursor is throttled, the latest wins, a null is sent at once', () => {
  const r = rig()
  const a = screen(r, 'a', { cursorHz: 10 }), b = screen(r, 'b'); r.flush()
  const cursors = () => (r.flush(), r.log.filter((e) => e.type === 'cursor' && e.from === 'a').map((e) => (e.body as { c: unknown }).c))
  a.p.cursor({ x: 0, y: 0 })                                   // leading: at once
  a.p.cursor({ x: 1, y: 1 }); a.p.cursor({ x: 2, y: 2 }); a.p.cursor({ x: 3, y: 3 })
  assert.deepEqual(cursors(), [{ x: 0, y: 0 }])
  assert.deepEqual(a.p.self.cursor, { x: 3, y: 3 })            // mine is current at once
  r.clock.advance(99); assert.equal(cursors().length, 1)
  r.clock.advance(1)
  assert.deepEqual(cursors(), [{ x: 0, y: 0 }, { x: 3, y: 3 }])
  a.p.cursor({ x: 4, y: 4 }); a.p.cursor(null)                 // null cancels the waiting one and goes now
  assert.deepEqual(cursors().at(-1), null)
  r.clock.advance(500)
  assert.equal(cursors().length, 3)
  r.flush()
  assert.equal(b.p.get('a')?.cursor, null)
  a.p.cursor({ x: Infinity, y: 0 } as never)                   // not a cursor: ignored
  r.clock.advance(500)
  assert.equal(cursors().length, 3)
})

test('the view is kept for newcomers; the view event only comes from the followed one', () => {
  const r = rig()
  const a = screen(r, 'a'), b = screen(r, 'b'), c = screen(r, 'c'); r.flush()
  a.p.view({ zoom: 2 }); r.flush()
  assert.deepEqual(b.p.viewOf('a'), { zoom: 2 })
  assert.deepEqual(a.p.viewOf('a'), { zoom: 2 })
  assert.equal(b.p.viewOf('c'), undefined)
  assert.equal(of(b, 'view').length, 0)                        // not followed: no event
  const d = screen(r, 'd'); r.flush()
  assert.deepEqual(d.p.viewOf('a'), { zoom: 2 })               // given to the newcomer by the hello
  b.p.follow('a')
  assert.deepEqual(of(b, 'view'), [{ from: 'a', state: { zoom: 2 } }])   // what it shows now
  r.clock.advance(100)
  a.p.view({ zoom: 3 }); c.p.view({ zoom: 9 }); r.flush()
  assert.deepEqual(of(b, 'view').at(-1), { from: 'a', state: { zoom: 3 } })
  assert.equal(of(b, 'view').length, 2)                        // c's view did not reach the event
  assert.deepEqual(b.p.viewOf('c'), { zoom: 9 })
})

test('follow: only a known participant, shown in participants, cleared when the followed one leaves', () => {
  const r = rig()
  const a = screen(r, 'a'), b = screen(r, 'b'); r.flush()
  assert.equal(a.p.follow('nobody'), false)
  assert.equal(a.p.follow('a'), false)
  assert.equal(a.p.follow('b'), true)
  assert.equal(a.p.follow('b'), true)
  assert.deepEqual(of(a, 'follow'), [{ id: 'b' }])
  assert.equal(a.p.self.following, 'b')
  r.flush()
  assert.equal(b.p.get('a')?.following, 'b')
  b.p.destroy(); r.flush()
  assert.deepEqual(of(a, 'follow'), [{ id: 'b' }, { id: null }])
  assert.equal(a.p.self.following, null)
  assert.equal(a.p.follow(null), true)
})

test('ops reach everybody in the session with the sender role', () => {
  const r = rig()
  const a = screen(r, 'a'), b = screen(r, 'b'); r.flush()
  assert.equal(a.p.op('shape:add', { id: 1 }), true)
  r.flush()
  assert.deepEqual(of(b, 'op'), [{ from: 'a', type: 'shape:add', body: { id: 1 }, role: 'full' }])
  assert.equal(of(a, 'op').length, 0)
  a.p.op('ping'); r.flush()
  assert.deepEqual(of(b, 'op').at(-1), { from: 'a', type: 'ping', body: null, role: 'full' })
  assert.equal(a.p.op('', 1), false)
  assert.equal(a.p.op('big', 'x'.repeat(70000)), false)
})

test('malformed and oversized input is ignored, never thrown', () => {
  const r = rig()
  const a = screen(r, 'a'); r.flush()
  const t = r.hub.join({ id: 'evil', name: 'evil' })
  const s = (type: string, body: unknown) => t.send({ channel: 'presence', type, body })
  s('hello', 'text'); s('hello', null); s('hello', { session: 5 })
  s('cursor', { c: 3 }); s('view', {}); s('op', { type: 5 }); s('role', {}); s('setting', {}); s('wat', {})
  r.flush()
  assert.deepEqual(a.p.participants().map((p) => p.id), ['a'])   // never said a valid hello
  s('hello', { session: 'default', name: 'n'.repeat(5000), color: 'url(javascript:x)', role: 'god', owner: 'yes', following: 7, meta: { big: 'm'.repeat(5000) }, view: 'v'.repeat(70000) })
  r.flush()
  const e = a.p.get('evil')!
  assert.equal(e.name.length, 200)
  assert.match(e.color, /^#/)
  assert.equal(e.role, 'observer'); assert.equal(e.owner, false); assert.equal(e.following, null)
  assert.equal(e.meta, undefined)
  assert.equal(a.p.viewOf('evil'), undefined)
  s('cursor', { c: { x: 'a', y: 1 } }); s('cursor', { c: { x: 1e12, y: 1 } }); s('view', { state: 'v'.repeat(70000) })
  s('op', { type: 'x'.repeat(101) }); s('op', { type: 'ok', body: 'b'.repeat(70000) })
  r.flush()
  assert.equal(e.cursor, null)
  assert.equal(a.p.viewOf('evil'), undefined)
  assert.equal(of(a, 'op').length, 0)
  s('cursor', { c: { x: 0.5, y: 0.5, down: true, space: 'view', extra: 1 } }); r.flush()
  assert.deepEqual(a.p.get('evil')?.cursor, { x: 0.5, y: 0.5, down: true, space: 'view' })
})

test('destroy sends bye, stops everything and later calls do nothing', () => {
  const r = rig()
  const a = screen(r, 'a'), b = screen(r, 'b'); r.flush()
  a.p.cursor({ x: 0, y: 0 }); a.p.cursor({ x: 1, y: 1 })       // one waits in a timer
  const timers = r.clock.size
  assert.ok(timers > 0)
  const events = a.events.length
  a.p.destroy(); a.p.destroy()
  assert.equal(r.clock.size, 0)
  r.flush()
  assert.equal(r.log.filter((e) => e.type === 'bye' && e.from === 'a').length, 2 - 1)   // one broadcast to the one peer
  assert.deepEqual(b.p.participants().map((p) => p.id), ['b'])
  assert.equal(a.p.op('x'), false); assert.equal(a.p.follow('b'), false); assert.equal(a.p.setRole('b', 'full'), false)
  a.p.cursor({ x: 2, y: 2 }); a.p.view(1); a.p.update({ name: 'x' })
  b.p.cursor({ x: 5, y: 5 }); b.p.op('y'); r.flush()
  assert.equal(a.events.length, events)
  r.clock.advance(1000)
  assert.equal(r.log.filter((e) => e.from === 'a' && e.type === 'cursor').length, 1)
})
