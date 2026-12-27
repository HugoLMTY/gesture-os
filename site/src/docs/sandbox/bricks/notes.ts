import type { Brick, Contribution } from '../contract.ts'

const core = `import { createNotes, NOTE_LIMITS, type Note } from 'gesture-os/handoff'
import { screenName } from './link'
import { handoff } from './screen-handoff'

export function startNotes(root: HTMLElement) {
  const board = root.querySelector<HTMLElement>('.notes-board')
  const add = root.querySelector<HTMLButtonElement>('.notes-new')
  const status = root.querySelector<HTMLElement>('.zone-note')
  if (!board || !add || !status) return

  // One list per tab, kept through a reload: two tabs are two screens.
  const stored = sessionStorage.getItem('notes')
  // The app's own handoff: a second one on the same transport would not work.
  const notes = createNotes({
    handoff,
    name: screenName,
    store: {
      load: () => JSON.parse(sessionStorage.getItem('notes') ?? 'null'),
      save: (data) => sessionStorage.setItem('notes', JSON.stringify(data)),
    },
  })
  const cards = new Map<string, HTMLElement>()
  let front = 0

  function button(text: string, label: string, run: () => void) {
    const element = document.createElement('button')
    element.type = 'button'
    element.textContent = text
    element.setAttribute('aria-label', label)
    element.addEventListener('click', run)
    return element
  }

  async function send(id: string, to: string, name: string) {
    const [result] = await notes.send(id, to)
    if (!status || !result) return
    if (!result.ok) status.textContent = \`Not sent: \${result.code ?? result.reason}.\`
    else status.textContent = result.mode === 'copy' ? \`A copy is on \${name}’s screen.\` : \`Sent to \${name}.\`
  }

  function makeCard(id: string) {
    const card = document.createElement('article')
    card.className = 'notes-note'
    const bar = document.createElement('header')
    const from = document.createElement('span')
    const pin = button('Pin', 'Pin', () => (notes.get(id)?.pinned ? notes.unpin(id) : notes.pin(id)))
    bar.append(from, pin, button('×', 'Close', () => notes.close(id)))
    const text = document.createElement('textarea')
    text.setAttribute('aria-label', 'Text of the note')
    text.maxLength = NOTE_LIMITS.text
    text.addEventListener('input', () => notes.edit(id, { text: text.value }))
    const foot = document.createElement('footer')
    card.append(bar, text, foot)
    card.addEventListener('pointerdown', () => (card.style.zIndex = String(++front)))
    drag(bar, card, id)
    board?.append(card)
    cards.set(id, card)
    return card
  }

  // The header moves the note, inside the board; a pinned one does not move.
  function drag(bar: HTMLElement, card: HTMLElement, id: string) {
    let grab: { x: number; y: number } | null = null
    bar.addEventListener('pointerdown', (event) => {
      if (event.target instanceof HTMLButtonElement || notes.get(id)?.pinned) return
      grab = { x: event.clientX - card.offsetLeft, y: event.clientY - card.offsetTop }
      bar.setPointerCapture(event.pointerId)
    })
    bar.addEventListener('pointermove', (event) => {
      if (!grab || !board) return
      const x = (event.clientX - grab.x) / board.clientWidth
      const y = (event.clientY - grab.y) / board.clientHeight
      notes.move(id, { x, y })
    })
    bar.addEventListener('lostpointercapture', () => (grab = null))
  }

  function drawCard(note: Note) {
    const card = cards.get(note.id) ?? makeCard(note.id)
    card.style.setProperty('--x', String(note.at.x))
    card.style.setProperty('--y', String(note.at.y))
    card.classList.toggle('pinned', note.pinned)
    const [from, pin] = card.querySelectorAll<HTMLElement>('header > *')
    if (from) from.textContent = note.from ? \`From \${note.from.name}\` : 'Note'
    if (pin) pin.textContent = note.pinned ? 'Unpin' : 'Pin'
    const text = card.querySelector('textarea')
    if (text && text.value !== note.text) text.value = note.text
    const screens = notes.targets().map((t) => button(\`To \${t.name}\`, \`Send to \${t.name}\`, () => void send(note.id, t.id, t.name)))
    if (screens.length === 0) {
      const empty = document.createElement('span')
      empty.className = 'empty'
      empty.textContent = 'No other screen yet'
      card.querySelector('footer')?.replaceChildren(empty)
    } else card.querySelector('footer')?.replaceChildren(...screens)
  }

  function draw() {
    const list = notes.list()
    for (const [id, card] of cards) {
      if (list.some((n) => n.id === id)) continue
      card.remove()
      cards.delete(id)
    }
    list.forEach(drawCard)
  }

  notes.on('change', draw)
  notes.on('received', ({ from }) => (status.textContent = \`A note came from \${from.name}.\`))
  notes.on('refused', ({ from, reason }) => (status.textContent = \`A note from \${from.name} was not taken: \${reason}.\`))
  // The screens a note can go to.
  handoff.on('targets', draw)
  add.addEventListener('click', () => {
    const note = notes.create()
    if (note) cards.get(note.id)?.querySelector('textarea')?.focus()
    else status.textContent = \`\${NOTE_LIMITS.notes} notes at most.\`
  })
  draw()
  if (stored === null) notes.create({ text: \`\${screenName} brings the oat milk on Saturday\`, at: { x: 0.05, y: 0.08 } })
}`

const vue = `<script setup lang="ts">
import { onUnmounted, ref, useTemplateRef } from 'vue'
import { createNotes } from 'gesture-os/handoff'
import { MNoteButton, MNotes, notesLocalStore } from 'mastok/notes'
import { screenName } from '../link'
import { handoff } from '../screen-handoff'

const store = notesLocalStore({ key: 'sandbox.notes' })
// The app's own handoff: a second one on the same transport would not work.
const notes = createNotes({ handoff, name: screenName, store })
onUnmounted(() => {
  notes.destroy()
  store.destroy()
})

const status = ref('Write a note, then send it to another tab.')
notes.on('received', ({ from }) => (status.value = \`A note came from \${from.name}.\`))

// Takes back the notes of closed tabs, then writes a first one if this tab has none yet.
void store.adopt(notes).then(() => {
  if (sessionStorage.getItem('notes-seeded')) return
  sessionStorage.setItem('notes-seeded', '1')
  if (notes.list().length === 0) notes.create({ text: \`\${screenName} brings the oat milk on Saturday\`, at: { x: 0.05, y: 0.08 } })
})

const board = useTemplateRef<HTMLElement>('board')
const layer = useTemplateRef<InstanceType<typeof MNotes>>('layer')
</script>

<template>
  <section class="zone" id="notes">
    <h2>Sticky notes</h2>
    <div ref="board" class="zone-body notes-board">
      <!-- drawn inside the board, not over the window -->
      <MNotes ref="layer" :notes="notes" :handoff="handoff" :host="board" />
      <div class="notes-add">
        <MNoteButton :notes="notes" @note="(n) => layer?.focus(n.id)" />
      </div>
    </div>
    <p class="zone-note" role="status">{{ status }}</p>
  </section>
</template>`

const coreCss = `.notes-board {
  overflow: hidden;
}

.notes-note {
  position: absolute;
  left: clamp(0px, calc(var(--x) * 100%), calc(100% - 210px));
  top: clamp(0px, calc(var(--y) * 100%), calc(100% - 200px));
  display: flex;
  flex-direction: column;
  width: 210px;
  height: 200px;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: var(--muted);
  box-shadow: var(--glass-shadow);
}

.notes-note header {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 0 2px 0 10px;
  cursor: grab;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
}

.notes-note.pinned header {
  cursor: default;
}

.notes-note header span {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  font-size: 12px;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.notes-note button {
  padding: 0 8px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--foreground);
  font-size: 13px;
  white-space: nowrap;
}

.notes-note textarea {
  flex: 1;
  min-height: 0;
  padding: 4px 10px;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  resize: none;
}

.notes-note footer {
  display: flex;
  align-items: center;
  overflow-x: auto;
  min-height: 46px;
  padding: 0 4px;
  border-top: 1px solid var(--border);
}

.notes-note footer .empty {
  padding: 0 6px;
  font-size: 13px;
}

.notes-new {
  position: absolute;
  right: 12px;
  bottom: 12px;
  z-index: 1000;
  padding: 0 14px;
  border: 0;
  border-radius: 22px;
  background: var(--primary);
  color: var(--primary-foreground);
}`

const mastokCss = `.notes-board {
  overflow: hidden;
}

.notes-add {
  position: absolute;
  right: 12px;
  bottom: 12px;
}`

const markup = `<section class="zone" id="notes">
  <h2>Sticky notes</h2>
  <div class="zone-body notes-board">
    <button type="button" class="notes-new">New note</button>
  </div>
  <p class="zone-note" role="status">Write a note, then send it to another tab.</p>
</section>`

const tryIt = [
  'Sticky notes: open the page in two tabs; write a note and send it: it leaves this tab and shows in the other.',
  'Sticky notes: drag a note by its header; pin it and it stays put, and sending it then sends a copy.',
]

const brick: Brick = {
  id: 'notes',
  title: { en: 'Sticky notes', fr: 'Notes adhésives' },
  summary: {
    en: 'Write notes, pin them and send them to another screen.',
    fr: 'Écrire des notes, les épingler et les envoyer à un autre écran.',
  },
  family: 'screens',
  module: 'handoff',
  guide: 'handoff.md#notes',
  needs: ['handoff'],
  core: (): Contribution => ({
    files: [{ path: 'src/notes.ts', code: core, lang: 'ts' }],
    imports: ["import { startNotes } from './notes'"],
    start: ["const notesZone = document.querySelector<HTMLElement>('#notes')", 'if (notesZone) startNotes(notesZone)'],
    markup,
    css: coreCss,
    tryIt,
  }),
  mastok: (): Contribution => ({
    files: [{ path: 'src/zones/NotesZone.vue', code: vue, lang: 'vue' }],
    imports: ["import NotesZone from './zones/NotesZone.vue'"],
    markup: '<NotesZone />',
    css: mastokCss,
    tryIt,
  }),
}

export default brick
