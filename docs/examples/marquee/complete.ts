declare const board: HTMLElement                 // the items are its children, with data-id; CSS: touch-action: none
declare const app: import('gesture-os').DeepPartial<import('gesture-os').GestureOSConfig>   // gesture-os.config.json
declare function save(ids: string[]): void
declare function moveItem(item: HTMLElement, dx: number, dy: number, done: 'keep' | 'undo' | null): void
// ---8<---
// CSS:
// #board { user-select: none }  [data-selected] { outline: 2px solid #60a5fa }
// .marquee { position: fixed; pointer-events: none; border: 1px solid #60a5fa; background: rgb(96 165 250 / 12%) }
// .marquee[data-crossing='true'] { border-style: dashed }
import { attach, createGestures, marquee, marqueeTakes, resolveConfig, type GestureEvent } from 'gesture-os'

const config = resolveConfig(app)
const gestures = createGestures({ config: config.press })
const detach = attach(board, gestures)

let selected = new Set<string>()
const box = document.createElement('div')
box.className = 'marquee'
box.hidden = true
document.body.append(box)

const itemAt = (e: GestureEvent) => (e.target as Element | null)?.closest<HTMLElement>('[data-id]') ?? null
const items = () => Array.from(board.querySelectorAll<HTMLElement>('[data-id]'))
function show(ids: Set<string>) {
  for (const el of items()) el.toggleAttribute('data-selected', ids.has(el.dataset.id!))
}
function commit(ids: Set<string>) {
  selected = ids
  show(selected)
  save([...selected])
}

gestures.on('tap', (e) => {
  const id = itemAt(e)?.dataset.id
  const next = new Set(e.mods.ctrl || e.mods.meta ? selected : [])
  if (id && !next.delete(id)) next.add(id)
  commit(next)
  return true
}, { id: 'select.one', label: 'Select (Ctrl toggles)' })

function move(e: GestureEvent): boolean {
  if (e.phase === 'start') {
    const item = itemAt(e)
    if (!item) return false                       // empty space: the rectangle takes it
    e.data.item = item
  }
  moveItem(e.data.item as HTMLElement, e.dx, e.dy, e.phase === 'end' ? (e.cancelled ? 'undo' : 'keep') : null)
  return true
}

function rectangle(e: GestureEvent): boolean {
  if (e.phase === 'start') return true
  const m = marquee(e, config.marquee)
  const next = new Set(e.mods.ctrl || e.mods.meta ? selected : [])
  if (!m.empty) {
    for (const el of items()) if (marqueeTakes(m, el.getBoundingClientRect())) next.add(el.dataset.id!)
  }
  box.hidden = e.phase === 'end'
  box.dataset.crossing = String(m.crossing)
  Object.assign(box.style, { left: `${m.x}px`, top: `${m.y}px`, width: `${m.width}px`, height: `${m.height}px` })
  if (e.phase !== 'end') show(next)
  else if (e.cancelled) show(selected)            // Escape, lost focus, second finger
  else commit(next)
  return true
}

for (const type of ['drag', 'holdDrag'] as const) {
  gestures.on(type, move, { priority: 10, id: `${type}.move`, label: 'Move an item', when: { button: 'left' } })
  gestures.on(type, rectangle, { id: `${type}.select`, label: 'Select a rectangle', when: { button: 'left' } })
}

export function destroy(): void {
  gestures.cancel()
  detach()
  gestures.destroy()
  box.remove()
}
