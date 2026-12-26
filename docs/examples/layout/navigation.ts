declare const host: HTMLElement
declare const spec: unknown
declare const app: { canUndo: boolean }
declare const userBindings: Record<string, string[]>
// ---8<---
import { createLayout, layoutCommands, LAYOUT_BINDINGS, type Layout } from 'gesture-os/layout'
import { attachKeys, createCommands, resolveBindings } from 'gesture-os'

let layout: Layout | undefined
const os = createCommands({
  state: () => ({ ...app, ...layout?.layoutState() }),       // `layout.navigating`, `.mode`, `.narrow`
  // item keys are read at each dispatch: only the items shown and enabled now have one
  bindings: () => resolveBindings(layout?.bindings(), LAYOUT_BINDINGS, { 'layout:focus': ['key:F6'] }, userBindings),
})

layout = createLayout(host, spec, { commands: os, state: () => app })
const unregister = layoutCommands(layout, os)                // layout:focus, next, prev, zone, activate, exit
const detach = attachKeys(window, os)

os.trigger('hand:moveRight')                                 // what a hand or a remote would send
