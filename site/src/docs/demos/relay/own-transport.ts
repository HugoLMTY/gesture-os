import { createTransportBase, type Transport } from 'gesture-os/transport'
import { defineDemo } from '../define'
import { KIT_CSS, addLine, find, onAct } from '../handoff/lib/kit'

let other: Transport

export default defineDemo({
  height: 400,
  html: (s) => `
    <div class="kit">
      <p class="kit-hint">${s.t('Both ends of the MessagePort are in this frame: A is the example’s transport, B is simulated.', 'Les deux bouts du MessagePort sont dans ce cadre : A est le transport de l’exemple, B est simulé.')}</p>
      <div class="kit-cols">
        <section class="kit-screen"><strong>Frame A</strong><div class="kit-bar"><button type="button" data-act="a">${s.t('Send to B', 'Envoyer à B')}</button></div><ul data-a></ul></section>
        <section class="kit-screen kit-other"><strong>Frame B (${s.t('simulated', 'simulé')})</strong><div class="kit-bar"><button type="button" data-act="b">${s.t('Send to A', 'Envoyer à A')}</button></div><ul data-b></ul></section>
      </div>
    </div>`,
  css: KIT_CSS,
  ambient: (s) => {
    const channel = new MessageChannel()
    const base = createTransportBase({
      self: { id: 'frame-b', name: 'Frame B', kind: 'own' },
      post: (envelope) => (channel.port2.postMessage(envelope), true),
    })
    channel.port2.onmessage = (e) => base.receive(e.data)
    base.setPeers([{ id: 'frame-a', name: 'Frame A', kind: 'own' }])
    other = base.transport
    return { port: channel.port1, otherId: 'frame-b' }
  },
  ready: (s, module) => {
    const link = module.link as Transport
    const a = find(s.root, '[data-a]')
    const b = find(s.root, '[data-b]')
    link.on('app:demo', (msg) => addLine(a, `${msg.from}: ${String(msg.body)}`))
    other.on('app:demo', (msg) => addLine(b, `${msg.from}: ${String(msg.body)}`))
    let n = 0
    onAct(s.root, 'a', () => link.send({ channel: 'app:demo', type: 'hi', body: `${s.t('message', 'message')} ${++n}` }))
    onAct(s.root, 'b', () => other.send({ channel: 'app:demo', type: 'hi', body: `${s.t('message', 'message')} ${++n}` }))
  },
})
