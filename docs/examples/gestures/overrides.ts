import type { Gestures } from 'gesture-os'
declare const gestures: Gestures
// ---8<---
gestures.on('press', (e) => {
  const el = e.target as Element
  // never a long press, and a slow release is still a tap: tap or drag
  if (el.closest('.slider')) return { holdMs: null, clickMs: 60_000 }
  if (el.closest('.danger')) return { holdMs: 1200 }      // a long press that takes longer
  return undefined                                        // the configured delays
})
