import type { Presence } from 'gesture-os/presence'
declare const presence: Presence
declare function render(key: string, value: unknown): void
declare function warn(text: string): void
// ---8<---
import { createShared } from 'gesture-os/presence'

const shared = createShared({ presence, name: 'board:42' })   // screens with the same name share the document

shared.on('change', ({ changes }) => { for (const c of changes) render(c.key, c.value) })   // undefined: deleted
shared.on('refused', ({ reason, key }) => warn(`${reason}: ${key}`))

shared.set('note/a1/text', 'hello')                           // any JSON; false when refused here
shared.batch(() => {                                          // one message, one event
  shared.set('note/a2/text', 'two')
  shared.delete('note/a1/text')
})
console.log(shared.keys('note/'), shared.get('note/a2/text'), shared.size)

export const write = (text: string) => shared.set(`note/${crypto.randomUUID()}/text`, text)

// Keep it between sessions: merged, never replacing what is newer here
const saved = localStorage.getItem('board:42')
if (saved) shared.load(JSON.parse(saved))
addEventListener('pagehide', () => localStorage.setItem('board:42', JSON.stringify(shared.snapshot())))
