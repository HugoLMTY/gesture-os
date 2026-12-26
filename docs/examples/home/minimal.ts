declare const host: HTMLElement                              // <div id="home">, with a size
// ---8<---
import { createHome, createHomeStage } from 'gesture-os/home'

const home = createHome({
  rules: { limits: { columns: 4, rows: 6 } },               // the grid
  doc: { v: 1, pages: [{ id: 'main', kind: 'grid', tiles: [
    { id: 'clock', type: 'widget', ref: 'clock', col: 0, row: 0, width: 2, height: 2 },
    { id: 'weather', type: 'widget', ref: 'weather', col: 2, row: 0, width: 2, height: 1 },
  ] }] },
})

createHomeStage(host, home)                                  // draws it; each tile shows its `ref`

home.on('tile', ({ tile }) => console.log('tapped', tile.ref))
