import type { Commands } from 'gesture-os'
import type { Hands } from 'gesture-os/hands'
declare const os: Commands
declare const hands: Hands
// ---8<---
import { bindHands } from 'gesture-os/hands'

// hands: every hand event is offered as a trigger, such as "hand:thumbupHold"
bindHands(hands, os)

// anything else: name the trigger yourself
os.trigger('pad:A', { source: 'gamepad' })
os.trigger('hand:fist', { at: { x: 200, y: 100 } })
