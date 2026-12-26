import type { Hands } from 'gesture-os/hands'
declare const hands: Hands
declare const dialog: { open: boolean; press(x: number, y: number): void }
declare function pressPage(x: number, y: number): void
declare function lock(): void
// ---8<---
import type { HandEventHandler } from 'gesture-os/hands'

// a handler written apart: `e.x`, `e.y` and `e.detail` are typed from the trigger
const press: HandEventHandler<'hand:pinch'> = (e) => { pressPage(e.x, e.y); return true }
hands.on('hand:pinch', press, { id: 'press', label: 'Press' })     // `id` / `label`: listed by describe()

// asked first; `false` passes the pinch on to `press`
hands.on('hand:pinch', (e) => {
  if (!dialog.open) return false
  dialog.press(e.x, e.y)
  return true
}, { priority: 10 })

hands.on('hand:fist', () => { lock(); return true }, { when: { hand: 'left' } })   // the user's left hand only

// every trigger, asked before the others; it returns nothing, so it takes none
hands.on('*', (e) => { console.info(e.trigger, e.hand, e.detail) }, { priority: 100 })
