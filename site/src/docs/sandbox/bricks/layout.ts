import type { Brick, Contribution } from '../contract.ts'

// The same description of the application's zones in both flavours.
const spec = `const spec = {
  version: 1,
  // The host is a small box: stay in the wide form down to 240 px.
  narrow: 240,
  zones: {
    top: { kind: 'dock', side: 'top', items: ['list'] },
    side: { kind: 'launcher', side: 'left', insets: true, items: ['inbox', 'today', 'starred'] },
  },
  items: {
    list: { type: 'action', icon: 'panel-left', label: 'Hide list', activeLabel: 'Show list', active: 'folded' },
    inbox: { type: 'toggle', choice: 'folder', option: 'inbox', icon: 'inbox', label: 'Inbox' },
    today: { type: 'toggle', choice: 'folder', option: 'today', icon: 'sun', label: 'Today' },
    starred: { type: 'toggle', choice: 'folder', option: 'starred', icon: 'star', label: 'Starred' },
  },
}

const folders: Record<string, { title: string; lines: string[] }> = {
  inbox: { title: 'Inbox', lines: ['Call the caterer', 'Send the plan to Nora', 'Book the van'] },
  today: { title: 'Today', lines: ['Water the plants', 'Review the budget'] },
  starred: { title: 'Starred', lines: ['Trip ideas', 'Gift list'] },
}

const STORAGE = 'sandbox.layout.v1'
const clamp = (value: number, room: number) => Math.round(Math.max(140, Math.min(value, 220, room * 0.55)))

function load(): { layout?: unknown; width?: number; folder?: string } {
  try {
    return JSON.parse(localStorage.getItem(STORAGE) ?? '{}') ?? {}
  } catch {
    return {}
  }
}`

const core = `import { attach, createGestures } from 'gesture-os'
import { createLayout, type Layout } from 'gesture-os/layout'

${spec}

export function startLayout(root: HTMLElement) {
  const host = root.querySelector<HTMLElement>('.layout-app')
  const bar = root.querySelector<HTMLElement>('.layout-bar')
  const side = root.querySelector<HTMLElement>('.layout-side')
  const list = root.querySelector<HTMLElement>('.layout-list')
  const edge = root.querySelector<HTMLElement>('.layout-edge')
  const main = root.querySelector<HTMLElement>('.layout-main')
  const note = root.querySelector<HTMLElement>('.zone-note')
  if (!host || !bar || !side || !list || !edge || !main || !note) return

  const saved = load()
  let folder = saved.folder && saved.folder in folders ? saved.folder : 'inbox'
  let width = clamp(saved.width ?? 150, host.clientWidth)
  let folded = false

  const layout: Layout = createLayout(host, spec, {
    state: () => ({ folded }),
    actions: {
      list: () => {
        layout.toggleCollapsed('side')
        note.textContent = folded ? 'List closed: the notes take its room.' : \`List open, \${width} px wide.\`
        return true
      },
    },
  })
  layout.commands.choice('folder', {
    options: Object.keys(folders),
    get: () => folder,
    set: (next) => {
      folder = String(next)
      layout.refresh()
      note.textContent = \`\${folders[folder]?.title} shown.\`
    },
  })
  if (saved.layout) layout.restore(saved.layout)

  // \`state\` may not ask the layout (it is read while the view is built): follow the list from outside.
  const follow = () => {
    const now = layout.view().zones.some((zone) => zone.id === 'side' && zone.collapsed)
    if (now === folded) return
    folded = now
    layout.refresh()
  }

  const save = () => localStorage.setItem(STORAGE, JSON.stringify({ layout: layout.snapshot(), width, folder }))

  // The block draws nothing: one button per item of each zone, then only their state changes.
  const buttons = new Map<string, HTMLButtonElement>()
  for (const zone of layout.view().zones) {
    const parent = zone.id === 'top' ? bar : list
    layout.zone(parent, zone.id)
    for (const entry of zone.entries) {
      if (entry.type !== 'item') continue
      const id = entry.item.id
      const button = document.createElement('button')
      button.type = 'button'
      button.className = 'layout-item'
      button.dataset.item = id
      parent.append(button)
      buttons.set(id, button)
      // Pointers are read by the layout; a keyboard click (detail 0) is ours to pass on.
      layout.item(button, id, zone.id)
      button.addEventListener('click', (event) => {
        if (event.detail === 0) layout.emit(id, 'tap', { source: 'key', zone: zone.id })
      })
    }
  }

  const draw = () => {
    for (const zone of layout.view().zones) {
      for (const entry of zone.entries) {
        if (entry.type !== 'item') continue
        const button = buttons.get(entry.item.id)
        if (!button) continue
        button.textContent = entry.item.label
        button.setAttribute('aria-pressed', String(entry.item.active))
      }
    }
    host.classList.toggle('folded', folded)
    host.style.setProperty('--layout-width', \`\${width}px\`)
    side.inert = folded
    const shown = folders[folder]
    const title = document.createElement('h3')
    title.textContent = shown?.title ?? ''
    const lines = document.createElement('ul')
    for (const line of shown?.lines ?? []) lines.append(Object.assign(document.createElement('li'), { textContent: line }))
    main.replaceChildren(title, lines)
  }
  layout.subscribe(() => {
    follow()
    draw()
    save()
  })
  // What the zones cover: the main area takes the rest, frame by frame while the list opens or closes.
  const place = () => {
    const insets = layout.insets()
    main.style.top = \`\${insets.top}px\`
    main.style.left = \`\${insets.left}px\`
    side.style.top = \`\${insets.top}px\`
  }
  layout.subscribeInsets(place)
  follow()
  draw()
  place()

  const resize = (next: number) => {
    width = clamp(next, host.clientWidth)
    draw()
    save()
    note.textContent = \`List \${width} px wide. It is kept on reload.\`
  }

  const gestures = createGestures()
  attach(edge, gestures)
  let base = width
  for (const type of ['drag', 'holdDrag'] as const) {
    gestures.on(type, (e) => {
      if (e.phase === 'start') {
        base = width
        host.classList.add('resizing')
      }
      resize(e.cancelled ? base : base + e.dx)
      if (e.phase === 'end') host.classList.remove('resizing')
      return true
    }, { id: \`layout.resize.\${type}\`, label: 'Drag the edge: resize the list' })
  }
  edge.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowLeft') resize(width - 16)
    if (event.key === 'ArrowRight') resize(width + 16)
  })
}`

const vue = `<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, shallowRef, useTemplateRef, type Component } from 'vue'
import { Inbox, PanelLeft, Star, Sun } from '@lucide/vue'
import { attach, createGestures } from 'gesture-os'
import { createLayout, type Layout } from 'gesture-os/layout'
import { MResizeHandle } from 'mastok'
import { MLayout } from 'mastok/layout'

${spec}

const icons: Record<string, Component> = { 'panel-left': PanelLeft, inbox: Inbox, sun: Sun, star: Star }

const host = useTemplateRef<HTMLElement>('host')
const grip = useTemplateRef<HTMLElement>('grip')
const layout = shallowRef<Layout | null>(null)
const saved = load()
const folder = ref(saved.folder && saved.folder in folders ? saved.folder : 'inbox')
const width = ref(saved.width ?? 150)
const folded = ref(false)
const resizing = ref(false)
const covered = ref({ top: 0, left: 0 })
const note = ref('Close the list, or drag its edge.')
const shown = computed(() => folders[folder.value])

function save() {
  if (layout.value) localStorage.setItem(STORAGE, JSON.stringify({ layout: layout.value.snapshot(), width: width.value, folder: folder.value }))
}

function resize(next: number) {
  width.value = clamp(next, host.value?.clientWidth ?? 400)
  save()
  note.value = \`List \${width.value} px wide. It is kept on reload.\`
}

const gestures = createGestures()
let base = 0
for (const type of ['drag', 'holdDrag'] as const) {
  gestures.on(type, (e) => {
    if (e.phase === 'start') {
      base = width.value
      resizing.value = true
    }
    resize(e.cancelled ? base : base + e.dx)
    if (e.phase === 'end') resizing.value = false
    return true
  }, { id: \`layout.resize.\${type}\`, label: 'Drag the edge: resize the list' })
}

let detach = () => {}
onMounted(() => {
  if (!host.value || !grip.value) return
  width.value = clamp(saved.width ?? 150, host.value.clientWidth)
  const created: Layout = createLayout(host.value, spec, {
    state: () => ({ folded: folded.value }),
    actions: {
      list: () => {
        created.toggleCollapsed('side')
        note.value = folded.value ? 'List closed: the notes take its room.' : \`List open, \${width.value} px wide.\`
        return true
      },
    },
  })
  layout.value = created
  created.commands.choice('folder', {
    options: Object.keys(folders),
    get: () => folder.value,
    set: (next) => {
      folder.value = String(next)
      created.refresh()
      note.value = \`\${shown.value?.title} shown.\`
    },
  })
  if (saved.layout) created.restore(saved.layout)
  // \`state\` may not ask the layout (it is read while the view is built): follow the list from outside,
  // which also sees the launcher's own chevron.
  const follow = () => {
    const now = created.view().zones.some((zone) => zone.id === 'side' && zone.collapsed)
    if (now === folded.value) return
    folded.value = now
    // Not from inside a notification: the subscribers after this one would get the older view last.
    queueMicrotask(() => created.refresh())
  }
  created.subscribe(() => {
    follow()
    save()
  })
  follow()
  detach = attach(grip.value, gestures)
})
onUnmounted(() => {
  detach()
  gestures.destroy()
  layout.value?.destroy()
})
</script>

<template>
  <section class="zone" id="layout">
    <h2>Layout</h2>
    <div class="zone-body">
      <div
        ref="host"
        class="layout-app"
        :class="{ folded, resizing }"
        :style="{ '--layout-width': \`\${width}px\`, '--ml-launcher-width': folded ? '44px' : \`\${width}px\` }"
      >
        <div class="layout-main" :style="{ top: \`\${covered.top}px\`, left: \`\${covered.left}px\` }">
          <h3>{{ shown?.title }}</h3>
          <ul>
            <li v-for="line in shown?.lines" :key="line">{{ line }}</li>
          </ul>
        </div>
        <MLayout v-if="layout" :layout="layout" :icons="(name) => icons[name]" @insets="covered = $event" />
        <div ref="grip" class="layout-edge" :style="{ left: \`\${covered.left - 8}px\` }">
          <MResizeHandle edge axis="x" label="Resize the list" :active="resizing" @nudge="(dx: number) => resize(width + dx)" />
        </div>
      </div>
    </div>
    <p class="zone-note" role="status">{{ note }}</p>
  </section>
</template>`

const shared = `.layout-app {
  position: absolute;
  inset: 8px;
  overflow: hidden;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: var(--background);
}

.layout-main {
  position: absolute;
  right: 0;
  bottom: 0;
  overflow: auto;
  padding: 4px 12px 12px 36px;
}

.layout-main h3 {
  margin: 8px 0;
  font-size: 1rem;
}

.layout-main ul {
  margin: 0;
  padding: 0;
  list-style: none;
}

.layout-main li {
  padding: 8px 0;
  border-bottom: 1px solid var(--border);
}

.layout-edge {
  position: absolute;
  /* Above the main area, which it overlaps. */
  z-index: 5;
  top: calc(50% - 16px);
  width: 44px;
  height: 96px;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
  cursor: ew-resize;
  transition: visibility 0s, opacity 0.2s ease;
}

.layout-app.folded .layout-edge {
  visibility: hidden;
  opacity: 0;
  transition: visibility 0s 0.2s, opacity 0.2s ease;
}`

const coreCss = `${shared}

.layout-bar {
  position: absolute;
  z-index: 1;
  top: 0;
  right: 0;
  left: 0;
  display: flex;
  gap: 8px;
  padding: 8px;
  border-bottom: 1px solid var(--border);
  background: var(--card);
}

.layout-side {
  position: absolute;
  bottom: 0;
  left: 0;
  width: var(--layout-width);
  overflow: hidden;
  background: var(--card);
  transition: width 0.3s ease;
}

.layout-list {
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: var(--layout-width);
  height: 100%;
  padding: 8px;
  border-right: 1px solid var(--border);
}

.layout-item {
  padding: 0 14px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--background);
  color: var(--foreground);
  text-align: left;
  cursor: pointer;
}

.layout-item[aria-pressed='true'] {
  border-color: var(--primary);
  background: var(--primary);
  color: var(--primary-foreground);
}

button.layout-edge {
  left: calc(var(--layout-width) - 8px);
  padding: 0;
  border: 0;
  background: transparent;
}

button.layout-edge::after {
  content: '';
  position: absolute;
  top: 24px;
  left: 7px;
  width: 4px;
  height: 48px;
  border-radius: 2px;
  background: var(--muted-foreground);
}

.layout-app.folded .layout-side {
  width: 0;
}

.layout-app.resizing .layout-side {
  transition: none;
}`

const mastokCss = `${shared}

.layout-edge .m-resize {
  --mf-edge-w: 44px;
  --mf-edge-h: 96px;
}

/* The grip's bar sits on the list's edge. */
.layout-edge .m-resize__bar {
  right: auto;
  left: 7px;
}

.layout-app .ml-launcher {
  transition: width 0.3s ease, opacity 0.24s ease;
}

.layout-app.resizing .ml-launcher {
  transition: none;
}`

const markup = `<section class="zone" id="layout">
  <h2>Layout</h2>
  <div class="zone-body">
    <div class="layout-app">
      <nav class="layout-bar" aria-label="Actions"></nav>
      <div class="layout-side" data-gos-cover>
        <nav class="layout-list" aria-label="Folders"></nav>
      </div>
      <button type="button" class="layout-edge" aria-label="Resize the list"></button>
      <div class="layout-main"></div>
    </div>
  </div>
  <p class="zone-note" role="status">Close the list, or drag its edge.</p>
</section>`

const tryIt = [
  'Layout: press "Hide list" and the notes take the room of the side list; press "Show list" to bring it back.',
  'Layout: drag the edge of the list to resize it, then reload: it comes back as you left it.',
]

const brick: Brick = {
  id: 'layout',
  title: { en: 'Layout', fr: 'Disposition' },
  summary: {
    en: 'A top bar and a side list that open, close and resize around a main area, and are kept.',
    fr: 'Une barre et une liste latérale qui s’ouvrent, se ferment et se redimensionnent autour d’une zone principale, et sont conservées.',
  },
  family: 'surfaces',
  module: 'layout',
  guide: 'layout.md',
  core: (): Contribution => ({
    files: [{ path: 'src/layout.ts', code: core, lang: 'ts' }],
    imports: ["import { startLayout } from './layout'"],
    start: ["const layoutZone = document.querySelector<HTMLElement>('#layout')", 'if (layoutZone) startLayout(layoutZone)'],
    markup,
    css: coreCss,
    tryIt,
  }),
  mastok: (): Contribution => ({
    files: [{ path: 'src/zones/LayoutZone.vue', code: vue, lang: 'vue' }],
    dependencies: { '@lucide/vue': '^1.0.0' },
    imports: ["import LayoutZone from './zones/LayoutZone.vue'"],
    markup: '<LayoutZone />',
    css: mastokCss,
    tryIt,
  }),
}

export default brick
