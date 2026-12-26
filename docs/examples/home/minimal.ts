import type { Apps } from 'gesture-os/apps'
declare const apps: Apps
declare const host: HTMLElement
declare function openWidget(ref: string): void
declare function save(doc: unknown): void
// ---8<---
import { createHome, createHomeStage } from 'gesture-os/home'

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

// one section per page, one element per tile, the applications of the app pages mounted in theirs
createHomeStage(host, home, { tile: (el, tile) => { el.textContent = tile.ref } })

home.on('tile', ({ tile }) => openWidget(tile.ref))     // a tap on a widget (an icon opens its application)
home.pages.go('play')                                   // change page

home.on('commit', ({ doc }) => {                        // controlled: an asked change (move, add…)
  save(doc)
  home.setDoc(doc)
})
