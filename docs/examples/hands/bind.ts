import type { Hands } from 'gesture-os/hands'
declare const hands: Hands
// ---8<---
import { createCommands } from 'gesture-os'
import { bindHands } from 'gesture-os/hands'

const os = createCommands({
  bindings: {
    menu: ['mouse:rightClick', 'touch:hold', 'hand:fist'],
    explode: ['key:E', { trigger: 'hands:spread', map: 'distance' }],
    'panel.opacity': [{ trigger: 'hand:pinchDrag', map: 'x', gain: 2 }],
  },
})
let opacity = 1
os.command('menu', () => { console.info('menu'); return true })
os.value('panel.opacity', { range: [0.2, 1], get: () => opacity, set: (v) => { opacity = v } })

bindHands(hands, os)                                  // { priority?, screen?, toScreen?, actor? }
