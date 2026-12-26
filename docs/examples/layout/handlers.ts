import type { Layout } from 'gesture-os/layout'
declare const layout: Layout
declare const camera: { front(): void }
// ---8<---
// A handler takes `<item>:<gesture>` unless it returns false.
layout.on('front:tap', () => { camera.front() })

// Watch every gesture without taking any.
layout.on('*', (e) => { console.log(e.trigger, e.zone, e.source); return false })

layout.on('pen:tap', () => { console.log('pen') }, { when: 'canEdit' })
layout.on('*:hold', (e) => { console.log('help for', e.item) }, { priority: -1 })

// A command named after the item takes its tap when no handler or binding did.
const off = layout.commands.command('save', () => { console.log('saved'); return true })

layout.emit('save', 'tap')          // what your own code calls instead of a pointer; true when taken
off()
