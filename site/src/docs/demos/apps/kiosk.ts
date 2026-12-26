import type { AppDefinition } from 'gesture-os/apps'
import { defineDemo } from '../define'

export default defineDemo({
  height: 320,
  html: (s) => `
    <p class="hint">${s.t('The settings were opened over the game, then “home” closed them. Play, then try to close the game.', 'Les réglages se sont ouverts par-dessus le jeu, puis « home » les a fermés. Jouez, puis essayez de fermer le jeu.')}</p>
    <div id="host"></div>`,
  css: `
    .hint { margin: 0 0 8px; color: var(--muted-foreground); font-size: 13px; }
    button { min-height: 44px; margin: 4px; padding: 0 18px; border: 1px solid var(--border); border-radius: 999px; background: var(--card); color: var(--foreground); cursor: pointer; }
    #host { position: relative; height: 180px; border: 1px solid var(--border); border-radius: 12px; }
    #host [data-gos-app] { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; }
    #host [data-gos-state="paused"] { display: none; }
  `,
  ambient: (s) => {
    const game: AppDefinition = { id: 'game', name: 'Game', mount(el, ctx) {
      let n = 0
      const button = (text: string, press: () => void) => {
        const b = el.appendChild(document.createElement('button'))
        b.type = 'button'
        b.textContent = text
        b.onclick = press
        return b
      }
      const play = button(s.t('Play (0)', 'Jouer (0)'), () => (play.textContent = s.t(`Play (${++n})`, `Jouer (${n})`)))
      button(s.t('Close the game', 'Fermer le jeu'), () => {
        ctx.close()
        s.say(s.t('Refused: the base of a kiosk stays', 'Refusé : la base d’un kiosque reste'))
      })
      return { unmount: () => el.replaceChildren() }
    } }
    const settingsApp: AppDefinition = { id: 'settings', name: 'Settings', mount(el) { el.textContent = 'Settings'; return { unmount() {} } } }
    const hostEl = s.root.querySelector<HTMLElement>('#host')!
    return { game, settingsApp, hostEl }
  },
})
