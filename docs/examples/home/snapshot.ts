import type { Home } from 'gesture-os/home'
declare const home: Home
// ---8<---
const save = () => localStorage.setItem('home', JSON.stringify(home.snapshot()))   // { v: 1, doc, current }
home.on('change', save)                                      // document, page, orientation, embeds, opened tile

const saved = localStorage.getItem('home')
if (saved) home.restore(JSON.parse(saved))                   // cleans the document, goes to the page; else ignored
