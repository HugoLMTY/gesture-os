import { createApps, createAppStage } from 'gesture-os/apps'
import { defineDemo } from '../define'

export default defineDemo({
  height: 340,
  html: (s) => `
    <p class="hint">${s.t('Click here, then: Escape goes home, Alt + right arrow goes to the next application, F2 opens the recent ones.', 'Cliquez ici, puis : Échap revient à l’accueil, Alt + flèche droite passe à l’application suivante, F2 ouvre les récentes.')}</p>
    <div id="bar">
      <button type="button" data-app="clock">Clock</button>
      <button type="button" data-app="notes">Notes</button>
    </div>
    <p id="state" role="status"></p>
    <div id="host"></div>`,
  css: `
    .hint { margin: 0 0 8px; color: var(--muted-foreground); font-size: 13px; }
    button { min-height: 44px; margin-right: 8px; padding: 0 18px; border: 1px solid var(--border); border-radius: 999px; background: var(--card); color: var(--foreground); cursor: pointer; }
    #state { min-height: 22px; font-weight: 600; }
    #host { position: relative; height: 130px; border: 1px solid var(--border); border-radius: 12px; }
    #host [data-gos-app] { position: absolute; inset: 0; display: grid; place-items: center; font-size: 24px; }
    #host [data-gos-state="paused"] { display: none; }
  `,
  ambient: (s) => {
    const apps = createApps()
    for (const [id, name] of [['clock', 'Clock'], ['notes', 'Notes']] as const) {
      apps.register({ id, name, mount(el) { el.textContent = name; return { unmount() {} } } })
    }
    const state = s.root.querySelector<HTMLElement>('#state')!
    const draw = () => {
      state.textContent = apps.switcher ? s.t('Recent applications', 'Applications récentes') : (apps.front() ?? s.t('Home', 'Accueil'))
    }
    apps.on('front', draw)
    apps.on('switcher', draw)
    createAppStage(s.root.querySelector<HTMLElement>('#host')!, apps)
    for (const button of s.root.querySelectorAll<HTMLButtonElement>('[data-app]')) button.onclick = () => void apps.open(button.dataset.app!)
    draw()
    return { apps }
  },
})
