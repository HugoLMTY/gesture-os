// ---8<---
import { marquee, marqueeTakes, rectContains, rectIntersects } from 'gesture-os'

const card = { x: 40, y: 40, width: 100, height: 60 }

const right = marquee({ x0: 0, y0: 0, x: 80, y: 80 })        // drawn to the right: a window
marqueeTakes(right, card)                                    // false: the card sticks out

const left = marquee({ x0: 80, y0: 80, x: 0, y: 0 })         // drawn to the left: crossing
marqueeTakes(left, card)                                     // true: it touches the card

rectIntersects(right, card)                                  // true
rectContains(right, card)                                    // false
