// ---8<---
import { createHands } from 'gesture-os/hands'
import { frameOf } from '../testing/drawn-hand.ts'        // see Testing

const hands = createHands()
hands.use('wall')
const seen: string[] = []
hands.on('*', (e) => { seen.push(e.trigger) })

// one frame every 67 ms: the frames' own `t` is the only clock
for (let t = 0; t <= 1200; t += 67) {
  const x = t < 500 ? 0.5 : 0.5 - (t - 500) / 2000        // held still, then moved to the left
  hands.push(frameOf(t, x, 0.6, 'fist'))
}
console.log(seen)                                        // 'hand:fist', then 'hand:fistDrag' and 'hand:flick'
