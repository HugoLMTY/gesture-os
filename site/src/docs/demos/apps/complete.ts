import type { AppDefinition } from 'gesture-os/apps'
import { defineDemo } from '../define'

const applications = (): AppDefinition[] => [
  { id: 'clock', name: 'Clock', mount(el) {
    const tick = () => (el.textContent = new Date().toLocaleTimeString())
    tick()
    const timer = setInterval(tick, 1000)
    return { unmount: () => clearInterval(timer) }
  } },
  { id: 'counter', name: 'Counter', mount(el, ctx) {
    let n = (ctx.state as number | undefined) ?? 0
    const button = el.appendChild(document.createElement('button'))
    button.type = 'button'
    button.textContent = `+1 (${n})`
    button.onclick = () => (button.textContent = `+1 (${++n})`)
    return { snapshot: () => n, unmount: () => button.remove() }
  } },
]

export default defineDemo({
  height: 440,
  html: (s) => `
    <p class="hint">${s.t('Open an application, then go home or to the recent ones. Escape and F2 do the same after a click here.', 'Ouvrez une application, puis revenez à l’accueil ou aux récentes. Échap et F2 font pareil après un clic ici.')}</p>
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
    #switcher { position: absolute; inset: 0; display: flex; flex-wrap: wrap; align-content: center; justify-content: center; gap: 8px; border-radius: 12px; background: var(--muted); }
    #switcher[hidden] { display: none; }
  `,
  ambient: (s) => {
    const APPS = applications()
    const hostEl = s.root.querySelector<HTMLElement>('#host')!
    const launcher = s.root.querySelector<HTMLElement>('#launcher')!
    const homeButton = s.root.querySelector<HTMLButtonElement>('#home')!
    const recentButton = s.root.querySelector<HTMLButtonElement>('#recent')!
    const switcherEl = s.root.querySelector<HTMLElement>('#switcher')!
    const settings = {}
    const report = (message: string) => s.say(message)
    return { APPS, hostEl, launcher, homeButton, recentButton, switcherEl, settings, report }
  },
  mastok: {
    ambient: () => ({}),
    height: 480,
    html: '',
    css: '#demo { padding: 0; } nav { padding: 8px; align-items: center; justify-content: center; flex-wrap: wrap; } nav button { min-height: 44px; min-width: 44px; } [data-gos-app], .ma-app { font-size: 20px; }',
    props: { definitions: applications(), settings: {} },
  },
})
