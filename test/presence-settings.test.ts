import { test } from 'node:test'
import assert from 'node:assert/strict'
import { rig, screen, of, raw, settingsRig } from './presence-fixtures.ts'

function pair(optsA = {}, optsB = {}) {
  const r = rig()
  const A = settingsRig(), B = settingsRig()
  const a = screen(r, 'a', { os: A.os, ...optsA }), b = screen(r, 'b', { os: B.os, ...optsB }); r.flush()
  const sent = (from: string) => r.log.filter((e) => e.type === 'setting' && e.from === from).map((e) => e.body)
  return { r, A, B, a, b, sent }
}

test('a value, a toggle and a choice stay in step both ways', () => {
  const { r, A, B, a, b } = pair()
  A.os.run('zoom', { to: 4 }); A.os.run('grid', { to: true }); A.os.run('mode', { to: 'c' })
  r.clock.advance(100); r.flush()
  assert.deepEqual(B.st, { zoom: 4, grid: true, mode: 'c' })
  assert.deepEqual(of(b, 'setting'), [
    { from: 'a', name: 'zoom', value: 4 }, { from: 'a', name: 'grid', value: true }, { from: 'a', name: 'mode', value: 'c' },
  ])
  assert.equal(of(a, 'setting').length, 0)
  B.os.run('zoom', { to: 7 }); r.clock.advance(100); r.flush()
  assert.equal(A.st.zoom, 7)
})

test('what was received is applied without echoing back', () => {
  const { r, A, B, sent } = pair()
  A.os.run('grid', { to: true }); r.clock.advance(100); r.flush(); r.clock.advance(100); r.flush()
  assert.equal(B.st.grid, true)
  assert.equal(sent('b').length, 0)                           // restore() events are never sent
  assert.equal(sent('a').length, 1)
  B.os.restore({ values: { zoom: 3 } }); r.clock.advance(100); r.flush()   // a restore of my own (a handoff, say) stays local
  assert.equal(A.st.zoom, 1)
})

test('the throttle: at most settingsHz per name, the latest wins, the last value always arrives', () => {
  const { r, A, B, sent } = pair({ settingsHz: 10 })
  for (const v of [2, 3, 4, 5, 6]) A.os.run('zoom', { to: v })
  A.os.run('grid', { to: true })                               // another name has its own gap
  r.flush()
  assert.deepEqual(sent('a'), [{ name: 'zoom', value: 2 }, { name: 'grid', value: true }])
  r.clock.advance(99); r.flush(); assert.equal(sent('a').length, 2)
  r.clock.advance(1); r.flush()
  assert.deepEqual(sent('a').at(-1), { name: 'zoom', value: 6 })
  assert.equal(sent('a').length, 3)
  assert.equal(B.st.zoom, 6)
  r.clock.advance(1000); r.flush(); assert.equal(sent('a').length, 3)   // nothing left over
})

test('settings: a list of names, a predicate, false', () => {
  const list = pair({ settings: ['zoom'] }, { settings: ['zoom'] })
  list.A.os.run('zoom', { to: 2 }); list.A.os.run('grid', { to: true }); list.r.clock.advance(100); list.r.flush()
  assert.deepEqual(list.B.st, { zoom: 2, grid: false, mode: 'a' })
  raw(list.a, 'setting', { name: 'grid', value: true }); list.r.flush()   // received but not shared here: ignored
  assert.equal(list.B.st.grid, false)
  const pred = pair({ settings: (n: string) => n !== 'mode' }, { settings: (n: string) => n !== 'mode' })
  pred.A.os.run('mode', { to: 'b' }); pred.A.os.run('grid', { to: true }); pred.r.clock.advance(100); pred.r.flush()
  assert.deepEqual(pred.B.st, { zoom: 1, grid: true, mode: 'a' })
  const off = pair({ settings: false }, { settings: false })
  off.A.os.run('zoom', { to: 9 }); off.r.clock.advance(100); off.r.flush()
  assert.equal(off.B.st.zoom, 1)
  const noOs = rig(); const x = screen(noOs, 'x'), y = screen(noOs, 'y', { os: settingsRig().os }); noOs.flush()
  x.p.destroy(); y.p.destroy()
})

test('unknown names, wrong types and out-of-range values are ignored or clamped by the commands', () => {
  const { r, B, a, b } = pair()
  raw(a, 'setting', { name: 'nope', value: 1 })
  raw(a, 'setting', { name: 'zoom', value: 'big' })
  raw(a, 'setting', { name: 'grid', value: 1 })
  raw(a, 'setting', { name: 'mode', value: 'z' })              // not in the options: restore ignores it
  raw(a, 'setting', { name: 'zoom', value: null })
  raw(a, 'setting', { name: 5, value: 1 })
  raw(a, 'setting', 'text')
  r.flush()
  assert.deepEqual(B.st, { zoom: 1, grid: false, mode: 'a' })
  assert.equal(of(b, 'refused').length, 0)
  raw(a, 'setting', { name: 'zoom', value: 99 }); r.flush()
  assert.equal(B.st.zoom, 10)
})

test('settings follow the roles: only full may send, on both sides', () => {
  const r = rig()
  const H = settingsRig(), G = settingsRig()
  const host = screen(r, 'host', { account: 'h', os: H.os, audience: (p) => p.kind === 'own' || p.id === 'guest' })
  const guest = screen(r, 'guest', { account: 'g', owner: false, trust: (p) => p.id === 'host', audience: (p) => p.kind === 'own' || p.id === 'host', os: G.os })
  r.hub.bridge('host', 'guest'); r.flush()
  G.os.run('zoom', { to: 5 }); r.clock.advance(100); r.flush()   // an observer's change stays on its screen
  assert.equal(H.st.zoom, 1)
  assert.equal(of(host, 'refused').length, 0)                   // it was not even sent
  raw(guest, 'setting', { name: 'zoom', value: 6 }); r.flush()  // a modified client: refused on arrival
  assert.equal(H.st.zoom, 1)
  assert.deepEqual(of(host, 'refused'), [{ from: 'guest', what: 'setting', type: 'zoom' }])
  H.os.run('zoom', { to: 8 }); r.clock.advance(100); r.flush()  // the host (full) is believed
  assert.equal(G.st.zoom, 8)
  host.p.setRole('guest', 'comment'); r.flush()
  G.os.run('grid', { to: true }); r.clock.advance(100); r.flush()
  assert.equal(H.st.grid, false)                                // comment: no settings
  host.p.setRole('guest', 'full'); r.flush()
  G.os.run('mode', { to: 'b' }); r.clock.advance(100); r.flush()
  assert.equal(H.st.mode, 'b')
})

test('a role lost while a value waits in the throttle: it is not sent', () => {
  const r = rig()
  const A = settingsRig(), B = settingsRig()
  const a = screen(r, 'a', { os: A.os }), b = screen(r, 'b', { os: B.os }); r.flush()
  A.os.run('zoom', { to: 1.5 }); A.os.run('zoom', { to: 2 })
  r.flush()
  b.p.setRole('a', 'observer'); r.flush()
  r.clock.advance(100); r.flush()
  assert.equal(B.st.zoom, 1.5)                                  // the first went before; the waiting one was dropped
  assert.equal(r.log.filter((e) => e.type === 'setting').length, 1)   // not even sent: no refusal is needed
  void a
})

test('destroy stops sending and applying settings', () => {
  const { r, A, B, a, sent } = pair()
  A.os.run('zoom', { to: 2 }); A.os.run('zoom', { to: 3 })
  a.p.destroy()
  r.clock.advance(1000); r.flush()
  assert.equal(B.st.zoom, 2)
  assert.equal(sent('a').length, 1)
  A.os.run('zoom', { to: 6 }); r.clock.advance(1000); r.flush()
  assert.equal(B.st.zoom, 2)
})
