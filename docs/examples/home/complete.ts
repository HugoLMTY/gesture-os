declare const host: HTMLElement                              // <div id="home">, with a size
declare const appsHost: HTMLElement                          // <div id="apps">, over it, with a size
// ---8<---
import { attachKeys, createCommands } from 'gesture-os'
import { createApps, createAppStage, elementBox } from 'gesture-os/apps'
import { createHome, createHomeStage, homeCommands, type HomeRules } from 'gesture-os/home'
import { attachPager } from 'gesture-os/pages'

const apps = createApps({ box: elementBox })
apps.register({ id: 'notes', name: 'Notes', mount(el) { el.textContent = 'Notes'; return { unmount() {} } } })
apps.on('error', ({ app, phase }) => console.error(`${app}: ${phase} failed`))

const rules: HomeRules = { limits: { columns: 4, rows: 6 }, uniqueRef: true }
const fallback = { v: 1, pages: [
  { id: 'main', kind: 'grid', tiles: [
    { id: 'clock', type: 'widget', ref: 'clock', col: 0, row: 0, width: 2, height: 2 },
    { id: 'notes', type: 'app', ref: 'notes', col: 2, row: 0, width: 1, height: 1 },
  ] },
  { id: 'more', kind: 'grid', tiles: [] },
] }

const home = createHome({ apps, rules, doc: fallback })
try {
  home.restore(JSON.parse(localStorage.getItem('home') ?? 'null'))   // absent or wrong: the fallback stays
} catch {
  localStorage.removeItem('home')
}
const save = () => {
  try {
    localStorage.setItem('home', JSON.stringify(home.snapshot()))
  } catch {
    console.warn('the home screen was not saved')
  }
}
home.on('commit', ({ doc }) => home.setDoc(doc))
home.on('doc', save)
home.on('view', save)

createHomeStage(host, home, {
  tile(el, tile) { el.textContent = apps.get(tile.ref)?.name ?? tile.ref },
})
createAppStage(appsHost, apps)
appsHost.hidden = true
apps.on('front', ({ front }) => (appsHost.hidden = front === null))
attachPager(host, home.pages)

const os = createCommands({
  bindings: { 'home.next': ['key:ArrowRight'], 'home.prev': ['key:ArrowLeft'], 'home.show': ['key:Escape'] },
})
homeCommands(home, os)
attachKeys(window, os)
home.on('tile', ({ tile }) => console.log('tapped', tile.ref))
