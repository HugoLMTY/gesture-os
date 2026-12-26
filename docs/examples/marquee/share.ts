declare const gestures: import('gesture-os').Gestures
declare function partAt(x: number, y: number): string | null
declare function movePart(id: string, e: import('gesture-os').GestureEvent): void
declare function pan(e: import('gesture-os').GestureEvent): void
declare function selectRect(e: import('gesture-os').GestureEvent): void     // the handler of the steps above
// ---8<---
// 1. hold a part, then move it: a quick drag never moves one by accident
gestures.on('holdDrag', (e) => {
  if (e.phase === 'start') {
    const part = partAt(e.x0, e.y0)
    if (!part) return false                               // empty space: not mine
    e.data.part = part
  }
  movePart(e.data.part as string, e)
  return true
}, { priority: 10, id: 'part.move', label: 'Long press and drag a part' })

// 2. a left drag from empty space draws the rectangle, whether the person waited first or not
for (const type of ['drag', 'holdDrag'] as const) {
  gestures.on(type, (e) => {
    if (e.phase === 'start' && partAt(e.x0, e.y0)) return false
    selectRect(e)
    return true
  }, { priority: 5, id: `${type}.select`, label: 'Drag to select', when: { button: 'left' } })
}

// 3. anything else pans
gestures.on('drag', (e) => { pan(e); return true }, { id: 'view.pan', label: 'Drag to pan' })
