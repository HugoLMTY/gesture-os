import type { Apps } from 'gesture-os/apps'
import type { Handoff } from 'gesture-os/handoff'
declare const apps: Apps               // the application 'counter' is registered on both screens
declare const handoff: Handoff         // your createHandoff() controller
declare const launcherEl: HTMLElement  // any object of yours that stands for the view
// ---8<---
import { appView } from 'gesture-os/apps'

const view = appView(apps, 'counter')              // a run, or a registered id; null when neither
if (view) handoff.register(launcherEl, view)       // kind 'app:counter', on the sender and on the receiver

view?.serialize()                                  // { app: 'counter', state }
