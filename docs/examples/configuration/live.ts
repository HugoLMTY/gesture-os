declare const app: Record<string, unknown>
declare const settings: { on(event: 'change', fn: (next: Record<string, unknown>) => void): void }
// ---8<---
import { createGestures, resolveConfig } from 'gesture-os'
import { createPanels, resolvePanelsConfig } from 'gesture-os/panels'
import { createPages, resolvePagesConfig } from 'gesture-os/pages'

let user: Record<string, unknown> = {}

// a function is read at each use: nothing is created again
const gestures = createGestures({ config: () => resolveConfig(app, user).press })
const panels = createPanels({ config: () => resolvePanelsConfig(app, user) })
const pages = createPages({ config: resolvePagesConfig(app, user) })   // pages takes a value

settings.on('change', (next) => {
  user = next                                    // the next press and the next drag read it
  pages.configure(resolvePagesConfig(app, user))
})

panels.config.snapPx                             // what is in use now
pages.config.idleMs
