import type { Apps } from 'gesture-os/apps'
declare const apps: Apps
declare const rules: import('gesture-os/space').SpaceRules
declare const host: HTMLElement
declare const freeHost: HTMLElement
// ---8<---
import { createHome } from 'gesture-os/home'
import { connectSpace, createSpace, createSpaceStage, spaceKind } from 'gesture-os/space'

const home = createHome({
  apps,
  rules: {
    limits: { columns: 6, rows: 8 },
    kinds: { space: spaceKind({ rules, cell: { width: 160, height: 160 } }) },
  },
  doc: {
    v: 1,
    pages: [
      { id: 'grid', kind: 'grid', tiles: [] },
      { id: 'free', kind: 'space', tiles: [], data: { v: 1, elements: [] } },
    ],
  },
})

const space = createSpace({ rules, key: 'free' })
const off = connectSpace(space, home, 'free')          // the page's data, its proposals, whether it is shown, the registry
home.on('commit', ({ doc }) => home.setDoc(doc))       // one document to apply and save

createSpaceStage(freeHost, space)                      // freeHost: the element of the page `free` in your home
