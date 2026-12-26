declare const userPrefs: object
// ---8<---
// vite.config.ts:  import gestureOS from 'gesture-os/vite'; export default { plugins: [gestureOS()] }
import app from 'virtual:gesture-os-config'       // what gesture-os.config.json holds, {} when there is none
import { createGestures, resolveConfig } from 'gesture-os'

const gestures = createGestures({ config: () => resolveConfig(app, userPrefs).press })
