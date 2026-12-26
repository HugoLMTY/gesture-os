// ---8<---
import app from 'virtual:gesture-os-config'     // the parsed file, {} when there is none
import { createGestures, resolveConfig } from 'gesture-os'

const gestures = createGestures({ config: resolveConfig(app).press })
