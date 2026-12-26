declare const host: HTMLElement                             // position: relative, with a size
declare const toolbar: HTMLElement                          // inside the host, above the panels (z-index)
declare const mapId: string
declare const server: import('gesture-os/panels').PanelStore
// ---8<---
import { attachKeys, createCommands } from 'gesture-os'
import {
  createPanels, layeredStore, localStorageStore, markObstacle, markOpener, panelCommands,
  type PanelDef,
} from 'gesture-os/panels'

const WINDOWS: (PanelDef & { title: string })[] = [
  { id: 'layers', title: 'Layers', width: 220, arrangeOrder: 0 },
  { id: 'logs', title: 'Logs', width: 300, resize: 'xy', defaultPosition: { anchor: 'bottom-left', x: 8, y: 8 } },
]

const panels = createPanels({
  store: layeredStore(localStorageStore('app.panels.v1'), server),
  scope: `map:${mapId}`,
  autosave: false,
  escape: () => !document.querySelector('dialog[open]'),
})
panels.setHost(host)
const cleanup = [markObstacle(toolbar)]

const button = (parent: HTMLElement, text: string, onclick: () => void) => {
  const el = parent.appendChild(document.createElement('button'))
  Object.assign(el, { type: 'button', textContent: text, onclick })
  return el
}

for (const { title, ...def } of WINDOWS) {
  const root = host.appendChild(document.createElement('section'))
  root.className = 'panel'
  root.innerHTML = '<header class="bar"></header><div class="body">…</div><button type="button" class="grip" aria-label="Resize"></button>'
  const bar = root.querySelector<HTMLElement>('.bar')!
  bar.textContent = title
  const panel = panels.define(def)
  button(bar, '×', () => panel.hide())
  panel.mount({
    root,
    bar,
    content: root.querySelector<HTMLElement>('.body')!,
    resize: root.querySelector<HTMLElement>('.grip')!,
  })
  cleanup.push(markOpener(button(toolbar, title, () => panel.toggle()), def.id))
}

const save = button(toolbar, 'Save', async () => {
  if ((await panels.save()) === 'offline') save.textContent = 'Saved on this device only'
})
const revert = button(toolbar, 'Revert', () => panels.revert())
save.disabled = revert.disabled = true
panels.on('dirty', (dirty) => {
  save.disabled = revert.disabled = !dirty
  if (dirty) save.textContent = 'Save'
})

const os = createCommands({ bindings: { 'panel.collapse': ['key:Alt+C'], 'panel.close': ['key:Alt+W'] } })
cleanup.push(panelCommands(panels, os), attachKeys(window, os))

/** When the view that holds the panels goes away. */
export function stop() {
  for (const off of cleanup) off()
  panels.destroy()
}
