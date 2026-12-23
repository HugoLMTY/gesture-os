import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHandoff, createHandoffSpatial, createNotes, NOTE_KIND, NOTE_LIMITS } from '../src/handoff/index.ts'
import type { Handoff, HandoffOptions, Note, Notes, NotesEvents, NotesOptions, TransferEvent } from '../src/handoff/index.ts'
import { createMemoryHub } from '../src/transport/memory.ts'
import type { MemoryHub } from '../src/transport/memory.ts'
import type { Transport } from '../src/transport/types.ts'
import { fakePart, fakeTimers, fakeView } from './handoff-fixtures.ts'

const tick = () => new Promise<void>((r) => setImmediate(r))
const settle = async (hub: MemoryHub) => { for (let i = 0; i < 40; i++) { await tick(); if (hub.flush() === 0 && i > 3) return } }

interface S { n: Notes; h: Handoff; tr: Transport; received: NotesEvents['received'][]; sent: NotesEvents['sent'][]; refused: NotesEvents['refused'][] }
function screen(hub: MemoryHub, id: string, opts: Partial<NotesOptions> = {}, h: Partial<HandoffOptions> = {}, name = `Screen ${id}`): S {
  const tr = hub.join({ id, name })
  const handoff = createHandoff({ transport: tr, ...h })
  let count = 0
  const n = createNotes({ handoff, newId: () => `${id}-${++count}`, ...opts })
  const s: S = { n, h: handoff, tr, received: [], sent: [], refused: [] }
  n.on('received', (e) => s.received.push(e))
  n.on('sent', (e) => s.sent.push(e))
  n.on('refused', (e) => s.refused.push(e))
  return s
}
const content = (n: Note) => ({ id: n.id, text: n.text, strokes: n.strokes })
/** A state as a sender that does not behave would offer it. */
const state = (c: unknown) => ({ v: 1 as const, kind: NOTE_KIND, content: c, settings: null, layout: null, panels: null, size: null })

test('create, edit, draw: the model, the same list until it changes', () => {
  let t = 5
  const s = screen(createMemoryHub(), 'a', { now: () => t })
  const empty = s.n.list()
  assert.equal(s.n.list(), empty)
  const note = s.n.create({ text: 'one\ntwo\tthree\u0007\r' })!
  assert.deepEqual(note, { id: 'a-1', text: 'one\ntwo\tthree', strokes: [], at: { x: 0.35, y: 0.35 }, pinned: false, page: null, author: null, from: null, t: 5 })
  assert.notEqual(s.n.list(), empty)
  assert.deepEqual(s.n.create()!.at, { x: 0.38, y: 0.38 })          // stepped aside
  const list = s.n.list()
  t = 9
  assert.equal(s.n.edit(note.id, {}), true)
  assert.equal(s.n.edit(note.id, { text: note.text }), true)
  assert.equal(s.n.list(), list)
  assert.equal(s.n.edit(note.id, { text: 'new' }), true)
  assert.equal(s.n.get(note.id)!.t, 9)
  assert.equal(s.n.edit('nothing', { text: 'x' }), false)

  assert.equal(s.n.stroke(note.id, [0, 0.123456, 2, -1]), true)
  assert.deepEqual(s.n.get(note.id)!.strokes, [[0, 0.123, 1, 0]])
  for (const bad of [[], [0, 0], [0, 0, 1], [0, 0, NaN, 1], [0, 0, '1', 1] as number[]]) assert.equal(s.n.stroke(note.id, bad), false)
  s.n.stroke(note.id, [0.5, 0.5, 0.6, 0.6])
  assert.equal(s.n.undoStroke(note.id), true)
  assert.equal(s.n.get(note.id)!.strokes.length, 1)
  assert.equal(s.n.clearStrokes(note.id), true)
  assert.equal(s.n.undoStroke(note.id), false)
  assert.equal(s.n.clearStrokes(note.id), false)

  assert.equal(s.n.move(note.id, { x: 2, y: 0.5 }), true)
  assert.deepEqual(s.n.get(note.id)!.at, { x: 1, y: 0.5 })
  assert.equal(s.n.move(note.id, { x: NaN, y: 0 }), false)
  assert.equal(s.n.pin(note.id, 'page-2'), true)
  assert.equal(s.n.move(note.id, { x: 0, y: 0 }), false)
  assert.equal(s.n.get(note.id)!.page, 'page-2')
  assert.equal(s.n.pin(note.id, 'x'.repeat(NOTE_LIMITS.page + 1)), false)
  assert.equal(s.n.unpin(note.id), true)
  assert.equal(s.n.get(note.id)!.page, null)
  assert.deepEqual(s.n.create({ page: 'p', at: { x: 0.1, y: 0.2 } })!, { id: 'a-3', text: '', strokes: [], at: { x: 0.1, y: 0.2 }, pinned: true, page: 'p', author: null, from: null, t: 9 })
  assert.equal(s.n.close(note.id), true)
  assert.equal(s.n.close(note.id), false)
})

test('limits of notes, text, strokes and points', () => {
  const s = screen(createMemoryHub(), 'a')
  const note = s.n.create({ text: '😀'.repeat(NOTE_LIMITS.text + 5) })!
  assert.equal([...note.text].length, NOTE_LIMITS.text)
  for (let i = 0; i < NOTE_LIMITS.strokes; i++) assert.equal(s.n.stroke(note.id, [0, 0, 1, 1]), true)
  assert.equal(s.n.stroke(note.id, [0, 0, 1, 1]), false)
  s.n.clearStrokes(note.id)
  assert.equal(s.n.stroke(note.id, new Array(NOTE_LIMITS.points * 2 + 2).fill(0)), false)
  assert.equal(s.n.stroke(note.id, new Array(NOTE_LIMITS.points * 2 - 4).fill(0)), true)
  assert.equal(s.n.stroke(note.id, [0, 0, 0, 0, 0, 0]), false)     // 3 points, 2 left
  assert.equal(s.n.stroke(note.id, [0, 0, 1, 1]), true)
  while (s.n.list().length < NOTE_LIMITS.notes) assert.ok(s.n.create())
  assert.equal(s.n.create(), null)
})

test('a move: the note leaves after the ack; the parts of the screens are never touched', async () => {
  const hub = createMemoryHub({ manual: true })
  const log: string[] = []
  const parts = () => ({ os: fakePart('os', 1, log), layout: fakePart('layout', 2, log), panels: fakePart('panels', 3, log) })
  const A = screen(hub, 'a', { name: 'Ada' }, parts()); const B = screen(hub, 'b', {}, parts())
  await settle(hub)
  assert.deepEqual(A.n.targets().map((t) => t.id), ['b'])
  const note = A.n.create({ text: 'hello', at: { x: 0.9, y: 0.9 } })!
  A.n.stroke(note.id, [0, 0, 1, 1])
  const p = A.n.send(note.id, 'b')
  await tick()
  assert.equal(A.n.list().length, 1)                                // not confirmed yet
  hub.flush(); await tick()
  assert.equal(B.n.list().length, 1)
  assert.equal(A.n.list().length, 1)
  await settle(hub)
  const [r] = await p
  assert.deepEqual(r, { ok: true, id: (r as { id: string }).id, mode: 'move', to: 'b', note: note.id })
  assert.equal(A.n.list().length, 0)
  const got = B.n.get(note.id)!
  assert.deepEqual(content(got), { id: note.id, text: 'hello', strokes: [[0, 0, 1, 1]] })
  assert.deepEqual([got.at, got.pinned, got.page, got.author, got.from], [{ x: 0.35, y: 0.35 }, false, null, 'Ada', { id: 'a', name: 'Screen a' }])
  assert.deepEqual(B.received, [{ note: got, from: { id: 'a', name: 'Screen a' }, updated: false }])
  assert.deepEqual(A.sent.map((e) => [e.note.id, e.to, e.mode]), [[note.id, 'b', 'move']])
  assert.deepEqual(log, [])
})

test('a copy and a pinned note stay; the author without a name is the sender', async () => {
  const hub = createMemoryHub()
  const A = screen(hub, 'a'); const B = screen(hub, 'b')
  const one = A.n.create({ text: 'one' })!; const two = A.n.create({ text: 'two' })!
  A.n.pin(two.id, 'p')
  const [r1] = await A.n.send(one.id, 'b', { mode: 'copy' })
  const [r2] = await A.n.send(two.id, 'b')
  assert.deepEqual([r1.ok && r1.mode, r2.ok && r2.mode], ['copy', 'copy'])
  assert.equal(A.n.list().length, 2)
  assert.equal(B.n.get(one.id)!.author, 'Screen a')
  assert.equal(B.n.get(two.id)!.pinned, false)
})

test('a note sent back keeps its id, its place, its pin and its author; reply finds the sender', async () => {
  const hub = createMemoryHub()
  const A = screen(hub, 'a', { name: 'Ada' }); const B = screen(hub, 'b', { name: 'Bea' })
  const note = A.n.create({ text: 'question', at: { x: 0.1, y: 0.2 } })!
  const [own] = [await A.n.reply(note.id)]
  assert.equal(!own.ok && own.reason, 'no-target')
  await A.n.send(note.id, 'b', { mode: 'copy' })
  A.n.pin(note.id, 'p1')
  B.n.edit(note.id, { text: 'answer' })
  const r = await B.n.reply(note.id)
  assert.equal(r.ok, true)
  assert.equal(B.n.list().length, 0)
  const back = A.n.get(note.id)!
  assert.deepEqual([back.text, back.at, back.pinned, back.page, back.author, back.from], ['answer', { x: 0.1, y: 0.2 }, true, 'p1', null, { id: 'b', name: 'Screen b' }])
  assert.equal(A.n.list().length, 1)
  assert.equal(A.received[0].updated, true)
})

test('reply: the only screen of the same name when the peer id changed, else no-target', async () => {
  const hub = createMemoryHub()
  const A = screen(hub, 'a'); const B = screen(hub, 'b')
  const note = A.n.create({ text: 'x' })!
  await A.n.send(note.id, 'b')
  A.tr.close()
  const gone = await B.n.reply(note.id)
  assert.equal(!gone.ok && gone.reason, 'no-target')
  const again = screen(hub, 'a2', {}, {}, 'Screen a')
  const r = await B.n.reply(note.id)
  assert.equal(r.ok && r.to, 'a2')
  assert.equal(again.n.get(note.id)!.text, 'x')
})

test('several screens: copies, then the note leaves if one confirmed', async () => {
  const hub = createMemoryHub()
  const A = screen(hub, 'a'); const B = screen(hub, 'b'); const C = screen(hub, 'c', { canReceive: () => false })
  const note = A.n.create({ text: 'all' })!
  const results = await A.n.send(note.id, ['b', 'c', 'nobody', 'b'])
  assert.deepEqual(results.map((r) => [r.to, r.ok, r.ok ? r.mode : r.reason]), [['b', true, 'move'], ['c', false, 'failed'], ['nobody', false, 'no-target']])
  assert.equal(A.n.list().length, 0)
  assert.equal(B.n.list().length, 1)
  assert.equal(C.n.list().length, 0)
  assert.deepEqual(C.refused.map((e) => e.reason), ['refused'])
  assert.equal(A.sent.length, 1)

  const kept = A.n.create({ text: 'kept' })!
  await A.n.send(kept.id, ['c', 'nobody'])
  assert.equal(A.n.list().length, 1)
})

test('sends wait their turn; a note changed while on its way stays', async () => {
  const hub = createMemoryHub({ manual: true })
  const A = screen(hub, 'a'); const B = screen(hub, 'b'); const C = screen(hub, 'c')
  await settle(hub)
  const one = A.n.create({ text: 'one' })!; const two = A.n.create({ text: 'two' })!
  const all = Promise.all([A.n.send(one.id, 'b'), A.n.send(two.id, 'c'), A.n.send(one.id, 'c')])
  await tick(); await tick()
  assert.equal(hub.pending, 1)                                      // one offer at a time
  A.n.edit(one.id, { text: 'one, changed' })
  await settle(hub)
  const [[r1], [r2], [r3]] = await all
  assert.deepEqual([r1.ok, r2.ok, r3.ok], [true, true, true])
  assert.equal(B.n.get(one.id)!.text, 'one')
  assert.equal(C.n.get(one.id)!.text, 'one, changed')
  assert.equal(C.n.get(two.id)!.text, 'two')
  assert.equal(A.n.list().length, 0)                                // the third send carried the change away

  const [again] = await A.n.send(one.id, 'b')
  assert.equal(!again.ok && again.message, 'no such note')
})

test('perSender and the limit of notes refuse a new note, not an update', async () => {
  const hub = createMemoryHub()
  const A = screen(hub, 'a'); const B = screen(hub, 'b')
  const ids: string[] = []
  for (let i = 0; i < NOTE_LIMITS.perSender; i++) { const n = A.n.create({ text: `${i}` })!; ids.push(n.id); await A.n.send(n.id, 'b', { mode: 'copy' }) }
  const more = A.n.create({ text: 'more' })!
  const [r] = await A.n.send(more.id, 'b')
  assert.equal(!r.ok && r.message, 'too many notes from this screen')
  assert.ok(A.n.get(more.id))
  A.n.edit(ids[0], { text: 'updated' })
  assert.equal((await A.n.send(ids[0], 'b'))[0].ok, true)
  assert.equal(B.n.get(ids[0])!.text, 'updated')
  assert.deepEqual(B.refused.map((e) => e.reason), ['sender-limit'])

  const C = screen(hub, 'c')
  while (C.n.create()) { /* full */ }
  const [full] = await A.n.send(more.id, 'c')
  assert.equal(!full.ok && full.message, 'too many notes here')
  assert.deepEqual(C.refused.map((e) => e.reason), ['limit'])
})

test('canReceive sees the note as it would be held; a throw refuses it', async () => {
  const hub = createMemoryHub()
  const seen: string[] = []
  const A = screen(hub, 'a')
  const B = screen(hub, 'b', { canReceive: (n, ctx) => { seen.push(`${n.text}:${ctx.source.id}`); if (n.text === 'boom') throw new Error('x'); return n.text === 'yes' } })
  const error = console.error
  console.error = () => {}
  try {
    for (const text of ['yes', 'no', 'boom']) await A.n.send(A.n.create({ text })!.id, 'b')
  } finally { console.error = error }
  assert.deepEqual(seen, ['yes:a', 'no:a', 'boom:a'])
  assert.deepEqual(B.n.list().map((n) => n.text), ['yes'])
  assert.deepEqual(A.n.list().map((n) => n.text), ['no', 'boom'])
})

test('a malformed or too big note is refused and changes nothing', async () => {
  const s = screen(createMemoryHub(), 'b')
  const good = { v: 1, id: 'i', text: 't', strokes: [[0, 0, 1, 1]], author: null }
  const bad: unknown[] = [
    null, 'note', [], {}, { ...good, v: 2 }, { ...good, id: '' }, { ...good, id: 'x'.repeat(129) }, { ...good, text: 1 },
    { ...good, text: 'x'.repeat(NOTE_LIMITS.text + 1) }, { ...good, strokes: 'no' }, { ...good, strokes: [[0, 0]] },
    { ...good, strokes: new Array(NOTE_LIMITS.strokes + 1).fill([0, 0, 1, 1]) }, { ...good, strokes: [new Array(NOTE_LIMITS.points * 2 + 2).fill(0)] },
  ]
  for (const c of bad) await assert.rejects(s.h.apply(state(c)), /not a note/)
  assert.equal(s.n.list().length, 0)
  assert.equal(s.refused.length, bad.length)
  await s.h.apply(state({ ...good, text: '<b>\u0000x</b>\n', author: `A\n${'b'.repeat(200)}`, pinned: true, at: { x: 0, y: 0 }, from: { id: 'z' } }))
  const got = s.n.get('i')!
  assert.equal(got.text, '<b>x</b>\n')
  assert.equal(got.author, `A${'b'.repeat(NOTE_LIMITS.name - 1)}`)
  assert.deepEqual([got.pinned, got.at, got.from!.id], [false, { x: 0.35, y: 0.35 }, 'b'])
})

test('the edge a note comes through is in the received event', async () => {
  const hub = createMemoryHub()
  const A = screen(hub, 'a'); const B = screen(hub, 'b')
  const note = A.n.create()!
  A.n.aim(note.id)
  await A.h.send('b', { view: A.n.view, via: { edge: 'left', pos: 0.5 } })
  assert.deepEqual(B.received[0].via, { edge: 'left', pos: 0.5 })
})

test('aim names the note of a transfer the app starts, and the spatial controller drags it', async () => {
  const hub = createMemoryHub()
  const A = screen(hub, 'a'); const B = screen(hub, 'b')
  const doc = fakeView('doc', 'content')
  A.h.register({}, doc.view)
  const error = console.error
  console.error = () => {}
  try {
    const r = await A.h.send('b', { view: A.n.view })
    assert.equal(!r.ok && r.message, 'no note is named')
  } finally { console.error = error }
  const note = A.n.create({ text: 'dragged' })!; const stuck = A.n.create({ text: 'stuck' })!
  A.n.pin(stuck.id)
  assert.equal(A.n.aim('nothing'), null)
  assert.equal(A.n.aim(stuck.id), 'copy')
  assert.equal(A.n.aim(note.id), 'move')

  const sp = createHandoffSpatial({ handoff: A.h, transport: A.tr, device: 'dev-a', size: () => ({ width: 1000, height: 600 }) })
  const spB = createHandoffSpatial({ handoff: B.h, transport: B.tr, device: 'dev-b', size: () => ({ width: 1000, height: 600 }) })
  sp.place({ x: 0, y: 0, width: 300, height: 200 })
  sp.place({ x: 300, y: 0, width: 300, height: 200 }, 'dev-b')
  assert.equal(sp.start({ x: 500, y: 300 }, { view: A.n.view, mode: A.n.aim(note.id)! }), true)
  sp.move({ x: 995, y: 300 })
  assert.equal((await sp.end())!.ok, true)
  A.n.aim(null)
  assert.equal(B.n.get(note.id)!.text, 'dragged')
  assert.equal(A.n.get(note.id), null)
  assert.deepEqual(A.sent.map((e) => [e.note.id, e.mode]), [[note.id, 'move']])
  assert.equal(B.received[0].via!.edge, 'left')

  A.n.aim(stuck.id)
  assert.equal((await A.h.send('b', { view: A.n.view })).ok, true)    // asked as a move: a pinned note stays all the same
  assert.ok(A.n.get(stuck.id))
  sp.destroy(); spB.destroy()
})

test('a send waits for a transfer of the notes view that the app started', async () => {
  const hub = createMemoryHub({ manual: true })
  const A = screen(hub, 'a'); const B = screen(hub, 'b')
  await settle(hub)
  const one = A.n.create({ text: 'one' })!; const two = A.n.create({ text: 'two' })!
  A.n.aim(one.id)
  const dragged = A.h.send('b', { view: A.n.view })
  await tick()
  const sent = A.n.send(two.id, 'b')
  await settle(hub)
  assert.equal((await dragged).ok, true)
  assert.equal((await sent)[0].ok, true)
  assert.deepEqual(B.n.list().map((n) => n.text), ['one', 'two'])
  assert.equal(A.n.list().length, 0)
})

test('a store read again while a note is on its way does not keep it', async () => {
  const hub = createMemoryHub({ manual: true })
  const A = screen(hub, 'a'); screen(hub, 'b')
  await settle(hub)
  const note = A.n.create({ text: 'x' })!
  A.n.stroke(note.id, [0, 0, 1, 1])
  const p = A.n.send(note.id, 'b')
  await tick()
  A.n.restore(JSON.parse(JSON.stringify(A.n.snapshot())))
  await settle(hub)
  assert.equal((await p)[0].ok, true)
  assert.equal(A.n.list().length, 0)
})

test('a send without an answer times out and the queue goes on', async () => {
  const timers = fakeTimers()
  const hub = createMemoryHub({ manual: true })
  const A = screen(hub, 'a', {}, { setTimer: timers.setTimer, clearTimer: timers.clearTimer }); screen(hub, 'b')
  await settle(hub)
  const note = A.n.create()!
  const first = A.n.send(note.id, 'b'); const second = A.n.send(note.id, 'b')
  await tick(); await tick()
  timers.fire()
  assert.equal(((await first)[0] as { reason: string }).reason, 'timeout')
  assert.ok(A.n.get(note.id))
  await settle(hub)
  assert.equal((await second)[0].ok, true)
})

test('the store: loaded at creation, saved at each change, damaged data and errors tolerated', () => {
  const saved: unknown[] = []
  const data = {
    v: 1,
    notes: [
      { id: 'kept', text: 'x'.repeat(NOTE_LIMITS.text + 9), strokes: [[0, 0, 1, 1], 'no', [5, 5, -5, 0.5]], at: { x: 'a' }, pinned: 'yes', page: 'p', from: { id: 'z', name: 'Zed' }, t: NaN },
      { id: 'kept', text: 'twice' }, { id: 3 }, null, 'note',
      ...Array.from({ length: 40 }, (_, i) => ({ id: `n${i}` })),
    ],
  }
  const s = screen(createMemoryHub(), 'a', { now: () => 7, store: { load: () => data, save: (d) => saved.push(d) } })
  assert.equal(s.n.list().length, NOTE_LIMITS.notes)
  const kept = s.n.get('kept')!
  assert.deepEqual({ ...kept, text: kept.text.length }, { id: 'kept', text: NOTE_LIMITS.text, strokes: [[0, 0, 1, 1], [1, 1, 0, 0.5]], at: { x: 0.4, y: 0.4 }, pinned: false, page: null, author: null, from: { id: 'z', name: 'Zed' }, t: 7 })
  assert.equal(saved.length, 0)
  s.n.edit('kept', { text: 'new' })
  s.n.close('n0')
  assert.equal(saved.length, 2)
  assert.deepEqual(saved[1], s.n.snapshot())
  let changes = 0
  s.n.on('change', () => changes++)
  s.n.restore({ notes: [{ id: 'other' }] })
  assert.deepEqual(s.n.list().map((n) => n.id), ['other'])
  s.n.restore('rubbish')
  assert.equal(s.n.list().length, 0)
  assert.deepEqual([changes, saved.length], [2, 2])

  const error = console.error
  let errors = 0
  console.error = () => { errors++ }
  try {
    const broken = screen(createMemoryHub(), 'b', { store: { load: () => { throw new Error('no') }, save: () => { throw new Error('full') } } })
    assert.equal(broken.n.list().length, 0)
    assert.ok(broken.n.create())
    assert.equal(broken.n.list().length, 1)
  } finally { console.error = error }
  assert.equal(errors, 2)
})

test('destroy takes the view off the handoff and ends what waits', async () => {
  const hub = createMemoryHub({ manual: true })
  const A = screen(hub, 'a'); const B = screen(hub, 'b')
  await settle(hub)
  const note = A.n.create()!
  const first = A.n.send(note.id, 'b'); const queued = A.n.send(note.id, 'b')
  await tick()
  A.n.destroy()
  A.n.destroy()
  await settle(hub)
  await first
  assert.equal(((await queued)[0] as { reason: string }).reason, 'cancelled')
  assert.equal(A.h.view(A.n.view), null)
  assert.equal(A.n.create(), null)
  assert.deepEqual(B.n.targets(), [])
})

test('preview draws the note named by aim, and notes.targets() lists the screens that take notes only too', async () => {
  const hub = createMemoryHub()
  const drawn: string[] = []
  const A = screen(hub, 'a', { preview: (n) => { drawn.push(n.text); return `data:image/svg+xml,${n.id}` } })
  const B = screen(hub, 'b')
  const doc = fakeView('doc', 'content')
  A.h.register({}, doc.view)                                  // `a` has a usual view, `b` only takes notes
  await settle(hub)
  assert.deepEqual(A.h.targets(), [])
  assert.deepEqual(A.n.targets().map((t) => t.id), ['b'])
  const view = A.h.view(A.n.view)!
  assert.equal(await view.preview!(), null)                   // nothing aimed
  const note = A.n.create({ text: 'seen' })!
  A.n.aim(note.id)
  assert.equal(await view.preview!(), `data:image/svg+xml,${note.id}`)
  assert.deepEqual(drawn, ['seen'])
  assert.equal(B.h.view(B.n.view)!.preview, undefined)        // no option, no picture
})

test('a refusal is not an error of the screen that refuses, and the sender gets its code', async () => {
  const hub = createMemoryHub()
  const A = screen(hub, 'a'); const B = screen(hub, 'b', { canReceive: (n) => n.text !== 'no' })
  const events: TransferEvent[] = []
  A.h.on('transfer', (e) => events.push(e))
  const logged: unknown[] = []
  const error = console.error
  console.error = (...args: unknown[]) => { logged.push(args) }
  const send = async (text: string, to = 'b') => (await A.n.send(A.n.create({ text })!.id, to, { mode: 'copy' }))[0]
  const codeOf = (r: Awaited<ReturnType<typeof send>>) => (r.ok ? 'ok' : r.code)
  try {
    assert.equal(codeOf(await send('no')), 'refused')
    for (let i = 0; i < NOTE_LIMITS.perSender; i++) assert.equal(codeOf(await send(`${i}`)), 'ok')
    const r = await send('one more')
    assert.equal(!r.ok && r.reason, 'failed')
    assert.equal(codeOf(r), 'sender-limit')
    const C = screen(hub, 'c')
    while (C.n.create()) { /* full */ }
    assert.equal(codeOf(await send('x', 'c')), 'limit')
  } finally { console.error = error }
  assert.deepEqual(logged, [])
  assert.deepEqual(B.refused.map((e) => e.reason), ['refused', 'sender-limit'])
  const failed = events.filter((e) => e.phase === 'failed')
  assert.deepEqual(failed.map((e) => [e.role, e.code]), [['source', 'refused'], ['source', 'sender-limit'], ['source', 'limit']])
})

test('a note too long for the other screen: code invalid; a failure the screen did not choose has no code', async () => {
  const hub = createMemoryHub()
  const A = screen(hub, 'a')
  // a screen that holds notes to stricter limits, or does not behave: it answers the words the protocol fixes
  const tr = hub.join({ id: 'b', name: 'B' })
  const other = createHandoff({ transport: tr })
  let words = 'not a note'
  other.register({}, { kind: NOTE_KIND, serialize: () => 0, hydrate: () => { throw new Error(words) } })
  const error = console.error
  console.error = () => {}
  try {
    const one = A.n.create({ text: 'one' })!
    const [bad] = await A.n.send(one.id, 'b')
    assert.equal(!bad.ok && bad.code, 'invalid')
    words = 'disk on fire'
    const [unknown] = await A.n.send(one.id, 'b')
    assert.equal(!unknown.ok && unknown.message, 'disk on fire')
    assert.equal('code' in unknown, false)
  } finally { console.error = error }
})

test('the other views still log what their hydrate throws; a drag of a note gives the code too', async () => {
  const hub = createMemoryHub()
  const A = screen(hub, 'a'); const B = screen(hub, 'b', { canReceive: () => false })
  B.h.register({}, { kind: 'doc', serialize: () => 0, hydrate: () => { throw new Error('broken') } })
  A.h.register({}, fakeView('doc', 'content').view)
  const logged: unknown[] = []
  const error = console.error
  console.error = (e: unknown) => { logged.push(e) }
  try {
    const r = await A.h.send('b')
    assert.equal(!r.ok && r.code, undefined)
    assert.equal(logged.length, 1)
    const note = A.n.create()!
    A.n.aim(note.id)
    const dragged = await A.h.send('b', { view: A.n.view })     // what the spatial controller does
    assert.equal(!dragged.ok && dragged.code, 'refused')
    assert.equal(logged.length, 1)
  } finally { console.error = error }
})
