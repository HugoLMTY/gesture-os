import type { Apps } from 'gesture-os/apps'
import type { SpacePage } from 'gesture-os/space'
declare const apps: Apps
declare const host: HTMLElement
declare const startPage: SpacePage
// ---8<---
import { broadcastTransport, createHandoff, createHandoffSpatial } from 'gesture-os/handoff'
import { connectSpaceHandoff, createSpace, createSpaceStage, spaceWindowView } from 'gesture-os/space'

const space = createSpace({ apps, page: startPage })
space.on('commit', ({ page }) => space.setPage(page))
createSpaceStage(host, space)

const transport = broadcastTransport({ name: 'left' })
const handoff = createHandoff({ transport })
const spatial = createHandoffSpatial({
  handoff, transport, device: 'left',
  size: () => ({ width: host.clientWidth, height: host.clientHeight }),
})
spatial.place({ x: 0, y: 0, width: 320, height: 200 }, 'left')       // the plan: this screen
spatial.place({ x: 330, y: 0, width: 320, height: 200 }, 'right')    // and its neighbour

const windows = spaceWindowView(space, {
  accept: ({ app }) => apps.get(app) !== undefined,      // false: the sender keeps its window
})
handoff.register(windows, windows)                       // registered under itself, so a drag names the window
const off = connectSpaceHandoff(space, spatial, { view: windows })
