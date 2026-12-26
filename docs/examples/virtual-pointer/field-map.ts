declare const WIDTH: number, HEIGHT: number
declare function project(x: number, y: number): { x: number; y: number }   // your homography
declare function objectAt(x: number, y: number): string | null
// ---8<---
import { createPointerField } from 'gesture-os'

export const wall = createPointerField<string>({
  map: (x, y) => {                                   // camera coordinates -> the wall's
    const p = project(x, y)
    return p.x >= 0 && p.y >= 0 && p.x <= WIDTH && p.y <= HEIGHT ? p : null   // null: off the wall
  },
  targetAt: objectAt,                                // gets mapped coordinates
  kind: 'touch',                                     // larger tolerances for a shaky cursor
})
