// ---8<---
// without Vite: load the file yourself, and print its warnings yourself
import { createGestures, resolveConfig, checkConfig } from 'gesture-os'

const response = await fetch('/gesture-os.config.json')
const app = response.ok ? await response.json() : {}

for (const warning of checkConfig(app)) console.warn(`gesture-os.config.json: ${warning}`)
const gestures = createGestures({ config: resolveConfig(app).press })
