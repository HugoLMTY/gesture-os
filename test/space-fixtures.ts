import type { SpaceControl, SpaceElement, SpacePage, SpaceWindow, SpaceZone } from '../src/space/index.ts'

export const win = (id: string, extra: Partial<SpaceWindow> = {}): SpaceWindow =>
  ({ id, kind: 'window', app: 'clock', width: 300, height: 200, at: { to: 'page', corner: 'top-left', x: 10, y: 10 }, ...extra })
export const zone = (id: string, owner: string, extra: Partial<SpaceZone> = {}): SpaceZone =>
  ({ id, kind: 'zone', owner, zone: 'dock', width: 100, height: 40, at: { to: 'element', id: owner, side: 'bottom', align: 'start', gap: 0, offset: 0 }, ...extra })
export const control = (id: string, extra: Partial<SpaceControl> = {}): SpaceControl =>
  ({ id, kind: 'control', control: 'pages', width: null, height: null, at: { to: 'view', corner: 'bottom-left', x: 8, y: 8 }, ...extra })
export const page = (elements: SpaceElement[], extra: Partial<SpacePage> = {}): SpacePage => ({ v: 1, elements, ...extra })
export const ids = (list: readonly { id: string }[]): string[] => list.map((e) => e.id)
