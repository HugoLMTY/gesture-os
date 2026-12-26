declare const canvas: HTMLElement
// ---8<---
import { createGestures, attach, resolveConfig } from 'gesture-os'

const config = resolveConfig({ press: { holdMs: 500 } })   // every other key keeps its default

const gestures = createGestures({ config: config.press })
attach(canvas, gestures)
