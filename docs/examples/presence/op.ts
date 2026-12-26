import type { Presence, Role } from 'gesture-os/presence'
declare const presence: Presence
declare function apply(type: string, body: unknown, from: string, role: Role): void
declare function warn(text: string): void
// ---8<---
presence.on('op', ({ type, body, from, role }) => apply(type, body, from, role))
presence.on('refused', ({ from, what, type }) => warn(`${from} may not send ${what} ${type}`))

if (!presence.op('shape:add', { x: 10, y: 20 })) warn('not sent: my role does not allow it, or nobody is there')
presence.op('comment:add', { text: 'here?' })               // the only kind a `comment` role may send
