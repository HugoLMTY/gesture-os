import type { Apps } from 'gesture-os/apps'
declare const apps: Apps
declare function render(): void
declare function openWidget(ref: string): void
declare function save(doc: unknown): void
// ---8<---
import { createHome } from 'gesture-os/home'

const home = createHome({
  apps,
  rules: { limits: { columns: 6, rows: 12 } },
  doc: {
    v: 1,
    pages: [
      { id: 'main', kind: 'grid', tiles: [
        { id: 't1', type: 'widget', ref: 'clock', col: 0, row: 0, width: 2, height: 2 },
        { id: 't2', type: 'app', ref: 'notes', col: 2, row: 0, width: 1, height: 1 },
      ] },
      { id: 'play', kind: 'app', app: 'particles', tiles: [] },
    ],
  },
})

// home does not touch the DOM: you draw home.pages and home.tiles() (or MHome of mastok does)
home.on('change', render)                               // all but the page drag, which is on home.pages
home.on('tile', ({ tile }) => openWidget(tile.ref))     // a tap on a widget
home.activate('main', 't2')                             // a tap on an icon: opens the application

home.on('commit', ({ doc }) => {                        // controlled: an asked change (move, add…)
  save(doc)
  home.setDoc(doc)
})
