import type { Apps } from 'gesture-os/apps'
declare const apps: Apps
declare function report(message: string): void
// ---8<---
apps.on('error', ({ app, phase, error }) => report(`${app}: ${phase} failed: ${String(error)}`))
apps.on('refused', ({ what, id, reason }) => report(`${what} ${id}: ${reason}`))

apps.register({ id: 'broken', name: 'Broken', mount: () => { throw new Error('no network') } })
await apps.open('broken')     // false, after an `error` of phase `mount`; the previous application resumes
await apps.open('nothing')    // false, after `refused` { what: 'open', reason: 'unknown' }
