declare const host: HTMLElement
// ---8<---
import { createHome, createHomeStage, tilesInView, withAutoLandscape, withOwnLandscape, type HomeRules } from 'gesture-os/home'

const rules: HomeRules = {
  limits: { columns: 4, rows: 6 },                           // portrait; documents are stored in these cells
  // only when the landscape grid is not the portrait one turned: here nothing is taller than 2 rows
  landscape: { columns: 6, rows: 4, sizeOf: () => ({ min: { w: 1, h: 1 }, max: { w: 6, h: 2 } }) },
}
const home = createHome({
  rules,
  doc: [{ id: 'main', kind: 'grid', tiles: [{ id: 'notes', type: 'widget', ref: 'notes', col: 0, row: 0, width: 2, height: 3 }] }],
})

home.on('commit', ({ doc }) => home.setDoc(doc))
createHomeStage(host, home)            // calls home.setLandscape(width >= height); `orientation: false` stops it
home.setLandscape(true)
home.limits                            // rules.landscape
home.tiles('main')                     // notes, turned (3 × 2), from a document that did not change

home.propose(withOwnLandscape(home.doc, 'main', rules))      // a layout of its own, starting from what is shown
home.propose(withAutoLandscape(home.doc, 'main'))            // follow the portrait layout again

tilesInView(home.doc.pages[0]!, true, rules)                 // the same without a controller
