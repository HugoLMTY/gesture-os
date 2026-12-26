// ---8<---
import { resolveConfig } from 'gesture-os'

const appSettings = { press: { holdMs: 400, tapPx: 6 }, marquee: { crossing: 'leftward' as const } }
const userSettings = { press: { holdMs: 600 } }            // a settings page, localStorage…

const { press, marquee } = resolveConfig(appSettings, userSettings)
// press.holdMs 600, press.tapPx 6, press.doubleMs 320 (the default), marquee.crossing 'leftward'
