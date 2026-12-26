// Linked notes: two screens in one page, joined by an in-memory transport. In an app, only the transport changes
// (`broadcastTransport` between tabs, a relay between devices): the handoff, the notes and the screen edges stay.
import { createHandoff, createHandoffSpatial, createNotes } from 'gesture-os/handoff'
import { createMemoryHub } from 'gesture-os/transport'
import { notePreview } from 'mastok/notes'
import { SCREEN_NAMES, type ScreenId } from './page'

/** Where a note lands: the lower right, clear of the widgets. Shares of the screen. */
export const NOTE_PLACE = { x: 0.42, y: 0.58 }

export type LinkedScreen = ReturnType<typeof linkScreens>['screens'][ScreenId]

export function linkScreens(locale: 'en' | 'fr') {
  // The hub lives in this page only: another tab, or another visitor, never sees these two screens.
  const hub = createMemoryHub()

  function screen(id: ScreenId) {
    const transport = hub.join({ id, name: SCREEN_NAMES[id][locale] })
    const handoff = createHandoff({ transport })
    const notes = createNotes({ handoff, preview: (note) => notePreview(note) })
    // The screen edges: the controller asks for the size of the element the note is dragged in.
    let box: HTMLElement | null = null
    const spatial = createHandoffSpatial({ handoff, transport, device: id, size: () => ({ width: box?.clientWidth ?? 0, height: box?.clientHeight ?? 0 }) })
    notes.on('received', (e) => {
      if (!e.updated) notes.move(e.note.id, NOTE_PLACE)
    })
    return { id, transport, handoff, notes, spatial, setBox: (el: HTMLElement) => (box = el) }
  }

  const screens = { living: screen('living'), kitchen: screen('kitchen') }

  /** Says where the screens are, so that a note dragged to the shared edge goes across. In millimetres, roughly. */
  function arrange(stacked: boolean) {
    const first = { x: 0, y: 0, width: 100, height: 110 }
    const second = stacked ? { ...first, y: 120 } : { ...first, x: 110 }
    for (const { spatial } of Object.values(screens)) {
      spatial.place(first, 'living')
      spatial.place(second, 'kitchen')
    }
  }

  function destroy() {
    for (const s of Object.values(screens)) {
      s.notes.destroy()
      s.spatial.destroy()
      s.handoff.destroy()
      s.transport.close()
    }
  }

  return { screens, arrange, destroy }
}
