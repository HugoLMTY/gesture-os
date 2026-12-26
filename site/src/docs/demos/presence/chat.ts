import { createCursorChat, type Presence } from 'gesture-os/presence'
import { defineDemo } from '../define'
import { KIT_CSS, find } from '../handoff/lib/kit'
import { BOARD_CSS, join, pair, wander } from './lib/people'

/** Grace and her chat: she answers what this screen sends. */
function grace(t: (en: string, fr: string) => string, her: Presence) {
  const chat = createCursorChat({ presence: her })
  let heard = 0
  chat.on('message', ({ id, message }) => {
    if (id === her.self.id || !message || message.typing) return
    const answer = [t('Got it!', 'Bien reçu !'), t('I agree.', 'Je suis d’accord.'), t('Let me look.', 'Je regarde.')][heard++ % 3]!
    setTimeout(() => chat.type(answer.slice(0, 4)), 700)
    setTimeout(() => chat.send(answer), 1500)
  })
  return chat
}

let mine: Presence
const props: Record<string, unknown> = {}

export default defineDemo({
  height: 380,
  html: (s) => `
    <div class="kit">
      <p class="kit-hint">${s.t('Grace is simulated. Type, then press Enter: she sees it as you type, and answers.', 'Grace est simulée. Écrivez, puis appuyez sur Entrée : elle le voit pendant que vous tapez, et répond.')}</p>
      <ul data-bubbles></ul>
      <input type="text" data-say placeholder="${s.t('Say something…', 'Dites quelque chose…')}" aria-label="${s.t('Message', 'Message')}" />
    </div>`,
  css: `${KIT_CSS} [data-bubbles] { flex: 1; margin: 0; padding: 0; list-style: none; } [data-bubbles] li { width: fit-content; max-width: 100%; margin-bottom: 8px; padding: 8px 12px; border: 1px solid var(--border); border-radius: 14px; background: var(--card); overflow-wrap: anywhere; }`,
  ambient: (s) => {
    const { hub, transport, other } = pair(s.t('You', 'Vous'), 'Grace')
    void transport.close()
    const presence = join(hub, s.t('You', 'Vous'))
    const chat = grace(s.t, other)
    setTimeout(() => chat.send(s.t('Hello! Write to me.', 'Bonjour ! Écrivez-moi.')), 800)
    const list = find(s.root, '[data-bubbles]')
    return {
      presence,
      input: find<HTMLInputElement>(s.root, '[data-say]'),
      drawBubble: (id: string, text: string | null) => {
        let item = list.querySelector<HTMLElement>(`[data-from="${id}"]`)
        if (text === null) return item?.remove()
        if (!item) {
          item = list.appendChild(document.createElement('li'))
          item.dataset.from = id
        }
        item.textContent = `${presence.get(id)?.name ?? ''}: ${text}`
      },
    }
  },
  mastok: {
    height: 480,
    html: (s) => `
      <div class="kit">
        <p class="kit-hint">${s.t('Grace is simulated. Point at the board, press “/”, write and press Enter: she answers.', 'Grace est simulée. Pointez le tableau, appuyez sur « / », écrivez puis Entrée : elle répond.')}</p>
        <div data-demo-mount></div>
      </div>`,
    css: `${BOARD_CSS} [data-demo-mount] { border: 1px solid var(--border); border-radius: 12px; }`,
    ambient: (s) => {
      const { hub, transport, other } = pair(s.t('You', 'Vous'), 'Grace')
      void transport.close()
      mine = join(hub, s.t('You', 'Vous'))
      const chat = grace(s.t, other)
      wander((at) => other.cursor(at))
      const hello = () => chat.send(s.t('Hello! Press “/”.', 'Bonjour ! Appuyez sur « / ».'))
      setTimeout(hello, 800)
      return {}
    },
    props,
    app: () => {
      props.presence = mine
    },
  },
})
