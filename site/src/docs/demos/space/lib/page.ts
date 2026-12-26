// What the free page demos share: two small applications, a frame for the windows a harness draws itself, and the styles.
import type { Apps } from 'gesture-os/apps'
import type { SpacePlaced } from 'gesture-os/space'
import type { Space } from 'gesture-os/space'
import type { DemoStage } from '../../define'

export function registerApps(apps: Apps, t: DemoStage['t']) {
  apps.register({
    id: 'notes',
    name: 'Notes',
    mount(el, ctx) {
      const area = document.createElement('textarea')
      area.setAttribute('aria-label', 'Notes')
      area.value = (ctx.state as { text?: string } | undefined)?.text ?? t('A note.', 'Une note.')
      el.append(area)
      return { snapshot: () => ({ text: area.value }), unmount: () => area.remove() }
    },
  })
  apps.register({
    id: 'clock',
    name: t('Clock', 'Horloge'),
    mount(el) {
      const face = document.createElement('p')
      face.textContent = new Date().toLocaleTimeString()
      el.append(face)
      return { unmount: () => face.remove() }
    },
  })
}

/** A window with a bar of 36 px (the height `space.hit` takes by default) and a close button. */
export function frame(node: HTMLElement, placed: SpacePlaced, space: Space) {
  if (placed.element.kind !== 'window') return
  const { id, app } = placed.element
  const bar = document.createElement('div')
  bar.className = 'title'
  const close = document.createElement('button')
  close.type = 'button'
  close.textContent = '×'
  close.setAttribute('aria-label', 'Close')
  close.dataset.gosNoGrab = ''
  close.onclick = () => space.close(id)
  bar.append(space.apps?.get(app)?.name ?? app, close)
  const body = document.createElement('div')
  body.className = 'content'
  node.append(bar, body)
  return body
}

/** The first lines are those of the space guide. */
export const stageCss = `
  .demo { display: flex; flex-direction: column; gap: 10px; height: 100%; }
  .hint { margin: 0; color: var(--muted-foreground); font-size: 13px; }
  .stage { position: relative; flex: 1; min-height: 0; overflow: hidden; touch-action: none; border: 1px dashed var(--border); border-radius: 12px; }
  .stage [data-gos-kind="window"] { box-sizing: border-box; display: flex; flex-direction: column; overflow: hidden; border: 1px solid var(--border); border-radius: 12px; background: var(--card); box-shadow: 0 8px 24px rgb(0 0 0 / .18); }
  .stage [data-gos-space][hidden] { display: none; }
  .stage textarea { width: 100%; height: 100%; padding: 8px; border: 0; resize: none; background: transparent; color: inherit; font: inherit; }
  .stage [data-gos-kind="window"] p { margin: 0; padding: 12px; font-variant-numeric: tabular-nums; }
  .stage [data-gos-kind="window"] > .bar, .stage [data-gos-kind="window"] > .title { display: flex; flex: none; align-items: center; justify-content: space-between; gap: 6px; height: 36px; padding: 0 4px 0 12px; background: var(--muted); font-weight: 600; cursor: grab; user-select: none; -webkit-user-select: none; }
  .stage [data-gos-kind="window"] > .body, .stage [data-gos-kind="window"] > .content { flex: 1; min-height: 0; }
  .stage [data-gos-kind="window"] button { min-width: 44px; height: 36px; border: 0; border-radius: 8px; background: transparent; color: inherit; cursor: pointer; }
  .stage [data-gos-kind="control"] button { min-height: 44px; padding: 0 16px; border: 1px solid var(--border); border-radius: 999px; background: var(--card); color: var(--foreground); cursor: pointer; }
`

export const moveHint = (t: DemoStage['t']) =>
  t('Drag a window by its title bar; drag an edge or a corner to resize it.', 'Glissez une fenêtre par sa barre de titre ; glissez un bord ou un coin pour la redimensionner.')

export const shell = (t: DemoStage['t'], hint: string, extra = '') => `<div class="demo"><p class="hint">${hint}</p><div id="host" class="stage"></div>${extra}</div>`

export const windowAt = (id: string, app: string, x: number, y: number, width = 260, height = 180) =>
  ({ id, kind: 'window' as const, app, width, height, at: { to: 'page' as const, corner: 'top-left' as const, x, y } })
