import type { Gestures } from 'gesture-os'
declare const gestures: Gestures
declare function fire(button: Element): void
// ---8<---
import { insideOf } from 'gesture-os'

// a press that wanders 4 px out of its button is cancelled (reason 'leave')
gestures.on('press', (e) => {
  const button = (e.target as Element).closest('button')
  return button ? { inside: insideOf(button, 4) } : undefined
})
gestures.on('tap', (e) => {
  const button = (e.target as Element).closest('button')
  if (button) fire(button)
  return button !== null
})
