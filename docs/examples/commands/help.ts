import type { Commands } from 'gesture-os'
declare const os: Commands
declare const table: HTMLTableElement
// ---8<---
for (const c of os.describe()) {
  // { name: 'menu', kind: 'command', label: 'Open the menu', triggers: ['mouse:rightClick', 'key:Shift+F10'] }
  const row = table.insertRow()
  row.insertCell().textContent = c.label ?? c.name
  row.insertCell().textContent = c.triggers.join(' · ')
}
