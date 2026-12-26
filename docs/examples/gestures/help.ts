import type { Gestures } from 'gesture-os'
declare const gestures: Gestures
declare const table: HTMLElement
// ---8<---
// only the handlers that have an `id`, sorted by type then priority
for (const { type, id, label } of gestures.describe()) {
  const row = table.appendChild(document.createElement('li'))
  row.textContent = `${type}: ${label ?? id}`
}
