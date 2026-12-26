import type { Apps } from 'gesture-os/apps'
declare const apps: Apps
declare const launcher: HTMLElement
declare const switcherEl: HTMLElement
declare const homeButton: HTMLButtonElement
declare const recentButton: HTMLButtonElement
// ---8<---
const button = (text: string, onclick: () => void) => {
  const b = document.createElement('button')
  b.textContent = text
  b.onclick = onclick
  return b
}
const nameOf = (id: string) => apps.get(id)?.name ?? id

const draw = () => {
  launcher.replaceChildren(...apps.list().map((app) => button(app.name, () => apps.open(app.id))))
  switcherEl.hidden = !apps.switcher
  switcherEl.replaceChildren(...apps.runs().map((run) => {          // the most recent first
    const card = document.createElement('div')
    card.append(button(nameOf(run.app), () => apps.open(run.app)), button('Close', () => apps.close(run.run)))
    return card
  }))
}
apps.on('list', draw)
apps.on('runs', draw)
apps.on('switcher', draw)
draw()

homeButton.onclick = () => apps.home()
recentButton.onclick = () => apps.setSwitcher(!apps.switcher)      // `open` and `home` close it
