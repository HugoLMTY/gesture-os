import type { Apps } from 'gesture-os/apps'
declare const apps: Apps
declare const rules: import('gesture-os/space').SpaceRules
// ---8<---
import { createSpace, sanitizeSpace } from 'gesture-os/space'

const stored = JSON.parse(localStorage.getItem('space') ?? 'null') as { page?: unknown; states?: Record<string, unknown> } | null

const space = createSpace({
  apps,
  rules,
  page: sanitizeSpace(stored?.page, rules),            // anything unreadable gives an empty page
  states: stored?.states,                              // ctx.state of each window when it mounts
})

const save = () => localStorage.setItem('space', JSON.stringify({ page: space.page, states: space.snapshot().states }))

space.on('commit', ({ page }) => {
  space.setPage(page)
  save()
})
addEventListener('pagehide', save)                     // what the applications hold now
