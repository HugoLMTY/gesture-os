// ---8<---
import { createPanels } from 'gesture-os/panels'

const panels = createPanels()
const logs = panels.define({ id: 'logs', width: 280 })

const root = document.querySelector<HTMLElement>('#logs')!
logs.mount({ root, bar: root.querySelector<HTMLElement>('.bar')! })    // the panel stays inside root's parent
