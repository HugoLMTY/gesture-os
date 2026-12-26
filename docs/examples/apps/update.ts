import type { Apps } from 'gesture-os/apps'
declare const apps: Apps
declare function drawLauncher(): void
// ---8<---
apps.on('list', drawLauncher)                        // fires after `update` too
apps.on('update', ({ id, changed }) => console.log(id, changed))

apps.update('notes', { name: 'Notes (2)', icon: 'file-text' })   // true; the definition object is changed in place
apps.update('notes', { color: null })                            // null removes icon, color or claims
apps.update('nothing', { name: 'x' })                            // false, and a `refused` event
