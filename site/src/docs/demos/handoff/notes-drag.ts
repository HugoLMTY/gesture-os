import { createHandoff, createHandoffSpatial, createMemoryHub, createNotes, trackHandoffSpatial } from 'gesture-os/handoff'
import { defineDemo } from '../define'
import { KIT_CSS, addLine, find, onAct } from './lib/kit'
import { dragToSide } from './lib/drag'

const PHONE = { width: 300, height: 600 }

export default defineDemo({
  height: 440,
  html: (s) => `
    <div class="kit">
      <p class="kit-hint">${s.t('The tablet on the right is simulated. Drag the note by its header to the right edge of this screen.', 'La tablette à droite est simulée. Faites glisser la note par son en-tête vers le bord droit de cet écran.')}</p>
      <div class="desk">
        <div class="host">
          <div class="note"><header>${s.t('Drag me', 'Glissez-moi')}</header><p></p></div>
        </div>
        <section class="kit-screen kit-other tablet">
          <strong>${s.t('Tablet (simulated)', 'Tablette (simulée)')}</strong>
          <ul data-log></ul>
          <div class="kit-bar"><button type="button" data-act="back" disabled>${s.t('Send it back', 'La renvoyer')}</button></div>
        </section>
      </div>
    </div>`,
  css: `${KIT_CSS}
    .desk { display: flex; gap: 8px; flex: 1; min-height: 0; }
    .host { position: relative; flex: 1; min-width: 0; overflow: hidden; border: 1px solid var(--border); border-radius: 12px; }
    .tablet { flex: none; width: 108px; padding: 6px; }
    .tablet button { padding: 0 6px; font-size: 12px; }
    .note { position: absolute; left: 16px; top: 40%; width: 150px; border: 1px solid var(--border); border-radius: 12px; background: var(--card); box-shadow: 0 6px 18px rgb(0 0 0 / .18); overflow: hidden; }
    .note header { display: flex; align-items: center; min-height: 44px; padding: 0 10px; background: var(--muted); font-weight: 600; cursor: grab; touch-action: none; user-select: none; -webkit-user-select: none; }
    .note p { margin: 0; padding: 10px; }
    .host[data-gos-handoff="aiming"] .note { left: calc(var(--gos-handoff-x) * 1px); top: calc(var(--gos-handoff-y) * 1px); translate: -50% -22px; }
    .host[data-gos-handoff-edge="right"] { box-shadow: inset calc(var(--gos-handoff-progress) * -14px) 0 0 var(--primary); }
  `,
  ambient: (s) => {
    const hub = createMemoryHub()
    const host = find(s.root, '.host')
    const card = find(s.root, '.note')
    const transport = hub.join({ name: 'Desk' })
    const handoff = createHandoff({ transport })
    const notes = createNotes({ handoff, name: 'Desk' })
    const noteId = notes.create({ text: s.t('Call Léa back', 'Rappeler Léa') })!.id
    const size = () => ({ width: host.clientWidth, height: host.clientHeight })
    const spatial = createHandoffSpatial({ handoff, transport, device: 'desk', size })
    trackHandoffSpatial(host, spatial)

    const link = hub.join({ name: 'Tablet' })
    const theirs = createHandoff({ transport: link })
    const tablet = createNotes({ handoff: theirs, name: 'Tablet' })
    const their = createHandoffSpatial({ handoff: theirs, transport: link, device: 'tablet', size: () => PHONE })
    spatial.place({ x: 0, y: 0, width: 200, height: 130 })
    spatial.place({ x: 205, y: 0, width: 80, height: 130 }, 'tablet')

    const show = () => {
      const note = notes.get(noteId)
      card.hidden = !note
      card.querySelector('p')!.textContent = note?.text ?? ''
    }
    notes.on('change', show)
    show()
    const log = find(s.root, '[data-log]')
    const back = onAct(s.root, 'back', () => {
      // The note's own gesture, from the tablet's side.
      const [note] = tablet.list()
      const mode = note && tablet.aim(note.id)
      if (mode) {
        dragToSide(their, 'left', PHONE, 0.4, { view: tablet.view, mode })
        setTimeout(() => tablet.aim(null), 1500)
      }
    })
    tablet.on('change', (list) => {
      log.replaceChildren()
      for (const note of list) addLine(log, note.text)
      back.disabled = !list.length
    })
    return {
      notes,
      spatial,
      header: card.querySelector('header'),
      noteId,
      at: (e: PointerEvent) => {
        const r = host.getBoundingClientRect()
        return { x: e.clientX - r.left, y: e.clientY - r.top }
      },
    }
  },
})
