declare const app: Record<string, unknown>
// ---8<---
import { checkConfig } from 'gesture-os'
import { checkPanelsConfig } from 'gesture-os/panels'
import { checkGridConfig } from 'gesture-os/grid'
import { checkPagesConfig } from 'gesture-os/pages'
import { checkHandsConfig } from 'gesture-os/hands'
import { checkViewConfig } from 'gesture-os/view'

// checkConfig: the section names, press, marquee and bindings. The others check their own section.
const checks = [checkConfig, checkPanelsConfig, checkGridConfig, checkPagesConfig, checkHandsConfig, checkViewConfig]
for (const warning of checks.flatMap((check) => check(app))) console.warn(`[config] ${warning}`)
