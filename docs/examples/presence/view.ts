import type { Presence } from 'gesture-os/presence'
declare const presence: Presence
declare const camera: { x: number; y: number; zoom: number; set(s: unknown): void; onchange: () => void }
declare const avatars: HTMLElement
// ---8<---
camera.onchange = () => presence.view({ x: camera.x, y: camera.y, zoom: camera.zoom })   // what I see, any JSON
presence.on('view', ({ state }) => camera.set(state))       // only from the person I follow

avatars.onclick = (e) => {
  const id = (e.target as HTMLElement).dataset.participant
  if (id) presence.follow(presence.self.following === id ? null : id)
}
