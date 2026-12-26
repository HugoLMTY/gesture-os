declare const canvas: HTMLElement
declare function openMenu(at: { x: number; y: number }): void
declare const history2: { undo(): void; push(e: unknown): void }
declare const view: { explode: number; grid: boolean }
declare const slider: HTMLInputElement
// ---8<---
import { createGestures, attach, createCommands, attachKeys } from 'gesture-os'

const gestures = createGestures()
attach(canvas, gestures)

const os = createCommands({
  gestures,                                       // mouse and touch gestures become triggers
  bindings: {                                     // as written in a settings file
    menu: ['mouse:rightClick', 'touch:hold', 'key:Shift+F10'],
    undo: ['key:Mod+Z', 'touch3:tap'],
    explode: [{ trigger: 'mouse:Alt+drag', map: 'y' }, { trigger: 'key:E', step: 0.25 }],
    grid: ['key:G'],
  },
})
attachKeys(window, os)                            // the keyboard

os.command('menu', (e) => { openMenu(e.at!); return true }, { label: 'Open the menu' })
os.command('undo', () => { history2.undo(); return true })

// a continuous setting: gestures, keys, a slider and an agent write it the same way
os.value('explode', { range: [0, 1], get: () => view.explode, set: (v) => { view.explode = v } })
os.watch('explode', (v) => { slider.value = String(v) })

// a toggle
os.toggle('grid', { get: () => view.grid, set: (v) => { view.grid = v } })

os.run('explode', { to: 0.5 })                    // from code, a menu, a test, an MCP tool
