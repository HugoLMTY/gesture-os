import type { Hands } from 'gesture-os/hands'
declare const hands: Hands
declare function lightsOff(): void
declare function show(text: string): void
// ---8<---
hands.dominant = 'right'                             // 'auto' (default) | 'left' | 'right' | 'nearest'

hands.on('offhand:fist', () => { lightsOff(); return true })     // the other hand

const main = hands.pose('hand')                      // null when no hand holds the role
if (main) show(`${main.pose} (${Math.round(main.score * 100)} %) for ${Math.round(main.since)} ms`)
