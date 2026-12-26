declare const gestures: import('gesture-os').Gestures
declare function preview(m: import('gesture-os').Marquee): void
declare const app: import('gesture-os').DeepPartial<import('gesture-os').GestureOSConfig>    // gesture-os.config.json
declare const prefs: typeof app                        // this user's own settings
// ---8<---
import { marquee, resolveConfig } from 'gesture-os'

// e.g. prefs = { marquee: { crossing: 'leftward', minPx: 4 } }
const settings = resolveConfig(app, prefs).marquee

gestures.on('drag', (e) => {
  if (e.phase === 'start') return true
  preview(marquee(e, settings))
  return true
})
