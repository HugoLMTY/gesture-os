import type { Panels } from 'gesture-os/panels'
declare const panels: Panels
declare const keepButton: HTMLButtonElement
declare const applyButton: HTMLButtonElement
// ---8<---
keepButton.onclick = () => {
  localStorage.setItem('view.review', JSON.stringify(panels.snapshot()))
}
applyButton.onclick = () => {
  const saved = localStorage.getItem('view.review')
  if (saved) panels.restore(JSON.parse(saved))              // anything that is not a snapshot is ignored
}
