// ---8<---
// vite.config.ts
import gestureOS from 'gesture-os/vite'

export default {
  plugins: [gestureOS()],                       // or gestureOS({ file: 'config/gestures.json' })
}
