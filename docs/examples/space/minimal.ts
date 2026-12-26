import type { Apps } from 'gesture-os/apps'
declare const apps: Apps
declare const host: HTMLElement
declare function save(page: SpacePage): void
// ---8<---
import { createSpace, createSpaceStage, type SpacePage } from 'gesture-os/space'

let page: SpacePage = {
  v: 1,
  elements: [
    { id: 'notes', kind: 'window', app: 'notes', width: 360, height: 480,
      at: { to: 'page', corner: 'top-left', x: 24, y: 24 } },
    { id: 'clock', kind: 'window', app: 'clock', width: 240, height: 240,
      at: { to: 'element', id: 'notes', side: 'right', align: 'start', gap: 16, offset: 0 } },   // attached to the other
  ],
}

const space = createSpace({ page, apps, profile: 'desktop' })
createSpaceStage(host, space)                           // one div per window, moved and resized with the pointer

space.on('commit', (e) => {                             // controlled, like the grid and the home
  page = e.page
  save(page)
  space.setPage(page)
})
