import type { Handoff } from 'gesture-os/handoff'
declare const handoff: Handoff
declare function draw(notes: unknown): void
// ---8<---
import { createNotes } from 'gesture-os/handoff'

const notes = createNotes({ handoff, name: 'Desk' })
notes.on('change', () => draw(notes.list()))

const note = notes.create({ text: 'Call Léa back' })
const [first] = notes.targets()
if (note && first) await notes.send(note.id, first.id)  // the note leaves for the other screen
