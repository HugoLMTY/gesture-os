import type { Hands, HandSource } from 'gesture-os/hands'
declare const hands: Hands
declare const camera: HandSource
declare function lightsOff(): void
declare function show(text: string): void
// ---8<---
hands.dominant = 'right'                             // 'auto' (default) | 'left' | 'right' | 'nearest'

hands.on('offhand:fist', () => { lightsOff(); return true })     // the other hand

hands.attach(camera)
camera.onFrame(() => {                               // after `attach`, so the poses are up to date
  const main = hands.pose('hand')                    // null when no hand holds the role
  show(main ? `${main.pose} (${Math.round(main.score * 100)} %) for ${Math.round(main.since)} ms` : 'no hand')
})
