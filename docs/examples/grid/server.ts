declare const body: unknown                        // what the client sent
declare const known: Set<string>                   // the widgets that exist
declare const respond: (json: unknown) => void
// ---8<---
import { moveTile, sanitizeGrid, type GridLimits, type SizeRange } from 'gesture-os/grid'

const sizes: Record<string, SizeRange> = { clock: { min: { w: 1, h: 1 }, max: { w: 4, h: 2 } } }
const limits: GridLimits = { columns: 6, rows: 8, sizeOf: (id) => sizes[id] }

// a whole layout: whatever comes in, what comes out is a valid one
const clean = sanitizeGrid(body, limits, { accept: (id) => known.has(id) })
respond(clean)

// a single move, with the rules of the screen: null when it would push a tile out of the grid
const next = moveTile(clean, 'music', 4, 0, limits)
if (next) respond(next)
