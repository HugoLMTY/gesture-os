import type { Presence, Role } from 'gesture-os/presence'
declare const presence: Presence
declare function apply(type: string, body: unknown, from: string, role: Role): void
declare function warn(text: string): void
// ---8<---
presence.on('op', ({ type, body, from, role }) => apply(type, body, from, role))
presence.on('refused', ({ from, what, type }) => warn(`${from} may not send ${what} ${type}`))

export function addShape(x: number, y: number) {
  if (!presence.op('shape:add', { x, y })) warn('not sent: my role does not allow it, or nobody is there')
}
export const comment = (text: string) => presence.op('comment:add', { text })   // the only kind a `comment` role may send
