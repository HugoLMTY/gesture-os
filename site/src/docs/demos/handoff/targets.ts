import { createHandoff, createMemoryHub, type Handoff } from 'gesture-os/handoff'
import { defineDemo, type DemoStage } from '../define'
import { KIT_CSS, addLine, find, onAct } from './lib/kit'

const markup = (s: DemoStage) => `
  <div class="kit">
    <p class="kit-hint">${s.t('The other screens are simulated. Make the phone join, send from here, then send something back.', 'Les autres écrans sont simulés. Faites arriver le téléphone, envoyez depuis ici, puis faites renvoyer quelque chose.')}</p>
    <div class="kit-cols">
      <section class="kit-screen">
        <strong>${s.t('This screen', 'Cet écran')}</strong>
        <textarea data-doc rows="2">${s.t('A document to send', 'Un document à envoyer')}</textarea>
        <div class="kit-bar" data-list></div>
      </section>
      <section class="kit-screen kit-other">
        <strong>${s.t('The other screens (simulated)', 'Les autres écrans (simulés)')}</strong>
        <div class="kit-bar">
          <button type="button" data-act="phone" aria-pressed="false">${s.t('Phone joins', 'Le téléphone arrive')}</button>
          <button type="button" data-act="back">${s.t('Tablet sends one back', 'La tablette en renvoie un')}</button>
        </div>
        <ul data-log></ul>
      </section>
    </div>
  </div>`

/** This screen's handoff with its document, a tablet that is there, and a phone that comes and goes. */
function screens(s: DemoStage): Handoff {
  const hub = createMemoryHub()
  const handoff = createHandoff({ transport: hub.join({ name: s.t('This screen', 'Cet écran') }) })
  const text = find<HTMLTextAreaElement>(s.root, '[data-doc]')
  handoff.register(text, {
    kind: 'doc',
    serialize: () => text.value,
    hydrate: (c) => void (text.value = String(c)),
    close: () => void (text.value = ''),
  })
  const log = find(s.root, '[data-log]')
  const other = (name: string) => {
    const link = hub.join({ name })
    const its = createHandoff({ transport: link })
    let held = s.t(`A document from the ${name}`, `Un document venu de : ${name}`)
    its.register({}, {
      kind: 'doc',
      serialize: () => held,
      hydrate: (c) => {
        held = String(c)
        addLine(log, `${name} ← ${held}`)
      },
    })
    return { handoff: its, leave: () => (its.destroy(), link.close()) }
  }
  const tablet = other('Tablet')
  let phone: ReturnType<typeof other> | null = null
  onAct(s.root, 'phone', (button) => {
    if (phone) {
      phone.leave()
      phone = null
    } else phone = other('Phone')
    button.setAttribute('aria-pressed', String(!!phone))
  })
  onAct(s.root, 'back', () => {
    const to = tablet.handoff.targets().find((t) => t.name === s.t('This screen', 'Cet écran'))
    if (to) void tablet.handoff.send(to.id, { mode: 'copy' })
  })
  return handoff
}

export default defineDemo({
  height: 460,
  html: (s) => markup(s),
  css: KIT_CSS,
  ambient: (s) => {
    const handoff = screens(s)
    const list = find(s.root, '[data-list]')
    return { handoff, list }
  },
  // The Mastok example draws its chips only while a handoff is open, which its handle (a slot it leaves empty) does.
  mastok: false,
})
