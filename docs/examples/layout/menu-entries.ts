declare const host: HTMLElement
declare const app: { material: string; tint: string; recent: { id: string; label: string }[] }
// ---8<---
import { createLayout } from 'gesture-os/layout'

const spec = {
  version: 1,
  zones: {},
  items: {
    title: { type: 'header', label: 'Paint' },
    info: { type: 'note', icon: 'info', label: { count: 'n', one: '1 piece selected', other: '{n} pieces selected' } },
    wood: { type: 'toggle', choice: 'material', option: 'wood', label: 'Wood' },
    steel: { type: 'toggle', choice: 'material', option: 'steel', label: 'Steel' },
    tint: {
      type: 'action', label: 'Tint', input: 'swatches', swatches: ['#e5484d', '#3d6be5'],
      swatch: 'tint', command: 'paint', keepOpen: true,
    },
    custom: { type: 'action', icon: 'pipette', label: 'Custom colour', input: 'color', command: 'paint' },
    finish: { type: 'menu', icon: 'sparkles', label: 'Finish', open: 'inline', items: ['wood', 'steel'] },
    recent: { type: 'menu', icon: 'clock', label: 'Recent', provider: 'recent' },
  },
  menus: { piece: ['title', 'info', 'finish', 'tint', 'custom', '|', 'recent'] },
}

const layout = createLayout(host, spec, {
  state: () => ({ n: 2, tint: app.tint }),
  providers: { recent: () => app.recent },
  actions: { paint: (e) => { app.tint = String(e.args.value); return true } },
})
layout.commands.choice('material', {
  options: ['wood', 'steel'],
  get: () => app.material,
  set: (v) => { app.material = v },
})

layout.menu.open({ at: { x: 120, y: 80 }, target: { type: 'piece' } })
layout.menu.activate('finish')                        // unfolds the accordion
layout.menu.activate('tint', { value: '#3d6be5' })    // runs `paint`, the menu stays
