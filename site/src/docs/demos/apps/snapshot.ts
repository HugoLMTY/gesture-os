import { createApps, createAppStage } from 'gesture-os/apps'
import { defineDemo } from '../define'

export default defineDemo({
  height: 340,
  html: (s) => `
    <p class="hint">${s.t('Open the counter, count, go home, then reload: its number is back.', 'Ouvrez le compteur, comptez, revenez à l’accueil, puis rechargez : son nombre est revenu.')}</p>
    <button type="button" id="open">${s.t('Counter', 'Compteur')}</button>
    <button type="button" id="home">${s.t('Home', 'Accueil')}</button>
    <button type="button" id="reload">${s.t('Reload', 'Recharger')}</button>
    <div id="host"></div>`,
  css: `
    .hint { margin: 0 0 8px; color: var(--muted-foreground); font-size: 13px; }
    button { min-height: 44px; margin: 0 8px 8px 0; padding: 0 18px; border: 1px solid var(--border); border-radius: 999px; background: var(--card); color: var(--foreground); cursor: pointer; }
    #host { position: relative; height: 140px; border: 1px solid var(--border); border-radius: 12px; }
    #host [data-gos-app] { position: absolute; inset: 0; display: grid; place-items: center; }
    #host [data-gos-state="paused"] { display: none; }
  `,
  ambient: (s) => {
    const apps = createApps()
    apps.register({ id: 'counter', name: 'Counter', mount(el, ctx) {
      let n = (ctx.state as number | undefined) ?? 0
      const button = el.appendChild(document.createElement('button'))
      button.type = 'button'
      button.textContent = `+1 (${n})`
      button.onclick = () => (button.textContent = `+1 (${++n})`)
      return { snapshot: () => n, unmount: () => button.remove() }
    } })
    createAppStage(s.root.querySelector<HTMLElement>('#host')!, apps)
    s.root.querySelector<HTMLButtonElement>('#open')!.onclick = () => void apps.open('counter')
    s.root.querySelector<HTMLButtonElement>('#home')!.onclick = () => apps.home()
    s.root.querySelector<HTMLButtonElement>('#reload')!.onclick = () => location.reload()
    return { apps }
  },
})
