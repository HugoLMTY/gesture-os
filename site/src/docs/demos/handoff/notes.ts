import { createHandoff, createMemoryHub, createNotes, type Handoff } from 'gesture-os/handoff'
import { defineDemo, type DemoStage } from '../define'
import { KIT_CSS, addLine, find, onAct } from './lib/kit'

const markup = (s: DemoStage, view: string) => `
  <div class="kit">
    <p class="kit-hint">${s.t('The tablet is simulated: it can send you a note, and receive yours.', 'La tablette est simulée : elle peut vous envoyer une note, et recevoir les vôtres.')}</p>
    <div class="kit-cols">
      <section class="kit-screen"><strong>${s.t('This screen', 'Cet écran')}</strong>${view}</section>
      <section class="kit-screen kit-other">
        <strong>Tablet (${s.t('simulated', 'simulé')})</strong>
        <div class="kit-bar"><button type="button" data-act="send">${s.t('Send a note from the tablet', 'Envoyer une note depuis la tablette')}</button></div>
        <ul data-log></ul>
      </section>
    </div>
  </div>`

function screens(s: DemoStage): Handoff {
  const hub = createMemoryHub()
  const handoff = createHandoff({ transport: hub.join({ name: 'Desk' }) })
  const tablet = createHandoff({ transport: hub.join({ name: 'Tablet' }) })
  const notes = createNotes({ handoff: tablet, name: 'Tablet' })
  const log = find(s.root, '[data-log]')
  notes.on('received', ({ note }) => addLine(log, `${s.t('Received', 'Reçue')}: ${note.text || '…'}`))
  onAct(s.root, 'send', () => {
    const note = notes.create({ text: s.t('Buy bread', 'Acheter du pain') })
    const to = notes.targets()[0]
    if (note && to) void notes.send(note.id, to.id)
  })
  return handoff
}

const props: Record<string, unknown> = {}
let mine: Handoff

export default defineDemo({
  height: 440,
  html: (s) => markup(
      s,
      `<div class="kit-bar"><button type="button" data-act="send-mine">${s.t('Send a new note to the tablet', 'Envoyer une nouvelle note à la tablette')}</button></div>
       <ul data-notes></ul><p data-toast role="status"></p>`,
    ),
  css: KIT_CSS,
  ambient: (s) => {
    const handoff = screens(s)
    const list = find(s.root, '[data-notes]')
    const line = find(s.root, '[data-toast]')
    return {
      handoff,
      draw: (notes: { text: string }[]) => {
        list.replaceChildren()
        for (const note of notes) addLine(list, note.text, 30)
      },
      toast: (text: string) => (line.textContent = text),
    }
  },
  ready: (s, module) => {
    // The Mastok variant writes and sends its notes in the component.
    if (!module.sendNewNote) return
    onAct(s.root, 'send-mine', () => void (module.sendNewNote as () => Promise<void>)())
  },
  mastok: {
    inherit: true,
    height: 640,
    html: (s) => markup(s, '<div data-demo-mount></div>'),
    css: `[data-demo-mount] { position: relative; flex: 1; min-height: 240px; overflow: hidden; }
      @media (min-width: 461px) { .kit-cols { grid-template-columns: minmax(0, 2fr) minmax(0, 1fr); } }`,
    ambient: (s) => {
      mine = screens(s)
      return {}
    },
    props,
    app: () => {
      props.handoff = mine
    },
  },
})
