declare const app: Record<string, unknown>
declare const userSettings: Record<string, unknown>
declare const boardTiles: import('gesture-os/grid').GridTile[]
// ---8<---
import { resolvePanelsConfig, createPanels } from 'gesture-os/panels'
import { resolveGridConfig, createGrid } from 'gesture-os/grid'
import { resolvePagesConfig, createPages } from 'gesture-os/pages'
import { resolveHandsConfig, createHands } from 'gesture-os/hands'
import { resolveViewConfig } from 'gesture-os/view'

// each resolver takes the whole layers and reads its own key in every one
const panels = createPanels({ config: resolvePanelsConfig(app, userSettings) })
const grid = createGrid({ limits: { columns: 6, rows: 8 }, tiles: boardTiles, config: resolveGridConfig(app, userSettings) })
const pages = createPages({ config: resolvePagesConfig(app, userSettings) })
const hands = createHands({ config: resolveHandsConfig(app, userSettings) })
const view = resolveViewConfig(app, userSettings)          // for createViewNav({ config: view })
