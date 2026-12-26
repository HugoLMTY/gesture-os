import type { SpacePage } from 'gesture-os/space'
declare const stored: unknown
// ---8<---
import {
  SPACE_PROFILES, movedElement, newWindow, raised, resolve, sameSpace, sanitizeSpace, spaceBudget, withElement,
} from 'gesture-os/space'

const page: SpacePage = sanitizeSpace(stored)

const window = newWindow(page, 'notes')                // null: invalid application or full page
let next = window ? withElement(page, window) : page
next = movedElement(next, 'notes', { to: 'page', corner: 'top-left', x: 40, y: 40 })
next = raised(next, 'notes')                           // same reference when nothing changes
if (!sameSpace(page, next)) console.log('changed')

const resolved = resolve(next, { width: 1280, height: 800 }, SPACE_PROFILES.desktop)
for (const e of resolved.elements) console.log(e.id, e.rect, e.shown ? '' : e.hidden)
console.log(spaceBudget(resolved, SPACE_PROFILES.desktop))
