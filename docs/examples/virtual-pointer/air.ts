declare const ring: HTMLElement
declare const x: number, y: number
// ---8<---
import { createAirPointer, airLabel } from 'gesture-os'

const air = createAirPointer({ slop: 8 })         // a hand trembles: a press held still stays a click

air.on('over', ({ control }) => {                 // what can be pressed under the cursor
  ring.classList.toggle('ready', control !== null)
  ring.textContent = airLabel(control)
})

air.move(x, y)    // every frame, in client px
air.down()        // pinch
air.up()          // released: pointerup then click, sent to the page
air.leave()       // the hand is gone
