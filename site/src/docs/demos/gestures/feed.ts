import { defineDemo } from '../define'

export default defineDemo({
  height: 220,
  html: (s) => `
    <p class="hint">${s.t('No pointer here: the code feeds a press, a move and a release itself. This is what the drag handler logged. Reset runs it again.', 'Pas de pointeur ici : le code envoie lui-même un appui, un mouvement et un relâchement. Voici ce que le gestionnaire de glisser a noté. Réinitialiser le relance.')}</p>
    <ol id="log"></ol>`,
  css: `
    .hint { margin: 0 0 8px; color: var(--muted-foreground); font-size: 12px; }
    #log { margin: 0; font: 14px/1.8 'IBM Plex Mono', ui-monospace, monospace; }
  `,
  ambient: (s) => {
    const list = s.root.querySelector<HTMLElement>('#log')!
    const log = console.log
    console.log = (...parts: unknown[]) => {
      list.appendChild(document.createElement('li')).textContent = parts.join(' ')
      log(...parts)
    }
    return {}
  },
})
