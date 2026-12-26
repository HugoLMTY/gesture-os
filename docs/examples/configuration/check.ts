declare const app: Record<string, unknown>
// ---8<---
import { checkConfig } from 'gesture-os'

// the section names, press, marquee, bindings, and inside panels, grid, pages, hands and view
for (const warning of checkConfig(app)) console.warn(`[config] ${warning}`)
