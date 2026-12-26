import type { Commands } from 'gesture-os'
import type { Hands } from 'gesture-os/hands'
declare const hands: Hands
declare const os: Commands
// ---8<---
import { bindHands } from 'gesture-os/hands'

bindHands(hands, os)        // hand gestures become triggers: "undo": ["hand:thumbupHold"]
