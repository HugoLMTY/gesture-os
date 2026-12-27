import type { Brick, Contribution } from '../contract.ts'

const core = `import { createPresence, type Cursor } from 'gesture-os/presence'
import { screenName, transport } from './link'

export function startPresence(root: HTMLElement) {
  const board = root.querySelector<HTMLElement>('.presence-board')
  const people = root.querySelector<HTMLElement>('.presence-people')
  if (!board || !people) return

  // Nobody runs this session: no owner (so no badge on anyone), and everyone may do everything.
  const presence = createPresence({ transport, session: 'sandbox', name: screenName, owner: false, guestRole: 'full' })
  const cursors = new Map<string, HTMLElement>()

  function drawPeople() {
    const here = presence.participants()
    people?.replaceChildren(
      ...here.map((p) => {
        const item = document.createElement('li')
        item.textContent = p.self ? \`\${p.name} (you)\` : p.name
        item.style.setProperty('--colour', p.color)
        return item
      }),
    )
    for (const [id, mark] of cursors) {
      if (here.some((p) => p.id === id)) continue
      mark.remove()
      cursors.delete(id)
    }
  }

  function drawCursor(id: string, cursor: Cursor | null) {
    const person = presence.get(id)
    let mark = cursors.get(id)
    if (!cursor || !person) {
      mark?.remove()
      cursors.delete(id)
      return
    }
    if (!mark) {
      mark = document.createElement('span')
      mark.className = 'presence-cursor'
      cursors.set(id, mark)
      board?.append(mark)
    }
    mark.textContent = person.name
    mark.style.setProperty('--colour', person.color)
    mark.style.left = \`\${cursor.x * 100}%\`
    mark.style.top = \`\${cursor.y * 100}%\`
  }

  presence.on('participants', drawPeople)
  presence.on('cursor', ({ id, cursor }) => drawCursor(id, cursor))
  drawPeople()

  // Published as 0..1 of the board, so it lands at the same place on a screen of another size.
  board.addEventListener('pointermove', (event) => {
    const box = board.getBoundingClientRect()
    presence.cursor({ x: (event.clientX - box.left) / box.width, y: (event.clientY - box.top) / box.height })
  })
  board.addEventListener('pointerleave', () => presence.cursor(null))
}`

const vue = `<script setup lang="ts">
import { onUnmounted, useTemplateRef } from 'vue'
import { createPresence } from 'gesture-os/presence'
import { MPresence, MPresenceAvatars, usePresencePointer } from 'mastok/presence'
import { screenName, transport } from '../link'

// Nobody runs this session: no owner (so no badge on anyone), and everyone may do everything.
const presence = createPresence({ transport, session: 'sandbox', name: screenName, owner: false, guestRole: 'full' })
// The transport is shared with other blocks: only the presence is closed here.
onUnmounted(() => presence.destroy())

const board = useTemplateRef<HTMLElement>('board')
usePresencePointer(presence, board)
</script>

<template>
  <section class="zone" id="presence">
    <h2>Presence</h2>
    <div class="presence-bar">
      <MPresenceAvatars :presence="presence" />
      <span>You are {{ screenName }}</span>
    </div>
    <div ref="board" class="zone-body presence-board">
      <MPresence :presence="presence" />
    </div>
    <p class="zone-note">Open this page in a second tab, then move the pointer here.</p>
  </section>
</template>`

const board = `.presence-board {
  overflow: hidden;
  touch-action: none;
}`

const coreCss = `${board}

.presence-people {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 14px;
  min-height: 44px;
  margin: 0;
  padding: 10px 16px;
  list-style: none;
}

.presence-people li::before {
  content: '';
  display: inline-block;
  width: 10px;
  height: 10px;
  margin-right: 6px;
  border-radius: 50%;
  background: var(--colour);
}

.presence-cursor {
  position: absolute;
  padding-left: 14px;
  font-size: 13px;
  white-space: nowrap;
  pointer-events: none;
}

.presence-cursor::before {
  content: '';
  position: absolute;
  top: -5px;
  left: -5px;
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: var(--colour);
}`

const mastokCss = `${board}

.presence-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  min-height: 60px;
  padding: 8px 16px;
}`

const markup = `<section class="zone" id="presence">
  <h2>Presence</h2>
  <ul class="presence-people" aria-label="Who is here"></ul>
  <div class="zone-body presence-board"></div>
  <p class="zone-note">Open this page in a second tab, then move the pointer here.</p>
</section>`

const tryIt = ['Presence: open the page in two tabs and move the pointer over the board; the other tab shows it with your screen’s name.']

const brick: Brick = {
  id: 'presence',
  title: { en: 'Presence', fr: 'Présence' },
  summary: {
    en: 'See who is there and where their pointer is, on a shared board.',
    fr: 'Voir qui est là et où est son pointeur, sur un tableau partagé.',
  },
  family: 'screens',
  module: 'presence',
  guide: 'presence.md',
  needs: ['link'],
  core: (): Contribution => ({
    files: [{ path: 'src/presence.ts', code: core, lang: 'ts' }],
    imports: ["import { startPresence } from './presence'"],
    start: ["const presenceZone = document.querySelector<HTMLElement>('#presence')", 'if (presenceZone) startPresence(presenceZone)'],
    markup,
    css: coreCss,
    tryIt,
  }),
  mastok: (): Contribution => ({
    files: [{ path: 'src/zones/PresenceZone.vue', code: vue, lang: 'vue' }],
    imports: ["import PresenceZone from './zones/PresenceZone.vue'"],
    markup: '<PresenceZone />',
    css: mastokCss,
    tryIt,
  }),
}

export default brick
