declare const host: HTMLElement
declare const addSeparator: HTMLButtonElement
declare const addSpacer: HTMLButtonElement
// ---8<---
import { createLayout, type LayoutMark, type LayoutView } from 'gesture-os/layout'

const spec = {
  version: 1,
  zones: { bottom: { kind: 'dock', items: ['pen', 'rubber', 'undo'], accepts: true } },
  items: {
    pen: { type: 'tool', icon: 'pen', label: 'Pen' },
    rubber: { type: 'tool', icon: 'eraser', label: 'Rubber' },
    undo: { type: 'action', icon: 'undo', label: 'Undo' },
  },
}

const layout = createLayout(host, spec, { actions: { undo: () => true } })
let dragged = false                                  // the last press moved: its click does not count

// The index of the dock's list under the pointer, or null away from the dock. It sets `data-drop` to show the place.
function landing(x: number, y: number, moving: HTMLElement, separator: boolean): number | null {
  host.querySelector('[data-drop]')?.removeAttribute('data-drop')
  const bar = host.querySelector('nav')!
  const box = bar.getBoundingClientRect()
  if (x < box.left || x > box.right || y < box.top - 16 || y > box.bottom + 16) return null
  const others = (Array.from(bar.children) as HTMLElement[]).filter((el) => el !== moving)
  let i = others.findIndex((el) => x < el.getBoundingClientRect().left + el.offsetWidth / 2)
  if (i < 0) i = others.length
  if (separator) i = Math.min(Math.max(i, 1), others.length - 1)   // a separator at either end is not shown
  others[Math.min(i, others.length - 1)].dataset.drop = i < others.length ? 'before' : 'after'
  return i < others.length ? Number(others[i].dataset.at) : 99     // past the end: the library clamps
}

// Pointer events, for a mouse and a finger alike (the CSS needs `touch-action: none` on what is dragged).
function draggable(el: HTMLElement, separator: boolean, drop: (index: number | null) => void) {
  el.onpointerdown = (down) => {
    if (down.button !== 0) return
    el.setPointerCapture(down.pointerId)             // the moves keep coming to `el`, wherever the pointer goes
    dragged = false
    let index: number | null = null
    el.onpointermove = (e) => {
      const x = e.clientX - down.clientX, y = e.clientY - down.clientY
      if (!(dragged ||= Math.hypot(x, y) > 6)) return
      el.dataset.dragged = ''
      el.style.translate = `${x}px ${y}px`
      index = landing(e.clientX, e.clientY, el, separator)
    }
    el.onpointerup = el.onpointercancel = (e) => {
      el.onpointermove = el.onpointerup = el.onpointercancel = null
      host.querySelector('[data-drop]')?.removeAttribute('data-drop')
      el.removeAttribute('data-dragged')
      el.style.translate = ''
      if (dragged && e.type === 'pointerup') drop(index)     // a method that answers false changes nothing
    }
  }
}

// `moveItem` and `moveMark` count the index without the thing that moves.
const without = (index: number, from: number) => (from < index ? index - 1 : index)

function render(view: LayoutView) {
  host.querySelectorAll('[data-zone]').forEach((el) => el.remove())
  for (const zone of view.zones) {
    const bar = host.appendChild(document.createElement('nav'))
    bar.dataset.zone = zone.id
    for (const entry of zone.entries) {
      if (entry.type !== 'item' && entry.type !== 'separator' && entry.type !== 'spacer') continue
      const el = bar.appendChild(document.createElement('button'))
      const at = entry.at!                           // a zone's entry always has its `at`
      el.dataset.at = String(at)
      if (entry.type === 'item') {
        el.textContent = entry.item.label
        layout.item(el, entry.item.id, zone.id)      // a tap still runs the item
        draggable(el, false, (to) => to !== null && layout.moveItem(entry.item.id, zone.id, without(to, at)))
      } else {
        el.dataset.mark = entry.type                 // style a line, or a gap
        el.setAttribute('aria-label', `Remove the ${entry.type}`)
        el.onclick = (e) => (e.detail === 0 || !dragged) && layout.removeMark(zone.id, at)
        draggable(el, entry.type === 'separator', (to) =>    // dragged out of the dock: removed
          to === null ? layout.removeMark(zone.id, at) : layout.moveMark(zone.id, at, zone.id, without(to, at)))
      }
    }
  }
  addSeparator.disabled = !layout.canPlaceMark('separator', 'bottom')
  addSpacer.disabled = !layout.canPlaceMark('spacer', 'bottom')
}
layout.subscribe(render)
render(layout.view())

// Drag a new mark to its place, or click: it goes between the last two items that have room for it.
for (const [control, mark] of [[addSeparator, 'separator'], [addSpacer, 'spacer']] as [HTMLButtonElement, LayoutMark][]) {
  draggable(control, mark === 'separator', (to) => to !== null && layout.addMark(mark, 'bottom', to))
  control.onclick = (e) => {
    if (e.detail !== 0 && dragged) return
    const entries = layout.view().zones[0].entries
    for (let i = entries.length - 1; i > 0; i--) {
      if (entries[i].type === 'item' && entries[i - 1].type === 'item' && layout.addMark(mark, 'bottom', entries[i].at)) break
    }
  }
}
