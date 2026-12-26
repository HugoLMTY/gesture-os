import type { Commands } from 'gesture-os'
declare const os: Commands
declare const button: HTMLButtonElement
// ---8<---
button.onclick = () => os.run('undo')

os.run('menu', { at: { x: 10, y: 20 }, source: 'mcp' })   // true when a command took it
os.run('explode', { to: 0.5 })                            // or { by: 0.1 }, or neither to toggle
os.get('explode')                                         // 0.5

const saved = os.snapshot()                               // { values, toggles, choices }, plain JSON
os.restore(saved)                                         // watchers told, no commit
os.notify('explode')                                      // after a change the app made itself
