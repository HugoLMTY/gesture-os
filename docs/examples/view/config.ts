import type { ViewCamera } from 'gesture-os/view'
declare const canvas: HTMLCanvasElement
declare const camera: ViewCamera
declare const appConfig: Parameters<typeof import('gesture-os').resolveConfig>[0]   // gesture-os.config.json
// ---8<---
import { resolveConfig } from 'gesture-os'
import { checkViewConfig, createViewNav, resolveViewConfig } from 'gesture-os/view'

const userSettings = { view: { drag: 'pan', inertiaMs: 0 } }
for (const warning of checkViewConfig(userSettings)) console.warn(warning)

createViewNav(canvas, camera, {
  config: () => resolveViewConfig(appConfig, userSettings),   // read at each gesture
  press: () => resolveConfig(appConfig).press,                // click tolerance
})
