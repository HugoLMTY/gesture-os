// A long press on an empty spot of a page. A finger that scrolls cancels it: the browser sends `pointercancel`.
const HOLD_MS = 500
const SLOP = 8
/** What is not "empty": tiles, notes, an application, buttons. */
const TAKEN = 'button, textarea, .mhm-grid__tile, .mhm__edit, .ma-app, .mn-note'

export function longPress(run: () => void) {
  let cancel = () => {}
  return {
    down(e: PointerEvent) {
      cancel()
      if (e.button !== 0 || !e.isPrimary || (e.target as Element).closest(TAKEN)) return
      const move = (m: PointerEvent) => Math.hypot(m.clientX - e.clientX, m.clientY - e.clientY) > SLOP && cancel()
      const timer = setTimeout(() => {
        cancel()
        run()
      }, HOLD_MS)
      cancel = () => {
        clearTimeout(timer)
        removeEventListener('pointermove', move)
        removeEventListener('pointerup', cancel)
        removeEventListener('pointercancel', cancel)
      }
      addEventListener('pointermove', move)
      addEventListener('pointerup', cancel)
      addEventListener('pointercancel', cancel)
    },
    cancel: () => cancel(),
  }
}
