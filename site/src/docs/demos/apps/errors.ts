import { createApps, createAppStage } from 'gesture-os/apps'
import { defineDemo } from '../define'

export default defineDemo({
  height: 260,
  html: (s) => `
    <p class="hint">${s.t('One application throws when mounted, another does not exist. The one that was in front comes back.', 'Une application échoue au montage, une autre n’existe pas. Celle qui était devant revient.')}</p>
    <div id="host"></div>
    <ul id="log"></ul>`,
  css: `
    .hint { margin: 0 0 8px; color: var(--muted-foreground); font-size: 13px; }
    #host { position: relative; height: 80px; border: 1px solid var(--border); border-radius: 12px; }
    #host [data-gos-app] { position: absolute; inset: 0; display: grid; place-items: center; }
    #host [data-gos-state="paused"] { display: none; }
    #log { font: 12px/1.8 'IBM Plex Mono', monospace; padding-left: 16px; overflow-wrap: anywhere; }
  `,
  ambient: (s) => {
    const apps = createApps()
    // A stage, or nothing would ever be mounted; and an application already in front.
    createAppStage(s.root.querySelector<HTMLElement>('#host')!, apps)
    apps.register({ id: 'clock', name: 'Clock', mount(el) { el.textContent = 'Clock'; return { unmount() {} } } })
    void apps.open('clock')
    const report = (message: string) => {
      s.root.querySelector('#log')!.appendChild(document.createElement('li')).textContent = `report: ${message}`
    }
    return { apps, report }
  },
})
