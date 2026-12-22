import { attach, createGestures } from 'gesture-os'
import './style.css'

const $ = <T extends Element>(selector: string) => document.querySelector(selector) as T
const stage = $<HTMLElement>('#stage')
const ring = $<HTMLElement>('#ring')
const menu = $<HTMLElement>('#menu')
const log = $<HTMLElement>('#log')

// The core is a state machine with no DOM; `attach` feeds it the element's pointer events.
// It also turns Escape into a cancelled end (see `holdDrag` below).
const gestures = createGestures()
attach(stage, gestures)

// Every handler gets the DOM target of the pointer-down, so hit testing is one `closest`.
const boxOf = (target: unknown) => (target as Element | null)?.closest<HTMLElement>('.box') ?? null
const nameOf = (box: HTMLElement) => box.textContent ?? ''
const moveTo = (box: HTMLElement, x: number, y: number) => {
  box.style.left = `${x}px`
  box.style.top = `${y}px`
}
const select = (box: HTMLElement | null) => {
  stage.querySelectorAll('.box').forEach((b) => b.classList.toggle('selected', b === box))
}
const home = new Map<HTMLElement, [number, number]>()
stage.querySelectorAll<HTMLElement>('.box').forEach((b) => home.set(b, [b.offsetLeft, b.offsetTop]))

// Handlers are asked by priority, highest first. The first one that returns `true` takes the
// gesture; returning nothing passes it on to the next.
gestures.on('tap', (e) => {
  menu.hidden = true
  const box = boxOf(e.target)
  if (!box) return
  select(box)
  log.textContent = `Selected ${nameOf(box)}.`
  return true
}, { id: 'box.select', label: 'Tap a box: select it', priority: 10 })

gestures.on('tap', () => {
  select(null)
  log.textContent = 'Selection cleared.'
  return true
}, { id: 'stage.clear', label: 'Tap the background: clear the selection' })

// `hold` is a long press released without moving.
let menuBox: HTMLElement | null = null
gestures.on('hold', (e) => {
  const box = boxOf(e.target)
  if (!box) return
  menuBox = box
  select(box)
  const area = stage.getBoundingClientRect()
  menu.style.left = `${e.x - area.left}px`
  menu.style.top = `${e.y - area.top}px`
  menu.hidden = false
  log.textContent = `Menu of ${nameOf(box)}.`
  return true
}, { id: 'box.menu', label: 'Long press a box: open its menu' })

// Emitted every frame while a press waits for its hold, then once with phase 'end'.
gestures.on('holdProgress', (e) => {
  // The first 120 ms stay blank, so a quick tap does not flash a ring.
  ring.hidden = e.phase === 'end' || !boxOf(e.target) || (e.elapsed ?? 0) < 120
  ring.style.left = `${e.x0}px`
  ring.style.top = `${e.y0}px`
  ring.style.setProperty('--p', String(e.progress ?? 0))
})

// `holdDrag` is a long press that then moves. A drag is claimed at phase 'start': the handler that
// returns `true` there receives every move and the end. `e.data` lives as long as the press.
gestures.on('holdDrag', (e) => {
  if (e.phase === 'start') {
    const box = boxOf(e.target)
    if (!box) return
    menu.hidden = true
    select(box)
    box.classList.add('dragging')
    e.data.box = box
    e.data.from = [box.offsetLeft, box.offsetTop]
  }
  const box = e.data.box as HTMLElement
  const [x, y] = e.data.from as [number, number]
  moveTo(box, x + e.dx, y + e.dy) // dx, dy: distance from the pointer-down
  if (e.phase === 'end') {
    box.classList.remove('dragging')
    if (e.cancelled) moveTo(box, x, y) // Escape, blur or the browser taking the pointer
    log.textContent = e.cancelled ? `${nameOf(box)} put back.` : `${nameOf(box)} moved.`
  }
  return true
}, { id: 'box.move', label: 'Long press a box, then drag: move it (Escape cancels)' })

menu.addEventListener('click', (event) => {
  const action = (event.target as HTMLElement).dataset.do
  if (!menuBox || !action) return
  if (action === 'rename') menuBox.textContent = prompt('New name', nameOf(menuBox)) || nameOf(menuBox)
  else moveTo(menuBox, ...home.get(menuBox)!)
  menu.hidden = true
})

// The bindings are data: this list cannot drift from what the app really does.
$('#help').replaceChildren(
  ...gestures.describe().flatMap(({ type, label }) => {
    if (!label) return []
    const item = document.createElement('li')
    item.textContent = `${type}: ${label}`
    return [item]
  }),
)
