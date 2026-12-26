import type { Apps } from 'gesture-os/apps'
declare const apps: Apps              // the applications are registered
// ---8<---
const saved = localStorage.getItem('apps')
if (saved) apps.restore(JSON.parse(saved))     // every run suspended with its state; the front one is opened

const save = () => localStorage.setItem('apps', JSON.stringify(apps.snapshot()))   // { v: 1, front, runs: [{ app, state }] }
apps.on('front', save)
window.addEventListener('pagehide', save)      // the state inside the front application changes without an event
