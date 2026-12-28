declare const host: HTMLElement                 // the zones are drawn in it, each with `data-zone`
declare const palette: HTMLElement              // one `<button draggable="true" data-item="…">` per option
declare const layout: Layout                    // `right` accepts anything, `bottom` toggles only
import type { Layout } from 'gesture-os/layout'
// ---8<---
let dragged: string | null = null
const zones = () => Array.from(host.querySelectorAll<HTMLElement>('[data-zone]'))

palette.addEventListener('dragstart', (e) => {
  dragged = (e.target as HTMLElement).dataset.item!
  e.dataTransfer!.setData('text/plain', dragged)
  // Light up the zones that will take it.
  for (const el of zones()) el.toggleAttribute('data-allowed', layout.canPlace(dragged, el.dataset.zone!))
})
palette.addEventListener('dragend', () => zones().forEach((el) => el.removeAttribute('data-allowed')))

const zoneAt = (e: Event) => (e.target as Element).closest<HTMLElement>('[data-zone]')?.dataset.zone

host.addEventListener('dragover', (e) => {
  const zone = zoneAt(e)
  if (zone && dragged && layout.canPlace(dragged, zone)) e.preventDefault()      // the browser allows the drop
})
host.addEventListener('drop', (e) => {
  const zone = zoneAt(e)
  if (!zone || !dragged) return
  e.preventDefault()
  const end = layout.view().zones.find((z) => z.id === zone)!.entries.length
  if (layout.zoneOf(dragged)) layout.moveItem(dragged, zone, end)                 // it was in a zone already
  else layout.addItem(dragged, zone)
  zones().forEach((el) => el.removeAttribute('data-allowed'))
})
