// Cursor chat: a short message next to the pointer, live while it is typed, held a few seconds once sent, gone with its writer.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createCursorChat, cleanChatText, CHAT_LIMITS } from '../src/presence/chat.ts'
import type { ChatOptions, CursorChat } from '../src/presence/chat.ts'
import { rig, screen, raw } from './presence-fixtures.ts'
import type { Rig, Screen } from './presence-fixtures.ts'

function chatOf(s: Screen, opts: Partial<ChatOptions> = {}) {
  const c = createCursorChat({ presence: s.p, ...opts })
  const log: { id: string; text: string | null; typing?: boolean }[] = []
  c.on('message', ({ id, message }) => log.push(message ? { id, text: message.text, typing: message.typing } : { id, text: null }))
  return { c, log }
}
const textOf = (c: CursorChat, id: string) => c.get(id)?.text ?? null
function two(opts: Partial<ChatOptions> = {}): { r: Rig; a: Screen; b: Screen; ca: ReturnType<typeof chatOf>; cb: ReturnType<typeof chatOf> } {
  const r = rig()
  const a = screen(r, 'a'), b = screen(r, 'b')
  r.flush()
  return { r, a, b, ca: chatOf(a, opts), cb: chatOf(b, opts) }
}

test('chat: what is typed shows live on the other screens, the latest text wins, Enter holds it, then it goes everywhere', () => {
  const { r, ca, cb } = two()
  assert.equal(ca.c.type('S'), true)
  ca.c.type('Sa'); ca.c.type('Sal')                             // within 100 ms: only the first and the latest go
  r.flush()
  assert.equal(textOf(cb.c, 'a'), 'S')
  r.clock.advance(100); r.flush()
  assert.deepEqual(cb.c.get('a'), { id: 'a', text: 'Sal', typing: true, at: r.clock.now() })
  assert.deepEqual(cb.log.map((e) => e.text), ['S', 'Sal'])
  assert.deepEqual(ca.c.mine(), { id: 'a', text: 'Sal', typing: true, at: 1000 })
  assert.equal(ca.c.get('a')?.text, 'Sal')                       // mine is in the map too

  assert.equal(ca.c.send(), true); r.flush()
  assert.deepEqual([cb.c.get('a')?.text, cb.c.get('a')?.typing], ['Sal', false])
  assert.equal(ca.c.mine()?.typing, false)
  r.clock.advance(4900); r.flush()
  assert.equal(textOf(cb.c, 'a'), 'Sal')
  r.clock.advance(200); r.flush()
  assert.equal(cb.c.get('a'), undefined)
  assert.equal(ca.c.mine(), null)
  assert.equal(ca.c.messages().size, 0)
  assert.equal(cb.log.at(-1)?.text, null)
})

test('chat: Escape (clear) takes the message away at once; an empty or blank text clears; send with nothing is false', () => {
  const { r, ca, cb } = two()
  ca.c.type('oups'); r.flush()
  assert.equal(textOf(cb.c, 'a'), 'oups')
  ca.c.clear(); r.flush()
  assert.equal(cb.c.get('a'), undefined)
  assert.equal(ca.c.mine(), null)
  ca.c.type('encore'); r.clock.advance(200); r.flush()
  ca.c.type('   '); r.flush()
  assert.equal(cb.c.get('a'), undefined)
  assert.equal(ca.c.send(), false)
  assert.equal(ca.c.send('  '), false)
  assert.equal(ca.c.send('direct'), true); r.flush()
  assert.deepEqual([cb.c.get('a')?.text, cb.c.get('a')?.typing], ['direct', false])
})

test('chat: a newcomer gets the message as it is (being typed, or what is left of its hold); a leaver takes theirs away', () => {
  const r = rig()
  const a = screen(r, 'a'); r.flush()
  const ca = chatOf(a)
  ca.c.send('bonjour'); r.flush()
  r.clock.advance(2000)
  const b = screen(r, 'b'); const cb = chatOf(b)
  r.flush()
  assert.deepEqual([cb.c.get('a')?.text, cb.c.get('a')?.typing], ['bonjour', false])
  r.clock.advance(2900); r.flush()
  assert.equal(textOf(cb.c, 'a'), 'bonjour')
  r.clock.advance(200); r.flush()
  assert.equal(cb.c.get('a'), undefined)                         // the hold ends at the same time everywhere

  ca.c.type('je suis là'); r.flush()
  const c = screen(r, 'c'); const cc = chatOf(c); r.flush()
  assert.deepEqual([cc.c.get('a')?.text, cc.c.get('a')?.typing], ['je suis là', true])
  a.p.destroy(); r.flush()
  assert.equal(cb.c.get('a'), undefined)
  assert.equal(cc.c.get('a'), undefined)
})

test('chat: a message being typed is repeated while it lasts, and dropped by the others when its writer goes quiet', () => {
  const { r, a, ca, cb } = two({ staleMs: 10_000 })
  ca.c.type('lentement'); r.flush()
  r.clock.advance(25_000); r.flush()                             // repeated every 5 s: still there
  assert.equal(textOf(cb.c, 'a'), 'lentement')
  // A writer that stops without a word (a frozen tab): what reaches the others stops, and the message goes after staleMs.
  a.t.send = () => true                                          // nothing leaves a any more
  r.clock.advance(9_000); r.flush()
  assert.equal(textOf(cb.c, 'a'), 'lentement')
  r.clock.advance(2_000); r.flush()
  assert.equal(cb.c.get('a'), undefined)
})

test('chat: one line, cut by code points; the receiver cleans and caps what arrives; malformed bodies are ignored', () => {
  assert.equal(cleanChatText('a\nb\tc d', 100), 'a b c d')
  assert.equal(cleanChatText('👍👍👍', 2), '👍👍')
  assert.equal(cleanChatText('fin ', 10), 'fin ')                 // a space typed before the next word stays
  assert.equal(cleanChatText(' \n ', 10), '')
  assert.equal(cleanChatText(42, 10), '')
  const { r, a, ca, cb } = two({ maxLength: 5 })
  assert.equal(ca.c.maxLength, 5)
  ca.c.type('abcdefgh'); r.flush()
  assert.equal(textOf(cb.c, 'a'), 'abcde')
  ca.c.destroy(); r.flush()                                      // from here on, only what a modified client would send
  raw(a, 'x:chat', { t: 'x'.repeat(CHAT_LIMITS.text + 50), k: 1 }); r.flush()
  assert.equal(cb.c.get('a')?.text.length, CHAT_LIMITS.text)    // the receiver caps at the wire limit, not at its own option
  raw(a, 'x:chat', { t: 'sans durée' }); r.flush()                // sent but no hold: ignored
  assert.equal(cb.c.get('a')?.typing, true)
  raw(a, 'x:chat', { t: 7, k: 1 }); r.flush()                    // not text: it is no message, so it is taken away
  assert.equal(cb.c.get('a'), undefined)
  raw(a, 'x:chat', 'nope'); r.flush()
  raw(a, 'x:chat', { t: 'long', h: 10 * CHAT_LIMITS.hold }); r.flush()
  r.clock.advance(CHAT_LIMITS.hold + 1); r.flush()
  assert.equal(cb.c.get('a'), undefined)                         // a hold is capped
})

test('chat: canChat is checked for my own messages and for the received ones; a refused writer may still take theirs away', () => {
  const r = rig()
  const a = screen(r, 'a', { owner: false }), b = screen(r, 'b')
  r.flush()
  assert.equal(a.p.self.role, 'observer')
  const onlyFull = (role: string) => role === 'full'
  const ca = chatOf(a, { canChat: onlyFull }), cb = chatOf(b, { canChat: onlyFull })
  assert.equal(ca.c.type('hé'), false)
  assert.equal(ca.c.send('hé'), false)
  const loose = createCursorChat({ presence: a.p })               // a client that does not check
  loose.type('quand même'); r.flush()
  assert.equal(cb.c.get('a'), undefined)
  const refused: string[] = []
  cb.c.on('refused', (e) => refused.push(e.from))
  loose.type('encore'); r.clock.advance(200); r.flush()
  assert.deepEqual(refused, ['a'])
  // b lets everyone write: it sees the observer's message, and the observer's clear.
  const open = chatOf(b)
  loose.type('visible'); r.clock.advance(200); r.flush()
  assert.equal(textOf(open.c, 'a'), 'visible')
  loose.clear(); r.flush()
  assert.equal(open.c.get('a'), undefined)
  ca.c.destroy(); cb.c.destroy()
})

test('chat: when my role may no longer chat my message goes; destroy clears and stops; a destroyed presence stops the chat', () => {
  const r = rig()
  const owner = screen(r, 'owner'), a = screen(r, 'a', { owner: false }), b = screen(r, 'b')
  r.flush()
  owner.p.setRole('a', 'comment'); r.flush()
  assert.equal(a.p.self.role, 'comment')
  const ca = chatOf(a, { canChat: (role) => role !== 'observer' }), cb = chatOf(b)
  ca.c.type('je commente'); r.flush()
  assert.equal(textOf(cb.c, 'a'), 'je commente')
  owner.p.setRole('a', 'observer'); r.flush()
  assert.equal(ca.c.mine(), null)
  assert.equal(cb.c.get('a'), undefined)

  const cOwner = chatOf(owner)
  cOwner.c.type('au revoir'); r.flush()
  assert.equal(textOf(cb.c, 'owner'), 'au revoir')
  cOwner.c.destroy(); r.flush()
  assert.equal(cb.c.get('owner'), undefined)
  assert.equal(cOwner.c.type('plus rien'), false)
  assert.equal(cOwner.c.messages().size, 0)

  cb.c.type('fin'); r.flush()
  b.p.destroy(); r.flush()
  assert.equal(cb.c.type('après'), false)
  assert.equal(cb.c.send('après'), false)
})
