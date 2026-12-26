declare const appFile: unknown          // gesture-os.config.json
declare const userSettings: unknown     // what a settings page saved
// ---8<---
import { checkHandsConfig, createHands, createMediaPipeDetector, resolveHandsConfig } from 'gesture-os/hands'

for (const warning of checkHandsConfig(appFile)) console.warn(warning)

let config = resolveHandsConfig(appFile, userSettings)        // defaults < app file < user
const hands = createHands({ config: () => config })            // a function: read again as frames arrive
const detector = createMediaPipeDetector({ settings: config.mediapipe })

export function applySettings(next: unknown): void {
  config = resolveHandsConfig(appFile, next)
  hands.dominant = config.dominant                             // `dominant` is read only once, at creation
}
