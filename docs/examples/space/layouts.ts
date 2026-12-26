import type { Space } from 'gesture-os/space'
declare const space: Space
declare const host: HTMLElement
declare const tabIsShown: boolean
// ---8<---
import { spaceProfileFor, resolveSpaceProfile } from 'gesture-os/space'

const small = host.clientWidth < 600
space.setProfile(small ? 'phone' : 'desktop')          // phone: one window at a time, the others stacked

const form = spaceProfileFor('tablet')                 // by name; null for 'kiosk' or an unknown name
if (form) space.setProfile(resolveSpaceProfile(form, { columns: 3 }))

space.setInsets({ bottom: 72 })                        // your toolbar: tiled, stacked and maximised windows stay above it
space.setActive(tabIsShown)                            // hidden: no window is animated

// Arranged by hand for this screen only, then back to the automatic layout
space.ownLayout()
space.autoLayout()
