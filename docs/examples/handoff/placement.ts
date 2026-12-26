import type { HandoffSpatial, ScreenInfo } from 'gesture-os/handoff'
declare const spatial: HandoffSpatial
declare function draw(screens: ScreenInfo[]): void
// ---8<---
import { snap } from 'gesture-os/handoff'

// Your placing UI: every known screen, placed or not
spatial.on('screens', draw)
spatial.on('arrangement', () => draw(spatial.screens()))
draw(spatial.screens())

// A screen was dragged to (x, y), in mm
export function moved(screen: ScreenInfo, x: number, y: number) {
  const size = screen.placed ?? { width: 300, height: 190 }
  const rect = snap(spatial.arrangement(), screen.device, { ...size, x, y })
  spatial.place(rect, screen.device)                           // saved, and sent to your other screens
}
export const forget = (screen: ScreenInfo) => spatial.unplace(screen.device)
