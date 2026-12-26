import { createApps, createAppStage } from 'gesture-os/apps'
import { defineDemo } from '../define'

let host: HTMLElement
const apps = createApps()

export default defineDemo({
  height: 440,
  html: (s) => `
    <p class="hint">${s.t('Open both applications, then “Recent”.', 'Ouvrez les deux applications, puis « Récentes ».')}</p>
    <div id="launcher"></div>
    <div id="stack"><div id="host"></div><div id="switcher" hidden></div></div>
    <div id="bar">
      <button type="button" id="home">${s.t('Home', 'Accueil')}</button>
      <button type="button" id="recent">${s.t('Recent', 'Récentes')}</button>
    </div>`,
  css: `
    #demo { display: flex; flex-direction: column; gap: 8px; }
    .hint { margin: 0; color: var(--muted-foreground); font-size: 13px; }
    #launcher, #bar { display: flex; justify-content: center; gap: 8px; min-height: 44px; }
    button { min-height: 44px; padding: 0 18px; border: 1px solid var(--border); border-radius: 999px; background: var(--card); color: var(--foreground); cursor: pointer; }
    #stack { position: relative; flex: 1; min-height: 0; border: 1px solid var(--border); border-radius: 12px; }
    #host { position: relative; height: 100%; }
    #host [data-gos-app] { position: absolute; inset: 0; display: grid; place-items: center; font-size: 24px; }
    #host [data-gos-state="paused"] { display: none; }
    #switcher { position: absolute; inset: 0; display: flex; flex-wrap: wrap; align-content: center; justify-content: center; gap: 12px; border-radius: 12px; background: var(--muted); }
    #switcher[hidden] { display: none; }
    #switcher > div { display: flex; gap: 4px; }
  `,
  ambient: (s) => {
    for (const [id, name] of [['notes', 'Notes'], ['timer', 'Timer']] as const) {
      apps.register({ id, name, mount(el) { el.textContent = name; return { unmount() {} } } })
    }
    host = s.root.querySelector<HTMLElement>('#host')!
    const launcher = s.root.querySelector<HTMLElement>('#launcher')!
    const switcherEl = s.root.querySelector<HTMLElement>('#switcher')!
    const homeButton = s.root.querySelector<HTMLButtonElement>('#home')!
    const recentButton = s.root.querySelector<HTMLButtonElement>('#recent')!
    return { apps, launcher, switcherEl, homeButton, recentButton }
  },
  // The example draws the launcher and the cards; the applications themselves need a stage.
  ready: (stage) => {
    if (stage.variant === 'gos') createAppStage(host, apps)
  },
  mastok: { inherit: true, ambient: () => ({}), height: 620, html: '', css: 'nav { flex-wrap: wrap; align-items: center; } button { min-height: 44px; min-width: 44px; } p { text-align: center; font-size: 22px; }' },
})
