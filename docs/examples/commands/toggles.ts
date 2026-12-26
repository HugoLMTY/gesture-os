import type { Commands } from 'gesture-os'
declare const os: Commands
declare const view: { grid: boolean; units: string }
declare const gridButton: HTMLButtonElement
// ---8<---
// bindings: { "grid": ["key:G"], "units": [{ "trigger": "key:U", "step": 1 }] }

os.toggle('grid', { get: () => view.grid, set: (v) => { view.grid = v } })
os.choice('units', {
  options: ['mm', 'cm', 'in'],                // or a function, for a list that changes
  get: () => view.units,
  set: (v) => { view.units = v },
})

os.watch<boolean>('grid', (on) => gridButton.setAttribute('aria-pressed', String(on)))
gridButton.onclick = () => os.run('grid')     // flips
os.run('units', { to: 'cm' })                 // false when "cm" is not an option
os.run('units', { by: -1 })                   // one step back, wrapping
