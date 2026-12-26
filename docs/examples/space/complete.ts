declare const host: HTMLElement
declare function toast(text: string): void
// ---8<---
import { createApps, elementBox } from 'gesture-os/apps'
import { createSpace, createSpaceStage, sanitizeSpace, type SpaceRules } from 'gesture-os/space'

// --- applications
const apps = createApps({ box: elementBox })           // so that resize() is told the box of each window
apps.register({
  id: 'notes',
  name: 'Notes',
  sizes: { min: { width: 240, height: 160 }, initial: { width: 360, height: 280 } },
  mount(el, ctx) {
    const area = document.createElement('textarea')
    area.value = (ctx.state as string | undefined) ?? ''
    el.append(area)
    return { snapshot: () => area.value, unmount: () => area.remove() }
  },
})

// --- the stored page and the states of the applications
const rules: SpaceRules = { sizeOf: (app) => apps.get(app)?.sizes, maxElements: 24 }
const stored = JSON.parse(localStorage.getItem('space') ?? 'null') as { page?: unknown; states?: Record<string, unknown> } | null
const first = {
  v: 1,
  elements: [
    { id: 'notes', kind: 'window', app: 'notes', at: { to: 'page', corner: 'top-left', x: 24, y: 24 } },
    { id: 'add', kind: 'control', control: 'add', width: null, height: null,
      at: { to: 'view', corner: 'bottom-left', x: 16, y: 16 } },
  ],
}

const space = createSpace({
  apps,
  rules,
  page: sanitizeSpace(stored?.page ?? first, rules),
  states: stored?.states,
  profile: host.clientWidth < 600 ? 'phone' : 'desktop',
})

const save = () => {
  try {
    localStorage.setItem('space', JSON.stringify({ page: space.page, states: space.snapshot().states }))
  } catch {
    toast('Could not save the page')
  }
}
space.on('commit', ({ page }) => { space.setPage(page); save() })
space.on('refused', ({ reason }) => { if (reason === 'full') toast('The page is full') })
addEventListener('pagehide', save)
addEventListener('keydown', (e) => { if (e.key === 'Escape') space.cancel() })   // the library reads no key

// --- the stage: a bar with two buttons for a window, a button for the control
const button = (text: string, run: () => void) => {
  const b = document.createElement('button')
  b.textContent = text
  b.dataset.gosNoGrab = ''
  b.onclick = run
  return b
}
const undo = createSpaceStage(host, space, {
  frame(node, placed) {
    const e = placed.element
    if (e.kind === 'control') {
      node.append(button('New note', () => space.open('notes')))
      return
    }
    if (e.kind !== 'window') return
    const bar = document.createElement('div')
    bar.className = 'bar'
    bar.append(apps.get(e.app)?.name ?? e.app, button('Max', () => space.max(e.id)), button('Close', () => space.close(e.id)))
    const body = document.createElement('div')
    body.className = 'body'
    node.append(bar, body)
    return body
  },
})

// --- leaving: undo(), then space.destroy()
