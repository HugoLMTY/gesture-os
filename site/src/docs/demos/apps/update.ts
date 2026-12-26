import { createApps } from 'gesture-os/apps'
import { defineDemo } from '../define'

export default defineDemo({
  height: 240,
  html: (s) => `
    <p class="hint">${s.t('The launcher, drawn again after each update: “Notes” was renamed and got an icon name.', 'Le lanceur, redessiné après chaque mise à jour : « Notes » a changé de nom et reçu une icône.')}</p>
    <div id="launcher"></div>
    <ul id="log"></ul>`,
  css: `
    .hint { margin: 0 0 8px; color: var(--muted-foreground); font-size: 13px; }
    #launcher { display: flex; gap: 8px; }
    #launcher span { min-height: 44px; padding: 10px 16px; border: 1px solid var(--border); border-radius: 12px; background: var(--card); }
    #log { font: 12px/1.8 'IBM Plex Mono', monospace; padding-left: 16px; }
  `,
  ambient: (s) => {
    const apps = createApps()
    apps.register({ id: 'notes', name: 'Notes', icon: 'notebook', color: '#c80', mount: () => ({ unmount() {} }) })
    const launcher = s.root.querySelector<HTMLElement>('#launcher')!
    const log = s.root.querySelector<HTMLElement>('#log')!
    const line = (text: string) => (log.appendChild(document.createElement('li')).textContent = text)
    apps.on('update', ({ id, changed }) => line(`update '${id}': ${changed.join(', ')}`))
    apps.on('refused', ({ what, id, reason }) => line(`refused ${what} '${id}': ${reason}`))
    const drawLauncher = () => {
      launcher.replaceChildren(...apps.list().map((app) => {
        const item = document.createElement('span')
        item.textContent = `${app.name} (${app.icon ?? s.t('no icon', 'sans icône')})`
        return item
      }))
    }
    drawLauncher()
    return { apps, drawLauncher }
  },
})
