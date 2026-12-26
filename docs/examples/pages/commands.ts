import type { Pages } from 'gesture-os/pages'
declare const pages: Pages
// ---8<---
import { attachKeys, createCommands } from 'gesture-os'
import { pageCommands } from 'gesture-os/pages'

const os = createCommands({
  bindings: { 'pages.next': ['key:ArrowRight'], 'pages.prev': ['key:ArrowLeft'] },   // none are added for you
})
const off = pageCommands(pages, os, { choice: true })   // pages.next, pages.prev, pages.go and the choice pages.page
attachKeys(window, os)

os.run('pages.go', { id: 'music' })                     // from a button, a voice command…

export const stop = () => off()
