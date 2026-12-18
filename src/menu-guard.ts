// Native context menu guard, shared by `attach` and the view controllers. No DOM global is read at import time.

const NOT_TEXT = new Set(['button', 'checkbox', 'radio', 'range', 'color', 'file', 'submit', 'reset', 'image'])

type Elish = { tagName?: string; type?: string; isContentEditable?: boolean; closest?: (s: string) => Elish | null; getAttribute?: (n: string) => string | null }

const editableOf = (el: Elish): boolean => {
  const tag = (el.tagName ?? '').toLowerCase()
  if (tag === 'textarea' || tag === 'select') return true
  if (tag === 'input') return !NOT_TEXT.has((el.type ?? 'text').toLowerCase())
  const ce = el.getAttribute?.('contenteditable')
  return ce !== null && ce !== undefined && ce.toLowerCase() !== 'false'
}

/** True when the event target (or an ancestor) is an editable field (text-like input, textarea, select, contenteditable)
 *  or carries `data-gos-native-menu`: the native menu is wanted there. */
export function isNativeMenuTarget(target: unknown): boolean {
  const t = target as Elish | null | undefined
  if (!t || typeof t !== 'object') return false
  if (typeof t.closest !== 'function') return editableOf(t)
  if (t.closest('[data-gos-native-menu]')) return true
  const f = t.closest('input,textarea,select,[contenteditable]')
  return (!!f && editableOf(f)) || t.isContentEditable === true
}

/** True when the native context menu should be left alone for this event: Shift is held (unless `shift` is false), or the
 *  target is an editable field or marked `data-gos-native-menu`. */
export function nativeMenuAllowed(ev: MouseEvent, shift = true): boolean {
  return (shift && !!ev.shiftKey) || isNativeMenuTarget(ev.target)
}

/** Milliseconds a view controller keeps blocking `contextmenu` on the window after a pointer is released. */
export const MENU_GUARD_MS = 400

type Binding = [EventTarget, string, (ev: never) => void, AddEventListenerOptions]

/** The `contextmenu` listeners of a view controller: on `el` (Shift and editable fields pass) and, while a pointer is held
 *  or for `ms` after `release()`, on the window in the capture phase (the release may happen outside the element). */
export function menuGuard(el: EventTarget, win: EventTarget | undefined, o: { prevent: boolean; ms: number; now: () => number; held: () => boolean }): { bindings: Binding[]; release(): void } {
  let until = -Infinity
  const onEl = (ev: MouseEvent) => { if (o.prevent && !nativeMenuAllowed(ev)) ev.preventDefault() }
  const onWin = (ev: MouseEvent) => {
    if (!o.prevent || ev.cancelable === false || ev.shiftKey) return
    if ((o.held() || o.now() < until) && !isNativeMenuTarget(ev.target)) ev.preventDefault()
  }
  const bindings: Binding[] = [[el, 'contextmenu', onEl, {}]]
  if (win) bindings.push([win, 'contextmenu', onWin, { capture: true }])
  return { bindings, release() { until = o.now() + o.ms } }
}
