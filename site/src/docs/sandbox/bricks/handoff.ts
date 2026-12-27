import type { Brick, Contribution, ProjectFile } from '../contract.ts'

// Its own module: the sticky notes travel on this handoff too, and a transport takes only one.
const shared: ProjectFile = {
  path: 'src/screen-handoff.ts',
  lang: 'ts',
  code: `import { createHandoff } from 'gesture-os/handoff'
import { transport } from './link'

/** The one handoff on the transport: every block that sends something to another screen registers on it. */
export const handoff = createHandoff({ transport })`,
}

// The view and the check of what arrives, the same in both flavours.
const list = `interface PackingList {
  title: string
  items: { name: string; done: boolean }[]
}

// Named after this screen, so that one that arrives from another shows at once.
const newList = (): PackingList => ({
  title: \`\${screenName}’s weekend bag\`,
  items: ['Tent', 'Headlamp', 'Coffee', 'Rain jacket'].map((name) => ({ name, done: false })),
})

/** What comes from another screen is checked: throwing refuses it, and the sender keeps its list. */
function readList(content: unknown): PackingList {
  const list = content as Partial<PackingList> | null
  if (!list || typeof list.title !== 'string' || !Array.isArray(list.items)) throw new Error('Not a packing list')
  return { title: list.title, items: list.items.map((i) => ({ name: String(i.name), done: i.done === true })) }
}`

const core = `import { screenName } from './link'
import { handoff } from './screen-handoff'

const KIND = 'packing-list'

${list}

export function startHandoff(root: HTMLElement) {
  const view = root.querySelector<HTMLElement>('.handoff-view')
  const screens = root.querySelector<HTMLElement>('.handoff-screens')
  const note = root.querySelector<HTMLElement>('.zone-note')
  if (!view || !screens || !note) return

  // Null once moved away: there is nothing to send until a list comes back or a new one is made.
  let list: PackingList | null = newList()
  let movedTo = ''

  function drawList() {
    if (!view) return
    if (!list) {
      const gone = document.createElement('p')
      gone.className = 'handoff-gone'
      gone.textContent = \`The list is on \${movedTo}’s screen now.\`
      view.replaceChildren(gone, button('Start a new list', 'Start a new list', () => {
        list = newList()
        draw()
      }))
      return
    }
    const current = list
    const title = document.createElement('input')
    title.className = 'handoff-title'
    title.setAttribute('aria-label', 'Title of the list')
    title.value = current.title
    title.addEventListener('input', () => (current.title = title.value))
    const items = document.createElement('ul')
    items.className = 'handoff-items'
    items.append(
      ...current.items.map((item) => {
        const li = document.createElement('li')
        const label = document.createElement('label')
        label.className = 'handoff-item'
        const box = document.createElement('input')
        box.type = 'checkbox'
        box.checked = item.done
        box.addEventListener('change', () => (item.done = box.checked))
        label.append(box, item.name)
        li.append(label)
        return li
      }),
    )
    view.replaceChildren(title, items)
  }

  function button(text: string, label: string, run: () => void) {
    const element = document.createElement('button')
    element.type = 'button'
    element.textContent = text
    element.setAttribute('aria-label', label)
    element.addEventListener('click', run)
    return element
  }

  async function send(id: string, name: string, mode: 'move' | 'copy') {
    const result = await handoff.send(id, { mode })
    if (!note) return
    if (!result.ok) note.textContent = \`Not sent: \${result.reason}.\`
    else note.textContent = mode === 'move' ? \`Sent to \${name}.\` : \`A copy is on \${name}’s screen.\`
  }

  function drawScreens() {
    if (!screens) return
    // Nothing to send once the list has left.
    screens.hidden = !list
    if (!list) return
    const targets = handoff.targets(view ?? undefined)
    if (targets.length === 0) {
      const empty = document.createElement('p')
      empty.className = 'empty'
      empty.textContent = 'Open this page in a second tab to send the list there.'
      screens.replaceChildren(empty)
      return
    }
    screens.replaceChildren(
      ...targets.map((target) => {
        const row = document.createElement('div')
        row.className = 'handoff-screen'
        const name = document.createElement('span')
        name.textContent = target.name
        row.append(
          name,
          button('Send', \`Send to \${target.name}\`, () => void send(target.id, target.name, 'move')),
          button('Copy', \`Copy to \${target.name}\`, () => void send(target.id, target.name, 'copy')),
        )
        return row
      }),
    )
  }

  const draw = () => {
    drawList()
    drawScreens()
  }

  // The view: how it leaves this screen and how it arrives on another one.
  handoff.register(view, {
    kind: KIND,
    serialize: () => list,
    hydrate: (content) => {
      list = readList(content)
      draw()
    },
    // After a move, once the other screen has it.
    close: ({ target }) => {
      list = null
      movedTo = target.name
      draw()
    },
  })
  handoff.on('targets', drawScreens)
  // Other blocks send their own things on the same handoff.
  handoff.on('received', (e) => {
    if (e.kind === KIND) note.textContent = \`Received the list from \${e.peer.name}.\`
  })
  note.textContent = \`This screen is \${screenName}. Tick a few lines, then send the list.\`
  draw()
}`

const vue = `<script setup lang="ts">
import { onMounted, onUnmounted, ref, useTemplateRef } from 'vue'
import { MHandoff, MHandoffBar, useHandoffTargets } from 'mastok/handoff'
import { screenName } from '../link'
import { handoff } from '../screen-handoff'

const KIND = 'packing-list'

${list}

// Null once moved away: there is nothing to send until a list comes back or a new one is made.
const packing = ref<PackingList | null>(newList())
const movedTo = ref('')
const note = ref(\`This screen is \${screenName}. Tick a few lines, then send the list.\`)
const { targets } = useHandoffTargets(handoff)

const view = useTemplateRef<HTMLElement>('view')
let unregister = () => {}
onMounted(() => {
  if (!view.value) return
  unregister = handoff.register(view.value, {
    kind: KIND,
    serialize: () => packing.value,
    hydrate: (content) => {
      packing.value = readList(content)
    },
    // After a move, once the other screen has it.
    close: ({ target }) => {
      packing.value = null
      movedTo.value = target.name
      note.value = \`Sent to \${target.name}.\`
    },
  })
})
// Other blocks send their own things on the same handoff.
const off = handoff.on('received', (e) => {
  if (e.kind === KIND) note.value = \`Received the list from \${e.peer.name}.\`
})
// The handoff itself is shared: only this view and listener are taken back.
onUnmounted(() => {
  unregister()
  off()
})
</script>

<template>
  <section class="zone" id="handoff">
    <h2>Handoff</h2>
    <div class="zone-body handoff-body">
      <!-- no band: the bar below holds the screens; the notices show at the bottom -->
      <MHandoff :handoff="handoff" :band="false" placement="top">
        <div ref="view" class="handoff-view">
          <template v-if="packing">
            <input v-model="packing.title" class="handoff-title" aria-label="Title of the list" />
            <ul class="handoff-items">
              <li v-for="item in packing.items" :key="item.name">
                <label class="handoff-item"><input v-model="item.done" type="checkbox" />{{ item.name }}</label>
              </li>
            </ul>
          </template>
          <template v-else>
            <p class="handoff-gone">The list is on {{ movedTo }}’s screen now.</p>
            <button type="button" @click="packing = newList()">Start a new list</button>
          </template>
        </div>
        <div v-if="packing" class="handoff-dock">
          <p v-if="targets.length === 0" class="empty">Open this page in a second tab to send the list there.</p>
          <p v-else class="empty">Send or copy with this handle:</p>
          <MHandoffBar expand="left" />
        </div>
      </MHandoff>
    </div>
    <p class="zone-note" role="status">{{ note }}</p>
  </section>
</template>`

const view = `.handoff-body {
  display: flex;
  flex-direction: column;
}

.handoff-view {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 10px 16px;
}

.handoff-title {
  width: 100%;
  min-height: 44px;
  padding: 0 10px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--background);
  color: var(--foreground);
  font: inherit;
  font-weight: 600;
}

.handoff-items {
  margin: 4px 0 0;
  padding: 0;
  list-style: none;
}

.handoff-item {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 44px;
  cursor: pointer;
}

.handoff-item input {
  width: 20px;
  height: 20px;
  margin: 0;
  accent-color: var(--primary);
}

.handoff-item:has(:checked) {
  color: var(--muted-foreground);
  text-decoration: line-through;
}

.handoff-view button,
.handoff-screen button {
  padding: 0 14px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--background);
  color: var(--foreground);
}`

const coreCss = `${view}

.handoff-screens {
  max-height: 112px;
  overflow-y: auto;
  padding: 6px 16px;
  border-top: 1px solid var(--border);
}

.handoff-screens .empty {
  margin: 0;
  min-height: 44px;
  font-size: 14px;
}

.handoff-screen {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 2px 0;
}

.handoff-screen span {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}`

const mastokCss = `${view}

.handoff-body {
  container-type: inline-size;
}

.handoff-dock {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 12px;
  min-height: 64px;
  padding: 6px 16px;
  border-top: 1px solid var(--border);
}

.handoff-dock .empty {
  flex: 1;
  margin: 0;
  font-size: 14px;
}

/* The bar measures the room to the edge of the window: keep it inside the card. */
.handoff-dock .mh-bar__shell {
  max-width: calc(100cqw - 24px) !important;
}`

const markup = `<section class="zone" id="handoff">
  <h2>Handoff</h2>
  <div class="zone-body handoff-body">
    <div class="handoff-view"></div>
    <div class="handoff-screens" aria-label="Other screens"></div>
  </div>
  <p class="zone-note" role="status"></p>
</section>`

const tryIt = [
  'Handoff: open the page in two tabs; in one, tick a few lines of the list and send it: it shows, as you left it, in the other.',
  'Handoff: a send moves the list (it takes the place of the one there); a copy leaves it on both screens.',
]

const brick: Brick = {
  id: 'handoff',
  title: { en: 'Handoff', fr: 'Transfert' },
  summary: {
    en: 'Move or copy a view, with what is in it, to another screen.',
    fr: 'Déplacer ou copier une vue, avec ce qu’elle contient, vers un autre écran.',
  },
  family: 'screens',
  module: 'handoff',
  guide: 'handoff.md',
  needs: ['link'],
  core: (): Contribution => ({
    files: [shared, { path: 'src/handoff.ts', code: core, lang: 'ts' }],
    imports: ["import { startHandoff } from './handoff'"],
    start: ["const handoffZone = document.querySelector<HTMLElement>('#handoff')", 'if (handoffZone) startHandoff(handoffZone)'],
    markup,
    css: coreCss,
    tryIt,
  }),
  mastok: (): Contribution => ({
    files: [shared, { path: 'src/zones/HandoffZone.vue', code: vue, lang: 'vue' }],
    imports: ["import HandoffZone from './zones/HandoffZone.vue'"],
    markup: '<HandoffZone />',
    css: mastokCss,
    tryIt,
  }),
}

export default brick
