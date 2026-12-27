import type { Brick, Contribution } from '../contract.ts'

const core = `import { attach, createGestures } from 'gesture-os'

export function startGestures(root: HTMLElement) {
  const stage = root.querySelector<HTMLElement>('.gestures-stage')
  const ring = root.querySelector<HTMLElement>('.gestures-ring')
  const menu = root.querySelector<HTMLElement>('.gestures-menu')
  const note = root.querySelector<HTMLElement>('.zone-note')
  if (!stage || !ring || !menu || !note) return

  // The core has no DOM: \`attach\` feeds it the element's pointers, and turns Escape into a cancelled end.
  const gestures = createGestures()
  attach(stage, gestures)

  const boxes = stage.querySelectorAll<HTMLElement>('.gestures-box')
  const homes = new Map(Array.from(boxes, (box) => [box, { x: box.offsetLeft, y: box.offsetTop }]))
  const boxOf = (target: unknown) => (target instanceof Element ? target.closest<HTMLElement>('.gestures-box') : null)
  const select = (box: HTMLElement | null) => boxes.forEach((b) => b.classList.toggle('selected', b === box))
  const move = (box: HTMLElement, x: number, y: number) => {
    box.style.left = \`\${Math.max(0, Math.min(x, stage.clientWidth - box.offsetWidth))}px\`
    box.style.top = \`\${Math.max(0, Math.min(y, stage.clientHeight - box.offsetHeight))}px\`
  }
  let inMenu: HTMLElement | null = null

  gestures.on('tap', (e) => {
    const box = boxOf(e.target)
    menu.hidden = true
    select(box)
    note.textContent = box ? \`Selected \${box.textContent}.\` : 'Selection cleared.'
    return true
  }, { id: 'gestures.select', label: 'Tap a box: select it' })

  // A long press released without moving.
  gestures.on('hold', (e) => {
    const box = boxOf(e.target)
    if (!box) return
    inMenu = box
    select(box)
    const area = stage.getBoundingClientRect()
    menu.hidden = false
    menu.style.left = \`\${Math.min(e.x - area.left, stage.clientWidth - menu.offsetWidth)}px\`
    menu.style.top = \`\${Math.min(e.y - area.top, stage.clientHeight - menu.offsetHeight)}px\`
    note.textContent = \`Menu of \${box.textContent}.\`
    return true
  }, { id: 'gestures.menu', label: 'Long press a box: its menu' })

  // Every frame while a press waits for its hold, then once with phase 'end'.
  gestures.on('holdProgress', (e) => {
    // The first 120 ms stay blank, so a quick tap does not flash a ring.
    ring.hidden = e.phase === 'end' || !boxOf(e.target) || (e.elapsed ?? 0) < 120
    const area = stage.getBoundingClientRect()
    ring.style.left = \`\${e.x0 - area.left}px\`
    ring.style.top = \`\${e.y0 - area.top}px\`
    ring.style.setProperty('--progress', String(e.progress ?? 0))
  })

  // A long press that then moves. Returning true at 'start' claims every move and the end.
  let drag: { box: HTMLElement; x: number; y: number } | null = null
  gestures.on('holdDrag', (e) => {
    if (e.phase === 'start') {
      const box = boxOf(e.target)
      if (!box) return false
      drag = { box, x: box.offsetLeft, y: box.offsetTop }
      menu.hidden = true
      select(box)
      box.classList.add('dragging')
    }
    if (!drag) return false
    move(drag.box, drag.x + e.dx, drag.y + e.dy)
    if (e.phase === 'end') {
      drag.box.classList.remove('dragging')
      if (e.cancelled) move(drag.box, drag.x, drag.y)
      note.textContent = e.cancelled ? \`\${drag.box.textContent} put back.\` : \`\${drag.box.textContent} moved.\`
      drag = null
    }
    return true
  }, { id: 'gestures.move', label: 'Hold a box, then drag: move it (Escape cancels)' })

  menu.querySelector('button')?.addEventListener('click', () => {
    const home = inMenu && homes.get(inMenu)
    if (inMenu && home) move(inMenu, home.x, home.y)
    menu.hidden = true
  })
}`

const vue = `<script setup lang="ts">
import { onMounted, onUnmounted, reactive, ref, useTemplateRef } from 'vue'
import { attach, createGestures } from 'gesture-os'

const boxes = reactive(
  [
    { name: 'One', x: 24, y: 24 },
    { name: 'Two', x: 170, y: 100 },
    { name: 'Three', x: 70, y: 190 },
  ].map((box) => ({ ...box, home: { x: box.x, y: box.y } })),
)
type Box = (typeof boxes)[number]

const stage = useTemplateRef<HTMLElement>('stage')
const menu = ref<{ box: Box; x: number; y: number } | null>(null)
const ring = ref<{ x: number; y: number; progress: number } | null>(null)
const selected = ref<Box | null>(null)
const dragged = ref<Box | null>(null)
const note = ref('Tap a box, hold it, or hold it and drag.')

const gestures = createGestures()
let detach = () => {}
// \`attach\` also turns Escape into a cancelled end.
onMounted(() => {
  if (stage.value) detach = attach(stage.value, gestures)
})
onUnmounted(() => {
  detach()
  gestures.destroy()
})

function boxOf(target: unknown): Box | null {
  const el = target instanceof Element ? target.closest('.gestures-box') : null
  // The boxes are drawn in the order of the list.
  const index = Array.from(stage.value?.querySelectorAll('.gestures-box') ?? []).findIndex((box) => box === el)
  return boxes[index] ?? null
}

/** A point of the window, from the stage's corner and kept inside it. */
function inStage(x: number, y: number, width = 0, height = 0) {
  const area = stage.value?.getBoundingClientRect()
  if (!area) return { x: 0, y: 0 }
  return { x: Math.min(x - area.left, area.width - width), y: Math.min(y - area.top, area.height - height) }
}

function move(box: Box, x: number, y: number) {
  const area = stage.value
  if (!area) return
  box.x = Math.max(0, Math.min(x, area.clientWidth - 96))
  box.y = Math.max(0, Math.min(y, area.clientHeight - 72))
}

gestures.on('tap', (e) => {
  const box = boxOf(e.target)
  menu.value = null
  selected.value = box
  note.value = box ? \`Selected \${box.name}.\` : 'Selection cleared.'
  return true
}, { id: 'gestures.select', label: 'Tap a box: select it' })

// A long press released without moving.
gestures.on('hold', (e) => {
  const box = boxOf(e.target)
  if (!box) return
  selected.value = box
  menu.value = { box, ...inStage(e.x, e.y, 130, 56) }
  note.value = \`Menu of \${box.name}.\`
  return true
}, { id: 'gestures.menu', label: 'Long press a box: its menu' })

// Every frame while a press waits for its hold, then once with phase 'end'.
gestures.on('holdProgress', (e) => {
  // The first 120 ms stay blank, so a quick tap does not flash a ring.
  const waiting = e.phase !== 'end' && boxOf(e.target) && (e.elapsed ?? 0) >= 120
  ring.value = waiting ? { ...inStage(e.x0, e.y0), progress: e.progress ?? 0 } : null
})

// A long press that then moves. Returning true at 'start' claims every move and the end.
let drag: { box: Box; x: number; y: number } | null = null
gestures.on('holdDrag', (e) => {
  if (e.phase === 'start') {
    const box = boxOf(e.target)
    if (!box) return false
    drag = { box, x: box.x, y: box.y }
    menu.value = null
    selected.value = dragged.value = box
  }
  if (!drag) return false
  move(drag.box, drag.x + e.dx, drag.y + e.dy)
  if (e.phase === 'end') {
    if (e.cancelled) move(drag.box, drag.x, drag.y)
    note.value = e.cancelled ? \`\${drag.box.name} put back.\` : \`\${drag.box.name} moved.\`
    drag = dragged.value = null
  }
  return true
}, { id: 'gestures.move', label: 'Hold a box, then drag: move it (Escape cancels)' })

function putBack() {
  if (menu.value) move(menu.value.box, menu.value.box.home.x, menu.value.box.home.y)
  menu.value = null
}
</script>

<template>
  <section class="zone" id="gestures">
    <h2>Gestures</h2>
    <div class="zone-body">
      <div ref="stage" class="gestures-stage">
        <div
          v-for="box in boxes"
          :key="box.name"
          class="gestures-box"
          :class="{ selected: selected === box, dragging: dragged === box }"
          :style="{ left: \`\${box.x}px\`, top: \`\${box.y}px\` }"
        >
          {{ box.name }}
        </div>
        <div v-if="ring" class="gestures-ring" :style="{ left: \`\${ring.x}px\`, top: \`\${ring.y}px\`, '--progress': ring.progress }" />
      </div>
      <div v-if="menu" class="gestures-menu" :style="{ left: \`\${menu.x}px\`, top: \`\${menu.y}px\` }">
        <button type="button" @click="putBack">Put back</button>
      </div>
    </div>
    <p class="zone-note" role="status">{{ note }}</p>
  </section>
</template>`

// touch-action and user-select: without them the browser scrolls or selects text before the gesture is read.
const css = `.gestures-stage {
  position: absolute;
  inset: 0;
  overflow: hidden;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
}

.gestures-box {
  position: absolute;
  display: grid;
  place-items: center;
  width: 96px;
  height: 72px;
  border-radius: 12px;
  background: var(--primary);
  color: var(--primary-foreground);
  cursor: grab;
}

.gestures-box.selected {
  outline: 3px solid var(--foreground);
  outline-offset: 2px;
}

.gestures-box.dragging {
  cursor: grabbing;
  box-shadow: var(--glass-shadow);
}

.gestures-ring {
  position: absolute;
  width: 56px;
  height: 56px;
  margin: -28px;
  border-radius: 50%;
  background: conic-gradient(var(--foreground) calc(var(--progress) * 1turn), var(--border) 0);
  mask: radial-gradient(farthest-side, transparent calc(100% - 5px), black 0);
  pointer-events: none;
}

.gestures-menu {
  position: absolute;
  padding: 6px;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: var(--popover);
  box-shadow: var(--glass-shadow);
}

.gestures-menu[hidden],
.gestures-ring[hidden] {
  display: none;
}

.gestures-menu button {
  padding: 0 14px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--popover-foreground);
}`

const markup = `<section class="zone" id="gestures">
  <h2>Gestures</h2>
  <div class="zone-body">
    <div class="gestures-stage">
      <div class="gestures-box" style="left: 24px; top: 24px">One</div>
      <div class="gestures-box" style="left: 170px; top: 100px">Two</div>
      <div class="gestures-box" style="left: 70px; top: 190px">Three</div>
      <div class="gestures-ring" hidden></div>
    </div>
    <div class="gestures-menu" hidden>
      <button type="button">Put back</button>
    </div>
  </div>
  <p class="zone-note" role="status">Tap a box, hold it, or hold it and drag.</p>
</section>`

const tryIt = [
  'Gestures: tap a box to select it; hold it and let go for its menu.',
  'Gestures: hold a box until the ring is full, then drag it; Escape during the move puts it back.',
]

const brick: Brick = {
  id: 'gestures',
  title: { en: 'Gestures', fr: 'Gestes' },
  summary: {
    en: 'Tap, long press and hold-and-drag on boxes, with Escape to cancel.',
    fr: 'Toucher, appui long et glisser après appui sur des boîtes, Échap pour annuler.',
  },
  family: 'input',
  module: 'core',
  guide: 'gestures.md',
  preset: true,
  core: (): Contribution => ({
    files: [{ path: 'src/gestures.ts', code: core, lang: 'ts' }],
    imports: ["import { startGestures } from './gestures'"],
    start: ["const gesturesZone = document.querySelector<HTMLElement>('#gestures')", 'if (gesturesZone) startGestures(gesturesZone)'],
    markup,
    css,
    tryIt,
  }),
  mastok: (): Contribution => ({
    files: [{ path: 'src/zones/GesturesZone.vue', code: vue, lang: 'vue' }],
    imports: ["import GesturesZone from './zones/GesturesZone.vue'"],
    markup: '<GesturesZone />',
    css,
    tryIt,
  }),
}

export default brick
