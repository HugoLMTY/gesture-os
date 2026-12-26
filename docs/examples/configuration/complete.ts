declare const canvas: HTMLElement
declare const openSettings: (onChange: (next: Record<string, unknown>) => void) => void
// ---8<---
import app from 'virtual:gesture-os-config'
import { createGestures, attach, createCommands, resolveConfig, resolveBindings, checkConfig } from 'gesture-os'
import { createPanels, resolvePanelsConfig, checkPanelsConfig } from 'gesture-os/panels'

const defaults = { menu: ['mouse:rightClick', 'touch:hold'] }
let user: Record<string, unknown> = {}
try { user = JSON.parse(localStorage.getItem('settings') ?? '{}') } catch { /* a damaged preference */ }

// the plugin already prints the app file's warnings in the terminal; this is for the user's own
for (const warning of [...checkConfig(user), ...checkPanelsConfig(user)]) console.warn(warning)

let core = resolveConfig(app, user as object)
let panelsConfig = resolvePanelsConfig(app, user)
let bindings = resolveBindings(defaults, app.bindings, user.bindings as never)

const gestures = createGestures({ config: () => core.press })
attach(canvas, gestures)
const panels = createPanels({ config: () => panelsConfig, press: () => core.press })
const os = createCommands({ gestures, bindings: () => bindings })

openSettings((next) => {
  user = next
  localStorage.setItem('settings', JSON.stringify(user))
  core = resolveConfig(app, user as object)                  // read at the next use
  panelsConfig = resolvePanelsConfig(app, user)
  bindings = resolveBindings(defaults, app.bindings, user.bindings as never)
})
