declare const host: HTMLElement                              // <div id="home">, with a size
declare const appsHost: HTMLElement                          // <div id="apps">, over it, with a size
declare const back: HTMLButtonElement                        // <button>Home</button>, over the applications
// ---8<---
import { createApps, createAppStage, elementBox } from 'gesture-os/apps'
import { createHome, createHomeStage } from 'gesture-os/home'
import { attachPager } from 'gesture-os/pages'

const apps = createApps({ box: elementBox })
for (const id of ['notes', 'particles', 'sky']) {
  apps.register({ id, name: id, mount(el) { el.textContent = id; return { unmount() {} } } })
}

const home = createHome({
  apps,                                                      // or later: home.setApps(apps)
  rules: { limits: { columns: 4, rows: 6 } },
  doc: { v: 1, pages: [
    { id: 'main', kind: 'grid', backdrop: 'sky', tiles: [    // 'sky' runs behind the tiles
      { id: 'notes', type: 'app', ref: 'notes', col: 0, row: 0, width: 1, height: 1 },
    ] },
    { id: 'play', kind: 'app', app: 'particles', tiles: [] },  // a page that is an application
  ] },
})

createHomeStage(host, home)                                  // draws the backdrop and the app page
attachPager(host, home.pages)                                // swipe sideways to the 'particles' page
createAppStage(appsHost, apps)                               // draws the application a tile opens
appsHost.hidden = true
apps.on('front', ({ front }) => (appsHost.hidden = front === null))   // back to the home: apps.home()
back.onclick = () => apps.home()                             // a tap on the 'notes' icon opens it, this leaves it
