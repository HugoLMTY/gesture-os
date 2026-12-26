import type { Pages } from 'gesture-os/pages'
declare const pages: Pages
// ---8<---
const saved = localStorage.getItem('pages')
if (saved) pages.restore(JSON.parse(saved))     // ignored when that page is not shown

pages.on('change', () => localStorage.setItem('pages', JSON.stringify(pages.snapshot())))   // { v: 1, current }
