declare const appFile: { bindings?: import('gesture-os').BindingsLayer }
// ---8<---
import { createCommands, resolveBindings, checkBindings, type BindingsLayer } from 'gesture-os'

const defaults: BindingsLayer = {
  menu: ['mouse:rightClick', 'touch:hold'],
  undo: ['key:Mod+Z', 'touch3:tap'],
}
const saved = localStorage.getItem('bindings')
let user: BindingsLayer = saved ? JSON.parse(saved) : {}      // { "undo": null } unbinds undo

for (const warning of checkBindings(user)) console.warn(warning)

// a function: read at each dispatch, so a new `user` applies at once
let merged = resolveBindings(defaults, appFile.bindings, user)
const os = createCommands({ bindings: () => merged })

function saveBindings(next: BindingsLayer) {
  user = next
  merged = resolveBindings(defaults, appFile.bindings, user)
  localStorage.setItem('bindings', JSON.stringify(user))
}
