import type { Brick, Contribution } from '../contract.ts'

const COLUMNS = [
  { name: 'To do', cards: ['Paint the fence', 'Order seeds', 'Fix the bike light'] },
  { name: 'Doing', cards: ['Plan the trip'] },
  { name: 'Done', cards: ['Water the plants'] },
]

const HINT = 'Drag a card to another column, or use its ⋯ button.'

const core = `import { createDrag } from 'gesture-os/drag'

export function startDrag(root: HTMLElement) {
  const board = root.querySelector<HTMLElement>('.drag-board')
  const note = root.querySelector<HTMLElement>('.zone-note')
  if (!board || !note) return

  const columns = Array.from(board.querySelectorAll<HTMLElement>('.drag-column'))
  const nameOf = (card: HTMLElement) => card.querySelector('span')?.textContent ?? ''

  /** Before the first card whose middle is below \`y\`, else at the end. */
  function place(card: HTMLElement, column: HTMLElement, y = Infinity) {
    const list = column.querySelector('ul')
    if (!list || !note) return
    const next = Array.from(list.children).find((other) => {
      const box = other.getBoundingClientRect()
      return other !== card && y < box.top + box.height / 2
    })
    list.insertBefore(card, next ?? null)
    const at = Array.from(list.children).indexOf(card) + 1
    note.textContent = \`Dropped “\${nameOf(card)}” in \${column.dataset.name}, at place \${at}.\`
  }

  // A mouse drags as soon as it moves; a finger holds first, so a column still scrolls. Nothing moves unless you move it.
  createDrag(board, {
    target: '.drag-column',
    ghostScale: 1,
    onDrop: ({ source, target, y }) => place(source, target, y),
    onCancel: ({ source }) => (note.textContent = \`“\${nameOf(source)}” stays where it was.\`),
  })

  // The same move without dragging, for a keyboard or a screen reader. A press on a button starts no drag.
  board.addEventListener('click', (event) => {
    const card = event.target instanceof Element ? event.target.closest('.drag-move')?.closest<HTMLElement>('.drag-card') : null
    if (!card) return
    const dialog = document.createElement('dialog')
    dialog.className = 'drag-dialog'
    const title = document.createElement('p')
    title.textContent = \`Move “\${nameOf(card)}” to\`
    dialog.append(title)
    for (const column of columns) {
      const choice = document.createElement('button')
      choice.type = 'button'
      choice.textContent = column.dataset.name ?? ''
      choice.disabled = column.contains(card)
      choice.addEventListener('click', () => {
        place(card, column)
        dialog.close()
      })
      dialog.append(choice)
    }
    // Escape closes it too.
    dialog.addEventListener('close', () => dialog.remove())
    document.body.append(dialog)
    dialog.showModal()
  })
}`

const vue = `<script setup lang="ts">
import { reactive, ref } from 'vue'
import { MDrag, MMoveSheet, vDragSource, vDropTarget, type MDragEvent, type MoveDestination } from 'mastok/drag'

const columns = reactive([
${COLUMNS.map((c) => `  { name: '${c.name}', cards: [${c.cards.map((card) => `'${card}'`).join(', ')}] },`).join('\n')}
])
const destinations: MoveDestination[] = columns.map((column) => ({ id: column.name, label: column.name, depth: 0 }))

const note = ref('${HINT}')
const moving = ref('')
const open = ref(false)

const columnOf = (card: string) => columns.find((column) => column.cards.includes(card))

function place(card: string, name: string, at = Infinity) {
  const target = columns.find((column) => column.name === name)
  const from = columnOf(card)
  if (!target || !from) return
  from.cards.splice(from.cards.indexOf(card), 1)
  target.cards.splice(at, 0, card)
  note.value = \`Dropped “\${card}” in \${name}, at place \${target.cards.indexOf(card) + 1}.\`
}

/** \`source\` and \`target\` are what the directives were given. The card goes before the first one below the pointer. */
function drop(e: MDragEvent) {
  const others = Array.from(e.targetEl?.querySelectorAll('.drag-card') ?? []).filter((card) => card !== e.sourceEl)
  const at = others.findIndex((card) => {
    const box = card.getBoundingClientRect()
    return e.y < box.top + box.height / 2
  })
  place(String(e.source), String(e.target), at < 0 ? others.length : at)
}

// The same move without dragging, for a keyboard or a screen reader.
function ask(card: string) {
  moving.value = card
  open.value = true
}
</script>

<template>
  <section class="zone" id="drag">
    <h2>Drag and drop</h2>
    <!-- A mouse drags as soon as it moves; a finger holds first, so a column still scrolls. -->
    <MDrag
      class="zone-body drag-board"
      :ghost-scale="1"
      @drop="drop"
      @cancel="(e) => (note = \`“\${String(e.source)}” stays where it was.\`)"
    >
      <div v-for="column in columns" :key="column.name" v-drop-target="column.name" class="drag-column">
        <h3>{{ column.name }}</h3>
        <ul>
          <li v-for="card in column.cards" :key="card" v-drag-source="card" class="drag-card">
            <span>{{ card }}</span>
            <!-- A press on a button starts no drag. -->
            <button type="button" class="drag-move" :aria-label="\`Move \${card} to…\`" @click="ask(card)">⋯</button>
          </li>
        </ul>
      </div>
    </MDrag>
    <p class="zone-note" role="status">{{ note }}</p>
    <MMoveSheet
      v-model:open="open"
      :destinations="destinations"
      :item="moving"
      :current="columnOf(moving)?.name"
      @move="(to) => place(moving, to.id)"
    />
  </section>
</template>`

const css = `.drag-board {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
  padding: 8px;
}

.drag-column {
  min-height: 0;
  overflow: auto;
  padding: 6px;
  border-radius: 12px;
  background: var(--muted);
}

.drag-column h3 {
  margin: 0 0 6px;
  color: var(--muted-foreground);
  font-size: 13px;
}

.drag-column ul {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}

/* Not scoped to its column: the copy under the pointer lives in <body>. */
.drag-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 2px;
  min-height: 48px;
  padding: 2px 2px 2px 8px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--card);
  color: var(--card-foreground);
  font-size: 13px;
  line-height: 1.3;
  list-style: none;
  cursor: grab;
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
}

.drag-move {
  flex: none;
  padding: 0;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--muted-foreground);
}`

// MDrag brings the states of a drag; without mastok the library ships no CSS.
const states = `[data-gos-dragging] {
  opacity: 0.35;
}

.drag-column[data-gos-over] {
  outline: 2px solid var(--primary);
  outline-offset: -2px;
}

[data-gos-ghost] {
  box-shadow: var(--glass-shadow);
}

[data-gos-drag-active],
[data-gos-drag-active] * {
  cursor: grabbing !important;
  user-select: none !important;
}

.drag-dialog {
  min-width: 240px;
  border: 1px solid var(--border);
  border-radius: 16px;
  background: var(--popover);
  color: var(--popover-foreground);
}

.drag-dialog p {
  margin: 0 0 10px;
}

.drag-dialog button {
  display: block;
  width: 100%;
  min-height: 44px;
  margin-top: 6px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--muted);
  color: var(--foreground);
  font: inherit;
  cursor: pointer;
}

.drag-dialog button:disabled {
  opacity: 0.5;
  cursor: default;
}`

const markup = `<section class="zone" id="drag">
  <h2>Drag and drop</h2>
  <div class="zone-body drag-board">
${COLUMNS.map(
  (column) => `    <div class="drag-column" data-gos-drop data-name="${column.name}">
      <h3>${column.name}</h3>
      <ul>
${column.cards
  .map(
    (card) => `        <li class="drag-card" data-gos-drag>
          <span>${card}</span>
          <button type="button" class="drag-move" aria-label="Move ${card} to…">⋯</button>
        </li>`,
  )
  .join('\n')}
      </ul>
    </div>`,
).join('\n')}
  </div>
  <p class="zone-note" role="status">${HINT}</p>
</section>`

const tryIt = ['Drag and drop: drag a card to another column or between two cards (with a finger, hold it first); ⋯ moves it without dragging.']

const brick: Brick = {
  id: 'drag',
  title: { en: 'Drag and drop', fr: 'Glisser-déposer' },
  summary: {
    en: 'Move cards between lists with a mouse, a finger or a pen, or without dragging.',
    fr: 'Déplacer des cartes d’une liste à l’autre à la souris, au doigt ou au stylet, ou sans les faire glisser.',
  },
  family: 'input',
  module: 'drag',
  guide: 'drag.md',
  core: (): Contribution => ({
    files: [{ path: 'src/drag.ts', code: core, lang: 'ts' }],
    imports: ["import { startDrag } from './drag'"],
    start: ["const dragZone = document.querySelector<HTMLElement>('#drag')", 'if (dragZone) startDrag(dragZone)'],
    markup,
    css: `${css}\n\n${states}`,
    tryIt,
  }),
  mastok: (): Contribution => ({
    files: [{ path: 'src/zones/DragZone.vue', code: vue, lang: 'vue' }],
    imports: ["import DragZone from './zones/DragZone.vue'"],
    markup: '<DragZone />',
    css,
    tryIt,
  }),
}

export default brick
