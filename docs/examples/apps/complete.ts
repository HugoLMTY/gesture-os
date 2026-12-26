import type { AppDefinition } from 'gesture-os/apps'
declare const APPS: AppDefinition[]                 // your applications, each with a `mount`
declare const hostEl: HTMLElement                   // position: relative, with a size
declare const launcher: HTMLElement
declare const homeButton: HTMLButtonElement
declare const recentButton: HTMLButtonElement
declare const switcherEl: HTMLElement
declare const settings: unknown                     // the user's profile overrides, parsed JSON
declare function report(message: string): void
// ---8<---
import { attachKeys, createCommands } from 'gesture-os'
import { appCommands, createApps, createAppStage, elementBox, resolveProfile } from 'gesture-os/apps'

const os = createCommands({ bindings: { 'app.home': ['key:Escape'], 'app.switcher': ['key:F2'] } })
const apps = createApps({ profile: resolveProfile('tablet', settings), box: elementBox, commands: os })
const cleanup: (() => void)[] = [createAppStage(hostEl, apps), appCommands(apps, os, { always: ['key:Escape'] }), attachKeys(window, os)]

apps.on('error', ({ app, phase }) => report(`${app}: ${phase} failed`))
apps.on('refused', ({ what, id, reason }) => report(`${what} ${id}: ${reason}`))

const button = (text: string, onclick: () => void) => {
  const b = document.createElement('button')
  b.textContent = text
  b.onclick = onclick
  return b
}
const draw = () => {
  launcher.replaceChildren(...apps.list().map((app) => button(app.name, () => apps.open(app.id))))
  homeButton.hidden = apps.front() === null
  switcherEl.hidden = !apps.switcher
  switcherEl.replaceChildren(...apps.runs().map((run) => button(apps.get(run.app)?.name ?? run.app, () => apps.open(run.app))))
}
for (const type of ['list', 'runs', 'front', 'switcher'] as const) cleanup.push(apps.on(type, draw))
homeButton.onclick = () => apps.home()
recentButton.onclick = () => apps.setSwitcher(!apps.switcher)

for (const app of APPS) apps.register(app)
draw()

const saved = localStorage.getItem('apps')
if (saved) apps.restore(JSON.parse(saved))
const save = () => localStorage.setItem('apps', JSON.stringify(apps.snapshot()))
apps.on('front', save)
window.addEventListener('pagehide', save)
cleanup.push(() => window.removeEventListener('pagehide', save))

export function stop() {
  for (const off of cleanup) off()
  apps.destroy()
}
