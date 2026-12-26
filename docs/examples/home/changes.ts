import type { Home, HomeDoc } from 'gesture-os/home'
declare const home: Home                                     // grid pages 'main' and 'more'
declare const server: { save(doc: HomeDoc): Promise<void>; onChange(fn: (doc: unknown) => void): void }
// ---8<---
import { movedPage, movedTile, sameHome, withoutTile, withPage, withTile } from 'gesture-os/home'

home.on('commit', ({ doc }) => {                             // a change was proposed: nothing moved yet
  home.setDoc(doc)                                           // apply it
  server.save(doc).catch(() => console.warn('not saved'))
})
server.onChange((doc) => home.setDoc(doc))                   // the same document from another device

// each operation returns a new document, or the same one when it cannot be done
let next = withTile(home.doc, 'main', { id: 'timer', type: 'widget', ref: 'timer', col: 0, row: 4, width: 2, height: 1 })
next = withoutTile(next, 'main', 'weather')
next = withPage(next, { id: 'spare', kind: 'grid', tiles: [] })
next = movedPage(next, 'spare', 0)
next = movedTile(next, 'main', 'clock', 'more', false, home.rules)   // to the first free place of 'more'
if (!sameHome(next, home.doc)) home.propose(next)            // emits 'commit' with the cleaned document
