import type { Handoff, Note, NotesStore } from 'gesture-os/handoff'
declare const handoff: Handoff
declare function draw(notes: readonly Note[]): void
declare function toast(text: string): void
// ---8<---
import { createNotes } from 'gesture-os/handoff'

const store: NotesStore = {
  load: () => JSON.parse(localStorage.getItem('notes') ?? 'null'),
  save: (data) => localStorage.setItem('notes', JSON.stringify(data)),
}
const notes = createNotes({ handoff, name: 'Desk', store })    // the app's handoff, not a second one
notes.on('change', draw)
notes.on('received', ({ note, from }) => toast(`${from.name}: ${note.text}`))

export async function sendNewNote() {
  const note = notes.create({ text: 'Call Léa back' })
  const [first] = notes.targets()                              // the screens that accept notes
  if (!note || !first) return
  const [result] = await notes.send(note.id, first.id)         // one result per screen
  if (!result.ok) toast(result.code ?? result.reason)          // the note stayed here
}
