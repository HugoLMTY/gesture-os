import { still } from '../stage/beats'

/** Scrolls to a block of the page and gives it the focus, so the keyboard carries on from there. */
export function go(id: string) {
  const target = document.getElementById(id)
  target?.scrollIntoView({ behavior: still.value ? 'instant' : 'smooth' })
  target?.focus({ preventScroll: true })
}
