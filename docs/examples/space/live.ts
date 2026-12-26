import type { Apps } from 'gesture-os/apps'
import type { Transport } from 'gesture-os/transport'
import type { SpacePage } from 'gesture-os/space'
declare const apps: Apps
declare const transport: Transport
declare const startPage: SpacePage
// ---8<---
import { createPlaces, createPresence, createShared } from 'gesture-os/presence'
import { connectSpaceLive, createSpace } from 'gesture-os/space'

const presence = createPresence({ transport, session: 'board' })
const canvas = createPlaces({ presence }).canvas('page', { shown: true })
const shared = createShared({ presence, name: 'board:page' })
const space = createSpace({ apps, page: startPage })

// The page: written to the shared document, applied by every screen (this one too)
space.on('commit', ({ page }) => { if (!shared.set('page', page)) space.setPage(space.page) })
shared.on('change', ({ changes }) => {
  for (const c of changes) if (c.key === 'page' && c.value !== undefined) space.setPage(c.value as SpacePage)
})

// The gesture: my grabs go out, the others' are shown here with space.hold()
const off = connectSpaceLive(space, canvas, { me: presence.self.id })
space.on('hold', ({ holds }) => console.log(holds.map((h) => `${h.id} held by ${h.by}`)))
