declare const ring: HTMLElement                  // position: fixed, pointer-events: none
declare const x: number, y: number               // client px, from your tracker
// ---8<---
import { createAirPointer, airLabel } from 'gesture-os'

const air = createAirPointer({ slop: 8 })        // a hand trembles: a still press stays a click

air.on('over', ({ control }) => {                // what can be pressed under the cursor
  ring.classList.toggle('ready', control !== null)
  ring.textContent = airLabel(control)
})

air.move(x, y)    // every frame
air.down()        // pinch
air.up()          // release: pointerup, then click, sent to the page
air.leave()       // the hand is gone: a press is cancelled, nothing stays hovered
