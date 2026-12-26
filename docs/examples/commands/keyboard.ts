import type { Commands } from 'gesture-os'
declare const os: Commands
declare const panel: HTMLElement
declare let dialogOpen: boolean
// ---8<---
import { attachKeys } from 'gesture-os'

const detach = attachKeys(panel, os, {        // a window or any element
  filter: () => !dialogOpen,                  // false: this keydown is left alone
  preventDefault: true,                       // the default: only when a key was taken
  editable: false,                            // the default: keys typed in a field are ignored
})

detach()                                      // removes the listener
