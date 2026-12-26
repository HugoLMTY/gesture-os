import { broadcastTransport } from 'gesture-os/transport'
import { defineDemo } from '../define'
import { KIT_CSS, addLine, find, onAct, ownChannel } from '../handoff/lib/kit'

export default defineDemo({
  height: 420,
  html: (s) => `
    <div class="kit">
      <p class="kit-hint">${s.t('The second screen, “Tablet”, is simulated in this frame. The example greets it as soon as it sees it.', 'Le second écran, « Tablet », est simulé dans ce cadre. L’exemple le salue dès qu’il le voit.')}</p>
      <div class="kit-cols">
        <section class="kit-screen"><strong>Desk</strong><ul data-mine></ul></section>
        <section class="kit-screen kit-other">
          <strong>Tablet (${s.t('simulated', 'simulé')})</strong>
          <div class="kit-bar"><button type="button" data-act="send">${s.t('Send a note', 'Envoyer une note')}</button></div>
          <ul data-theirs></ul>
        </section>
      </div>
    </div>`,
  css: KIT_CSS,
  ambient: (s) => {
    ownChannel('relay/minimal')
    const tablet = broadcastTransport({ name: 'Tablet' })
    const theirs = find(s.root, '[data-theirs]')
    tablet.on('app:notes', (msg) => addLine(theirs, JSON.stringify(msg.body)))
    onAct(s.root, 'send', () => {
      tablet.send({ channel: 'app:notes', type: 'add', body: { text: s.t('Hello from the tablet', 'Bonjour de la tablette') } })
    })
    const mine = find(s.root, '[data-mine]')
    return { show: (note: unknown) => addLine(mine, `show(${JSON.stringify(note)})`) }
  },
})
