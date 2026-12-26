declare const canvas: HTMLElement
declare const appFile: { bindings?: import('gesture-os').BindingsLayer }
declare const view: { zoom: number; grid: boolean; orbit(dx: number, dy: number): void; redraw(): void }
declare const history2: { undo(): void; redo(): void; push(entry: unknown): void }
declare function openMenu(at?: { x: number; y: number }): void
// ---8<---
import {
  createGestures, attach, createCommands, attachKeys, resolveBindings, checkBindings,
  type BindingsLayer, type CommandsSnapshot,
} from 'gesture-os'

const defaults: BindingsLayer = {
  menu: ['mouse:rightClick', 'touch:hold', 'key:Shift+F10'],
  orbit: ['mouse:drag', 'touch:drag'],
  undo: ['key:Mod+Z', 'touch2:tap'],
  redo: ['key:Mod+Shift+Z', 'touch3:tap'],
  zoom: [{ trigger: 'mouse:Alt+drag', map: 'y', gain: 3 }, { trigger: 'key:+', step: 0.25 }, { trigger: 'key:-', step: -0.25 }],
  grid: ['key:G'],
}
const read = <T>(key: string, fallback: T): T => {
  try { return JSON.parse(localStorage.getItem(key) ?? '') as T } catch { return fallback }
}
const user = read<BindingsLayer>('bindings', {})
for (const warning of checkBindings(user)) console.warn(warning)
const bindings = resolveBindings(defaults, appFile.bindings, user)

const gestures = createGestures()
attach(canvas, gestures)
const os = createCommands({ gestures, bindings: () => bindings })
const detachKeys = attachKeys(window, os)

os.command('menu', (e) => openMenu(e.at), { label: 'Open the menu' })
os.command('orbit', { move: (e) => view.orbit(e.gesture!.dx, e.gesture!.dy), start: () => true }, { label: 'Turn the view' })
os.command('undo', () => history2.undo(), { label: 'Undo' })
os.command('redo', () => history2.redo(), { label: 'Redo' })
os.value('zoom', {
  range: [0.5, 4], snap: [1], smooth: 80, label: 'Zoom',
  get: () => view.zoom,
  set: (v) => { view.zoom = v; view.redraw() },
  commit: (from, to) => history2.push({ zoom: [from, to] }),
})
os.toggle('grid', { label: 'Grid', get: () => view.grid, set: (v) => { view.grid = v; view.redraw() } })

// the settings come back at the next visit
os.restore(read<Partial<CommandsSnapshot>>('view', {}))
os.watch('*', () => localStorage.setItem('view', JSON.stringify(os.snapshot())))

// the page's own buttons: <button data-command="undo">
document.querySelectorAll<HTMLElement>('[data-command]').forEach((button) => {
  button.onclick = () => os.run(button.dataset.command!)
})

function destroy() {
  detachKeys()
  os.destroy()
  gestures.destroy()
}
