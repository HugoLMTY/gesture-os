import type { Presence, Role } from 'gesture-os/presence'
import { defineDemo } from '../define'
import { KIT_CSS, addLine, find, onAct } from '../handoff/lib/kit'
import { join, pair } from './lib/people'

export default defineDemo({
  height: 460,
  html: (s) => `
    <div class="kit">
      <p class="kit-hint">${s.t('Grace is simulated; you own the session. Change her role and see what she may still send.', 'Grace est simulée ; la session vous appartient. Changez son rôle et voyez ce qu’elle peut encore envoyer.')}</p>
      <div class="kit-cols">
        <section class="kit-screen">
          <strong>${s.t('This screen', 'Cet écran')}</strong>
          <div class="kit-bar">
            <button type="button" data-act="my-shape">${s.t('Add a shape for Grace', 'Ajouter une forme chez Grace')}</button>
            <button type="button" data-act="my-comment">${s.t('Comment to Grace', 'Commenter chez Grace')}</button>
          </div>
          <ul data-mine></ul>
        </section>
        <section class="kit-screen kit-other">
          <strong>Grace (${s.t('simulated', 'simulée')})</strong>
          <div class="kit-bar">
            <button type="button" data-act="shape">${s.t('Add a shape', 'Ajouter une forme')}</button>
            <button type="button" data-act="comment">${s.t('Comment', 'Commenter')}</button>
            <button type="button" data-act="role" aria-pressed="false">${s.t('Comments only', 'Commentaires seuls')}</button>
          </div>
          <ul data-theirs></ul>
        </section>
      </div>
    </div>`,
  css: KIT_CSS,
  ambient: (s) => {
    const { hub, transport, other } = pair('Desk', 'Grace')
    void transport.close()
    const presence: Presence = join(hub, s.t('You', 'Vous'))
    const mine = find(s.root, '[data-mine]')
    const theirs = find(s.root, '[data-theirs]')
    other.on('op', ({ type, body }) => addLine(theirs, `${s.t('Received', 'Reçu')} ${type} ${JSON.stringify(body)}`))
    const send = (type: string, body: unknown) => {
      if (!other.op(type, body)) addLine(theirs, s.t(`${type}: not sent, her role does not allow it.`, `${type} : non envoyé, son rôle ne le permet pas.`))
    }
    onAct(s.root, 'shape', () => send('shape:add', { x: 40, y: 8 }))
    onAct(s.root, 'comment', () => send('comment:add', { text: s.t('nice', 'joli') }))
    onAct(s.root, 'role', (button) => {
      const only = button.getAttribute('aria-pressed') !== 'true'
      presence.setRole(other.self.id, only ? 'comment' : 'full')
      button.setAttribute('aria-pressed', String(only))
    })
    return {
      presence,
      apply: (type: string, body: unknown, from: string, role: Role) =>
        addLine(mine, `apply(${type}, ${JSON.stringify(body)}), ${presence.get(from)?.name}, ${role}`),
      warn: (text: string) => addLine(mine, text),
    }
  },
  ready: (s, module) => {
    onAct(s.root, 'my-shape', () => (module.addShape as (x: number, y: number) => void)(10, 20))
    onAct(s.root, 'my-comment', () => (module.comment as (text: string) => void)(s.t('here?', 'ici ?')))
  },
})
