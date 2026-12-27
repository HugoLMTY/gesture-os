import type { Brick, Contribution } from '../contract.ts'

const core = `import { createPanels, localStorageStore, type PanelDef, type Rect } from 'gesture-os/panels'

const WINDOWS: (PanelDef & { title: string })[] = [
  { id: 'layers', title: 'Layers', width: 152, resize: 'none', defaultPosition: { anchor: 'top-left', x: 8, y: 8 } },
  { id: 'inspector', title: 'Inspector', width: 144, resize: 'none', defaultPosition: { anchor: 'top-right', x: 8, y: 8 }, arrangeOrder: 1 },
  { id: 'colours', title: 'Colours', width: 168, resize: 'none', defaultPosition: { anchor: 'bottom-left', x: 8, y: 8 }, arrangeOrder: 2 },
]

/** Where a panel ended up: against which sides of the area, if any. */
function landed(title: string, rect: Rect, area: HTMLElement) {
  const margin = 8
  const sides = [
    rect.x <= margin && 'left',
    rect.x + rect.width >= area.clientWidth - margin && 'right',
    rect.y <= margin && 'top',
    rect.y + rect.height >= area.clientHeight - margin && 'bottom',
  ].filter(Boolean)
  return sides.length ? \`\${title} snapped to the \${sides.join(' and ')}.\` : \`\${title} moved.\`
}

export function startPanels(root: HTMLElement) {
  const area = root.querySelector<HTMLElement>('.panels-area')
  const note = root.querySelector<HTMLElement>('.zone-note')
  if (!area || !note) return

  // The places and the folded state are kept in localStorage.
  const panels = createPanels({ store: localStorageStore('sandbox.panels.v1') })

  for (const { title, ...def } of WINDOWS) {
    const box = area.querySelector<HTMLElement>(\`[data-panel="\${def.id}"]\`)
    const bar = box?.querySelector<HTMLElement>('.panels-bar')
    const fold = box?.querySelector<HTMLButtonElement>('.panels-fold')
    const content = box?.querySelector<HTMLElement>('.panels-content')
    if (!box || !bar || !fold || !content) continue

    // The panel stays inside the parent of its root: the area.
    const panel = panels.define(def)
    panel.mount({ root: box, bar, content })
    fold.addEventListener('click', () => panel.collapse())

    const showFold = (folded: boolean) => {
      fold.textContent = folded ? '+' : '−'
      fold.setAttribute('aria-expanded', String(!folded))
      fold.setAttribute('aria-label', \`\${folded ? 'Expand' : 'Collapse'} \${title}\`)
    }
    // A stored layout is applied as soon as the panel is defined: draw what it says now, then what changes.
    let { dragging, collapsed } = panel.state
    showFold(collapsed)
    panel.on('change', (state) => {
      if (dragging && !state.dragging) note.textContent = landed(title, panel.rect, area)
      else if (state.collapsed !== collapsed) note.textContent = \`\${title} \${state.collapsed ? 'folded' : 'opened'}.\`
      dragging = state.dragging
      collapsed = state.collapsed
      showFold(collapsed)
    })
  }
}`

// The canvas and the content of the windows are the same in both flavours; the choices act through CSS alone.
const layers = `<label><input type="checkbox" id="panels-show-title" checked /> Title</label>
<label><input type="checkbox" id="panels-show-shape" checked /> Shape</label>`

const inspector = `<dl>
  <dt>Width</dt><dd>96 px</dd>
  <dt>Height</dt><dd>96 px</dd>
  <dt>Corners</dt><dd>24 px</dd>
</dl>`

const colours = `<div class="panels-swatches" role="group" aria-label="Fill of the shape">
  <input type="radio" name="panels-fill" id="panels-blue" aria-label="Blue" checked />
  <input type="radio" name="panels-fill" id="panels-red" aria-label="Red" />
  <input type="radio" name="panels-fill" id="panels-grey" aria-label="Grey" />
</div>`

const canvas = `<div class="panels-poster" aria-hidden="true">
  <span class="panels-shape"></span>
  <strong class="panels-title">Summer fair</strong>
</div>`

const pad = (text: string, by: number) => text.replace(/^(?=.)/gm, ' '.repeat(by))

const float = (id: string, title: string, content: string) => `<section class="panels-window" data-panel="${id}" aria-label="${title}">
  <header class="panels-bar">
    <span>${title}</span>
    <button type="button" class="panels-fold" aria-expanded="true" aria-label="Collapse ${title}">−</button>
  </header>
  <div class="panels-content">
${pad(content, 4)}
  </div>
</section>`

const markup = `<section class="zone" id="panels">
  <h2>Panels</h2>
  <div class="zone-body panels-area">
${pad([canvas, float('layers', 'Layers', layers), float('inspector', 'Inspector', inspector), float('colours', 'Colours', colours)].join('\n'), 4)}
  </div>
  <p class="zone-note" role="status">Drag a panel by its title bar, up to an edge of the canvas.</p>
</section>`

const mfloat = (id: string, title: string, props: string, content: string) => `<MFloat id="${id}" title="${title}" ${props}>
${pad(content, 2)}
</MFloat>`

// What every window shares: one button to fold it, the others left out.
const plain = 'size="lg" resize="none" :closable="false" :pinnable="false" :opacity="false" :resettable="false"'

const vue = `<script setup lang="ts">
import { onMounted, ref, useTemplateRef } from 'vue'
import { localStorageStore, type Rect } from 'gesture-os/panels'
import { providePanels } from 'gesture-os/panels/vue'
import { MFloat } from 'mastok'

// One controller for this zone's windows; the places and the folded state are kept in localStorage.
const panels = providePanels({ store: localStorageStore('sandbox.panels.v1') })

const TITLES: Record<string, string> = { layers: 'Layers', inspector: 'Inspector', colours: 'Colours' }
const area = useTemplateRef<HTMLElement>('area')
const note = ref('Drag a panel by its title bar, up to an edge of the canvas.')

/** Where a panel ended up: against which sides of the area, if any. */
function landed(title: string, rect: Rect, host: HTMLElement) {
  const margin = 8
  const sides = [
    rect.x <= margin && 'left',
    rect.x + rect.width >= host.clientWidth - margin && 'right',
    rect.y <= margin && 'top',
    rect.y + rect.height >= host.clientHeight - margin && 'bottom',
  ].filter(Boolean)
  return sides.length ? \`\${title} snapped to the \${sides.join(' and ')}.\` : \`\${title} moved.\`
}

// The windows below have defined their panels by the time this one is mounted.
onMounted(() => {
  for (const panel of panels.list()) {
    const title = TITLES[panel.id] ?? panel.id
    let { dragging, collapsed } = panel.state
    panel.on('change', (state) => {
      if (dragging && !state.dragging && area.value) note.value = landed(title, panel.rect, area.value)
      else if (state.collapsed !== collapsed) note.value = \`\${title} \${state.collapsed ? 'folded' : 'opened'}.\`
      dragging = state.dragging
      collapsed = state.collapsed
    })
  }
})
</script>

<template>
  <section class="zone" id="panels">
    <h2>Panels</h2>
    <!-- Each window stays inside its parent: the area. -->
    <div ref="area" class="zone-body panels-area">
${pad(
  [
    canvas,
    mfloat('layers', 'Layers', `${plain} :width="152" :default-position="{ anchor: 'top-left', x: 8, y: 8 }"`, layers),
    mfloat('inspector', 'Inspector', `${plain} :width="144" :arrange-order="1" :default-position="{ anchor: 'top-right', x: 8, y: 8 }"`, inspector),
    mfloat('colours', 'Colours', `${plain} :width="168" :arrange-order="2" :default-position="{ anchor: 'bottom-left', x: 8, y: 8 }"`, colours),
  ].join('\n'),
  6,
)}
    </div>
    <p class="zone-note" role="status">{{ note }}</p>
  </section>
</template>`

// The host of the windows. `isolation` keeps their stacking order inside the card.
const shared = `.panels-area {
  isolation: isolate;
  background: var(--muted);
  --panels-fill: var(--primary);
}

.panels-area:has(#panels-red:checked) {
  --panels-fill: var(--destructive);
}

.panels-area:has(#panels-grey:checked) {
  --panels-fill: var(--muted-foreground);
}

.panels-poster {
  position: absolute;
  inset: 0;
  display: grid;
  place-content: end;
  justify-items: center;
  gap: 8px;
  /* Clear of the windows, which start in the other three corners. */
  padding: 16px 32px;
}

.panels-shape {
  width: 96px;
  height: 96px;
  border-radius: 24px;
  background: var(--panels-fill);
}

.panels-area:has(#panels-show-shape:not(:checked)) .panels-shape,
.panels-area:has(#panels-show-title:not(:checked)) .panels-title {
  visibility: hidden;
}

.panels-area label {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 44px;
}

.panels-area input[type='checkbox'] {
  width: 20px;
  height: 20px;
  accent-color: var(--primary);
}

.panels-area dl {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 4px 12px;
  margin: 0;
}

.panels-area dt {
  color: var(--muted-foreground);
}

.panels-area dd {
  margin: 0;
}

.panels-swatches {
  display: flex;
}

.panels-swatches input {
  width: 44px;
  height: 44px;
  margin: 0;
  appearance: none;
  border: 8px solid transparent;
  border-radius: 50%;
  background: var(--primary) padding-box;
  cursor: pointer;
}

.panels-swatches #panels-red {
  background-color: var(--destructive);
}

.panels-swatches #panels-grey {
  background-color: var(--muted-foreground);
}

.panels-swatches input:checked {
  outline: 2px solid var(--foreground);
  outline-offset: -5px;
}`

// Without mastok the windows are drawn here: gesture-os only writes positions and `data-gos-*` attributes.
const coreCss = `${shared}

.panels-window {
  position: absolute;
  top: 0;
  left: 0;
  max-width: calc(100% - 16px);
  overflow: hidden;
  border: 1px solid var(--border);
  border-radius: 14px;
  background: var(--card);
  box-shadow: var(--glass-shadow);
}

.panels-window:not([data-gos-ready]) {
  visibility: hidden;
}

.panels-window:not([data-gos-visible]) {
  display: none;
}

.panels-window[data-gos-collapsed] .panels-content {
  display: none;
}

.panels-window[data-gos-animate]:not([data-gos-dragging]):not([data-gos-resizing]) {
  transition: transform 0.24s;
}

.panels-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-left: 12px;
  font-weight: 600;
  cursor: grab;
}

.panels-fold {
  border: 0;
  background: transparent;
  color: var(--muted-foreground);
}

.panels-content {
  padding: 4px 12px 10px;
  border-top: 1px solid var(--border);
}

@media (prefers-reduced-motion: reduce) {
  .panels-window[data-gos-animate] {
    transition: none;
  }
}`

const tryIt = [
  'Panels: drag a panel by its title bar to an edge of the canvas and it snaps there; fold it with the button, or a double tap on the bar.',
  'Panels: reload the page and the panels are where you left them.',
]

const brick: Brick = {
  id: 'panels',
  title: { en: 'Panels', fr: 'Panneaux' },
  summary: {
    en: 'Floating panels that are dragged, snap to the edges, fold and keep their place.',
    fr: 'Des panneaux flottants que l’on déplace, qui s’aimantent aux bords, se replient et gardent leur place.',
  },
  family: 'surfaces',
  module: 'panels',
  guide: 'panels.md',
  core: (): Contribution => ({
    files: [{ path: 'src/panels.ts', code: core, lang: 'ts' }],
    imports: ["import { startPanels } from './panels'"],
    start: ["const panelsZone = document.querySelector<HTMLElement>('#panels')", 'if (panelsZone) startPanels(panelsZone)'],
    markup,
    css: coreCss,
    tryIt,
  }),
  mastok: (): Contribution => ({
    files: [{ path: 'src/zones/PanelsZone.vue', code: vue, lang: 'vue' }],
    imports: ["import PanelsZone from './zones/PanelsZone.vue'"],
    markup: '<PanelsZone />',
    css: shared,
    tryIt,
  }),
}

export default brick
