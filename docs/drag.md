<div align="center">

<img src="media/brand/icons/drag.svg" width="72" alt="" />

# Drag and drop

**Drag a card or a folder into a folder: sources, targets, a refusal rule, a ghost, scrolling at the edge. A mouse, a finger and a virtual pointer drag the same way.**

<code>import { createDrag } from 'gesture-os/drag'</code>

[Minimal](#minimal) · [Step by step](#step-by-step) · [Complete example](#complete-example) · [With Mastok](#with-mastok) · [Reference](#reference) · [Rules and limits](#rules-and-limits)

</div>

---

`gesture-os/drag` moves a **source** onto a **target**: a card onto a column, an item into a folder, a part onto a 3D
view. It never moves a node, it tells you what was dropped where and you change your data. For tiles on cells see
[Grid](grid.md), for free windows see [Panels](panels.md).

> [!NOTE]
> This module is only published under the npm tag `next`: `npm install gesture-os@next`. So is `mastok/drag`
> (`mastok@next`).

## Minimal

<!-- example: drag/minimal -->
```ts
// <div id="board">
//   <ul data-gos-drop> <li data-gos-drag>Rose</li> <li data-gos-drag>Zebra</li> </ul>
//   <ul data-gos-drop></ul>
// </div>
import { createDrag } from 'gesture-os/drag'

createDrag(document.querySelector<HTMLElement>('#board')!, {
  onDrop: ({ source, target }) => target.append(source),     // nothing moves unless you move it
})
```
<details>
<summary>With Mastok</summary>

```vue
<script setup lang="ts">
import { reactive } from 'vue'
import { MDrag, vDragSource, vDropTarget, type MDragEvent } from 'mastok/drag'

const lists = reactive([
  { id: 'todo', cards: ['Rose', 'Zebra'] },
  { id: 'done', cards: [] as string[] },
])

function drop(e: MDragEvent) {
  const card = e.source as string                     // what v-drag-source was given
  for (const list of lists) list.cards = list.cards.filter((c) => c !== card)
  lists.find((l) => l.id === e.target)!.cards.push(card)
}
</script>

<template>
  <MDrag @drop="drop">
    <ul v-for="list in lists" :key="list.id" v-drop-target="list.id">
      <li v-for="card in list.cards" :key="card" v-drag-source="card">{{ card }}</li>
    </ul>
  </MDrag>
</template>
```

</details>
<!-- /example -->

`data-gos-drag` marks what can be taken, `data-gos-drop` what can receive. A mouse drags as soon as it moves; a finger
holds first, so a list still scrolls. The library ships no CSS, so bring at least the [styles of a drag](#styling-the-drag).

## Step by step

### Your own selectors and data

When your markup has its own names, or a callback needs more than the element.

<!-- example: drag/payload -->
```ts
// <ul id="parts"> <li data-model="lamp">Lamp</li> <li data-model="desk">Desk</li> </ul>
// <canvas data-view></canvas>
import { createDrag } from 'gesture-os/drag'

createDrag(document.querySelector<HTMLElement>('#parts')!, {
  source: 'li[data-model]',                 // inside #parts
  target: '[data-view]',                    // anywhere in the document
  data: (el) => el.dataset.model!,          // read once, when the drag starts
  onDrop: ({ data, x, y }) => addModel(data as string, x, y),     // x, y: client pixels
})
```
<details>
<summary>With Mastok</summary>

```vue
<script setup lang="ts">
import { MDrag, vDragSource, vDropTarget, type MDragEvent } from 'mastok/drag'

const models = ['lamp', 'desk']
const drop = (e: MDragEvent) => addModel(e.source as string, e.x, e.y)
</script>

<template>
  <!-- the sources are inside MDrag; the canvas, a target, may be anywhere -->
  <MDrag @drop="drop">
    <ul>
      <li v-for="model in models" :key="model" v-drag-source="model">{{ model }}</li>
    </ul>
  </MDrag>
  <canvas v-drop-target="'view'" />
</template>
```

</details>
<!-- /example -->

Sources must be inside the element you give `createDrag`; targets can be anywhere in the document.

### Refusing a drop

When some targets must not take some sources.

<!-- example: drag/accept -->
```ts
// <ul id="library" data-gos-drop data-id="root">
//   <li data-gos-drop data-id="lessons"> <div data-gos-drag data-id="lessons">Lessons</div>
//     <ul> <li data-gos-drag data-id="rose">Rose</li> </ul>
//   </li>
// </ul>
import { createDrag } from 'gesture-os/drag'

const parent: Record<string, string> = { lessons: 'root', rose: 'lessons' }

function canMove(id: string, into: string): boolean {
  if (parent[id] === into) return false                           // already there
  for (let f: string | undefined = into; f; f = parent[f]) if (f === id) return false   // into itself
  return true
}

createDrag(document.querySelector<HTMLElement>('#library')!, {
  accept: (source, target) => canMove(source.dataset.id!, target.dataset.id!),
  onDrop: ({ source, target }) => {                              // only ever an accepting target
    parent[source.dataset.id!] = target.dataset.id!
  },
  onCancel: ({ reason, target }) => {
    if (reason === 'refused') say(`It cannot go into ${target!.dataset.id}`)
  },
})
```
<details>
<summary>With Mastok</summary>

```vue
<script setup lang="ts">
import { MDrag, vDragSource, vDropTarget, type MDragEvent } from 'mastok/drag'

const parent = reactive<Record<string, string>>({ lessons: 'root', misc: 'root', rose: 'lessons' })

function canMove(id: string, into: string): boolean {
  if (parent[id] === into) return false
  for (let f: string | undefined = into; f; f = parent[f]) if (f === id) return false
  return true
}

const accept = (source: string, target: string) => canMove(source, target)     // the payloads
const drop = (e: MDragEvent) => { parent[e.source as string] = e.target as string }
const cancel = (e: MDragEvent) => { if (e.reason === 'refused') say(`It cannot go into ${e.target}`) }
</script>

<template>
  <MDrag :accept="accept" @drop="drop" @cancel="cancel">
    <ul v-drop-target="'root'">
      <li v-for="(into, id) in parent" :key="id" v-drag-source="id">{{ id }} (in {{ into }})</li>
    </ul>
    <div v-drop-target="'misc'">misc</div>
    <div v-drop-target="'lessons'">lessons</div>
  </MDrag>
</template>
```

</details>
<!-- /example -->

A release outside every target, or over one that refuses, is a cancel and never a drop.

### Styling the drag

The library writes [attributes](#attributes) while a drag runs; you draw the states.

```css
[data-gos-dragging] { opacity: .35 }
[data-gos-drop][data-gos-over]:not([data-gos-refused]) { outline: 2px solid var(--accent) }   /* a valid drop */
[data-gos-drop][data-gos-over][data-gos-refused] { outline: 2px solid var(--danger); cursor: not-allowed }
[data-gos-drag-active] [data-gos-drop][data-gos-refused] { opacity: .5 }                      /* the ones that will not do */
[data-gos-drag-active], [data-gos-drag-active] * { cursor: grabbing !important; user-select: none !important }

/* on a source: no text selection and no iOS callout menu while the finger holds */
[data-gos-drag] { -webkit-touch-callout: none; user-select: none; -webkit-user-select: none }
```

### Grips and controls inside a source

A press on a `button`, `a`, `input`, `select` or `textarea` inside a source is not a drag. Attributes change the rest.

| Attribute | Put it on | Effect |
| --- | --- | --- |
| `data-gos-no-drag` | an element inside a source | A press on it starts no drag. |
| `data-gos-handle` | a grip inside a source | Only a press on a grip starts the drag of that source. |
| `data-gos-no-scroll` | a target at the edge of the screen | Nothing scrolls while the pointer is over it. |

### Opening a folder on hover

When the destination is inside something closed: `onOpen` fires once when the pointer stays on an accepting target.

<!-- example: drag/open -->
```ts
// CSS: li[data-gos-drop]:not([data-open]) > ul { display: none }
import { createDrag } from 'gesture-os/drag'

createDrag(document.querySelector<HTMLElement>('#library')!, {
  openDelayMs: 600,                                             // default 800; null: never
  onOpen: ({ target }) => target.setAttribute('data-open', ''), // the drag goes on, into the folder
  onDrop: ({ source, target }) => move(source.dataset.id!, target.dataset.id!),
})
```
<details>
<summary>With Mastok</summary>

```vue
<script setup lang="ts">
import { MDrag, vDragSource, vDropTarget, type MDragEvent } from 'mastok/drag'

const folders = [{ id: 'lessons', cards: ['rose'] }, { id: 'misc', cards: ['zebra'] }]
const open = reactive(new Set(['misc']))       // the folders that show their cards

const unfold = (e: MDragEvent) => { open.add(e.target as string) }
const drop = (e: MDragEvent) => move(e.source as string, e.target as string)
</script>

<template>
  <MDrag :open-delay-ms="600" @open="unfold" @drop="drop">
    <ul>
      <li v-for="f in folders" :key="f.id" v-drop-target="f.id">
        {{ f.id }}
        <!-- v-show, not v-if: a source that is being dragged must stay in the page -->
        <ul v-show="open.has(f.id)">
          <li v-for="card in f.cards" :key="card" v-drag-source="card">{{ card }}</li>
        </ul>
      </li>
    </ul>
  </MDrag>
</template>
```

</details>
<!-- /example -->

Do not re-create the source element while a drag runs (a re-render that replaces it loses `data-gos-dragging`): toggle a
class or an attribute. Removing the node that was touched, such as a folder's content shown in its place, is safe.

### Without dragging

A pointer drag is not available from the keyboard or a screen reader, so **always offer a "Move to…" command** that uses
the same rule and the same `move()`.

<!-- example: drag/move-to -->
```ts
// <ul id="library"> <li data-gos-drag data-id="rose">Rose <button data-move>Move to…</button></li> </ul>
import { createDrag } from 'gesture-os/drag'

const library = document.querySelector<HTMLElement>('#library')!

createDrag(library, {                        // a press on a button inside a source starts no drag
  accept: (source, target) => canMove(source.dataset.id!, target.dataset.id!),
  onDrop: ({ source, target }) => move(source.dataset.id!, target.dataset.id!),
})

library.addEventListener('click', (e) => {
  const button = (e.target as Element).closest('[data-move]')
  if (!button) return
  const id = button.closest<HTMLElement>('[data-gos-drag]')!.dataset.id!
  const dialog = document.createElement('dialog')               // Escape closes it
  for (const folder of folders) {
    const choice = document.createElement('button')
    choice.textContent = folder.name
    choice.disabled = !canMove(id, folder.id)                   // the same rule as the drag
    choice.onclick = () => { move(id, folder.id); dialog.close() }
    dialog.append(choice)
  }
  dialog.onclose = () => dialog.remove()
  document.body.append(dialog)
  dialog.showModal()
})
```
<details>
<summary>With Mastok</summary>

```vue
<script setup lang="ts">
import {
  MDrag, MMoveSheet, vDragSource, vDropTarget,
  type MDragEvent, type MoveDestination,
} from 'mastok/drag'

const cards = ['rose', 'zebra']
const folders: MoveDestination[] = [                       // the tree, flattened, in reading order
  { id: 'root', label: 'Library', depth: 0 },
  { id: 'lessons', label: 'Lessons', depth: 1 },
]
const moving = ref<string>()
const open = ref(false)

const accept = (card: string, folder: string) => canMove(card, folder)
const drop = (e: MDragEvent) => move(e.source as string, e.target as string)
const choose = (folder: MoveDestination) => move(moving.value!, folder.id)
function ask(card: string) {
  moving.value = card
  open.value = true
}
</script>

<template>
  <MDrag :accept="accept" @drop="drop">
    <ul>
      <li v-for="card in cards" :key="card" v-drag-source="card">
        {{ card }} <button type="button" @click="ask(card)">Move to…</button>
      </li>
    </ul>
    <div v-for="f in folders" :key="f.id" v-drop-target="f.id">{{ f.label }}</div>
  </MDrag>
  <!-- the same `accept` greys what refuses; the sheet speaks the browser's language (createMastok chooses) -->
  <MMoveSheet
    v-model:open="open"
    :destinations="folders"
    :source="moving"
    :item="moving"
    :accept="accept"
    @move="choose"
  />
</template>
```

</details>
<!-- /example -->

Give folders and cards the roles of your widget (`tree`, `treeitem`): the drag's attributes announce nothing. Show the
target by more than colour.

### Saying what happens

For a status line, a sound or a ring around a waiting finger. Every [callback](#callbacks) is optional.

<!-- example: drag/feedback -->
```ts
// <ul id="library">…</ul> <p id="status" role="status"></p>
// CSS: [data-gos-drag] { background: conic-gradient(#8884 calc(var(--hold, 0) * 1turn), transparent 0) }
import { createDrag } from 'gesture-os/drag'

const status = document.querySelector<HTMLElement>('#status')!
const say = (text: string) => { status.textContent = text }

createDrag(document.querySelector<HTMLElement>('#library')!, {
  onHoldProgress: ({ source, progress, phase }) =>            // a finger waiting for its hold
    source.style.setProperty('--hold', String(phase === 'end' ? 0 : progress)),
  onStart: ({ source }) => say(`Carrying ${source.textContent}`),
  onOver: ({ target, accepted }) =>                           // only when something changes
    say(target ? `${accepted ? 'Into' : 'Not into'} ${target.dataset.id}` : 'Outside'),
  onDrop: ({ source, target }) => {
    move(source.dataset.id!, target.dataset.id!)
    say('Moved')
  },
  onCancel: ({ reason }) => say(`Nothing moved (${reason})`),
})
```
<details>
<summary>With Mastok</summary>

```vue
<script setup lang="ts">
import { MDrag, vDragSource, vDropTarget, type MDragEvent } from 'mastok/drag'

const status = ref('')
const say = (text: string) => { status.value = text }

const over = (e: MDragEvent) => say(e.target ? `${e.accepted ? 'Into' : 'Not into'} ${e.target}` : 'Outside')
function drop(e: MDragEvent) {
  move(e.source as string, e.target as string)
  say('Moved')
}
</script>

<template>
  <!-- MDrag has no hold-progress event -->
  <MDrag
    v-slot="{ state }"
    @start="(e) => say(`Carrying ${e.source}`)"
    @over="over"
    @drop="drop"
    @cancel="(e) => say(`Nothing moved (${e.reason})`)"
  >
    <p v-drag-source="'rose'">rose</p>
    <p v-drop-target="'lessons'">lessons {{ state.over === 'lessons' && state.accepted ? '(release)' : '' }}</p>
    <p role="status">{{ status }}</p>
  </MDrag>
</template>
```

</details>
<!-- /example -->

### Ghost and scrolling

The ghost is the copy under the pointer. Near an edge, the scroller under it scrolls.

<!-- example: drag/ghost -->
```ts
import { createDrag } from 'gesture-os/drag'

createDrag(list, {
  ghost: (source) => {                                   // instead of 'clone' (false: none)
    const chip = document.createElement('div')           // a new element each time: it is removed after
    chip.className = 'chip'
    chip.textContent = source.textContent
    return chip
  },
  // ghostScale: 0.8,                                    // size of the clone, when you keep it
  scroll: { zone: 80, speed: 24 },                       // false: no scrolling at the edge
  onDrop: ({ source, target }) => move(source.dataset.id!, target.dataset.id!),
})
```
<details>
<summary>With Mastok</summary>

```vue
<script setup lang="ts">
import { MDrag, vDragSource, vDropTarget, type MDragEvent } from 'mastok/drag'

// outside the template: an object written there is new at each render, and a changed option cancels the drag
const scroll = { zone: 80, speed: 24 }
function chip(source: HTMLElement) {
  const el = document.createElement('div')
  el.className = 'chip'
  el.textContent = source.textContent
  return el
}
const drop = (e: MDragEvent) => move(e.source as string, e.target as string)
</script>

<template>
  <MDrag :ghost="chip" :scroll="scroll" @drop="drop">
    <p v-drag-source="'rose'">rose</p>
    <p v-drop-target="'lessons'">lessons</p>
  </MDrag>
</template>
```

</details>
<!-- /example -->

| Behaviour | |
| --- | --- |
| The default clone | No ids or `tabindex`, `aria-hidden`, fixed in `<body>`, source's width at `ghostScale`, opacity 0.75, the grabbed point under the pointer. Style `[data-gos-ghost]`. |
| Your own element | Placed and removed the same way, at scale 1. The grab offset is measured on the source, so give it about the same size. |
| In and out | Fades in (120 ms); after a drop fades where it is; after a cancel travels back to the source (200 ms), or only fades with `prefers-reduced-motion`. |
| Which scroller | The nearest scrollable ancestor of what is under the pointer that has room that way, then those around the source (so a list scrolls with the pointer over its toolbar), then the window. |
| What scrolls under it | The target is read again every frame, so content that scrolled, opened or appeared counts without a pointer move. |

### Several items

With `multiple`, a finger that holds a source gathers others, as on iOS: tap another source with a second finger to add
it, tap it again to take it out. The drop moves everything. A mouse and a virtual pointer drag one source.

<!-- example: drag/multiple -->
```ts
// CSS, the badge on the ghost:
// [data-gos-ghost][data-gos-count]::after {
//   content: attr(data-gos-count); position: absolute; top: -10px; right: -10px;
//   min-width: 26px; line-height: 26px; border-radius: 13px; text-align: center; background: #e5484d; color: #fff;
// }
import { createDrag } from 'gesture-os/drag'

createDrag(library, {
  // or `true`: may `candidate` join the held `source`?
  multiple: (source, candidate) => candidate.dataset.kind === source.dataset.kind,
  onAdd: ({ added, sources }) => console.log(`${added.dataset.id} joins, ${sources.length} held`),
  onRemove: ({ removed }) => console.log(`${removed.dataset.id} leaves`),
  onDrop: ({ sources, target }) =>                    // the held one first
    moveAll(sources.map((el) => el.dataset.id!), target.dataset.id!),
})
```
<!-- /example -->

| Rule | |
| --- | --- |
| When | From the lift, even before the first move. Before the lift, or without `multiple`, a second finger cancels the press (without `multiple`, at any time until the drag starts). |
| Order | `sources` is the held source, then the others as added. `items[i]` is `data(sources[i])`, read when it joined. `source` and `data` stay the held one's, which cannot be removed. |
| Accepting | A target accepts only if `accept` does for every source. Each add or remove updates `data-gos-refused`, the hovered target and the open timer. |
| A tap | A finger that moves at most `holdCancelPx` and is not cancelled, on something that would start a drag (controls, handles, inside the root). |
| The extra fingers | They belong to the drag: no scroll or zoom, their events are stopped in the window's capture phase, no click reaches the app (your own `click()` does). |
| A source that leaves the DOM | It stays in the drag (a folder opened on hover): add those that replaced it if needed. |
| A cancel | The ghost travels back to the held source. |

### Sharing one `Gestures`

When the same area also has taps, a selection rectangle or a pan, give `createDrag` your instance.

<!-- example: gestures/sharing -->
```ts
import { createGestures, attach } from 'gesture-os'
import { createDrag } from 'gesture-os/drag'

const gestures = createGestures()                // one press at a time for both
attach(canvas, gestures)
const drag = createDrag(library, {
  gestures,                                      // it attaches `library` itself
  onDrop: (e) => remove(e.source.dataset.id!),
})

gestures.on('tap', (e) => {
  if (!canvas.contains(e.target as Node)) return false
  select(e.x, e.y)
  return true
}, { id: 'canvas.select', label: 'Select' })

console.log(gestures.describe())                 // canvas.select and drag.press, drag.drag…
```
<details>
<summary>With Mastok</summary>

```vue
<script setup lang="ts">
import { attach, createGestures } from 'gesture-os'
import { MDrag, vDragSource, vDropTarget, type MDragEvent } from 'mastok/drag'

const gestures = createGestures()                // one press at a time for both
const canvas = useTemplateRef('canvas')
let detach = () => {}
onMounted(() => { detach = attach(canvas.value!, gestures) })
onBeforeUnmount(() => { detach(); gestures.destroy() })

gestures.on('tap', (e) => {
  if (!canvas.value?.contains(e.target as Node)) return false
  select(e.x, e.y)
  return true
}, { id: 'canvas.select', label: 'Select' })

const dropped = (e: MDragEvent) => remove((e.source as { id: string }).id)
</script>

<template>
  <div ref="canvas" style="height: 320px; touch-action: none" />

  <MDrag :gestures="gestures" @drop="dropped">
    <ul>
      <li v-for="file in files" :key="file.id" v-drag-source="{ id: file.id }">{{ file.name }}</li>
    </ul>
    <div v-drop-target="{ id: 'bin' }">Bin</div>
  </MDrag>
</template>
```

</details>
<!-- /example -->

The drag's handlers have priority 10 (`priority`): a handler of yours with a higher one takes the press first, for
example a pan while Space is held.

### With a virtual pointer

A hand, a gaze or a gamepad drags with the same refusals, opening, scrolling and ghost. It counts as a mouse or a
finger, whichever `kind` you gave [`createVirtualPointer`](virtual-pointer.md).

<!-- example: drag/virtual -->
```ts
import { createGestures, createVirtualPointer } from 'gesture-os'
import { createDrag } from 'gesture-os/drag'

const gestures = createGestures()
createDrag(library, {
  gestures,
  attach: false,                       // no mouse, no finger: only the virtual pointer (leave out to keep both)
  onDrop: ({ source, target }) => move(source.dataset.id!, target.dataset.id!),
})
const hand = createVirtualPointer(gestures, { targetAt: (x, y) => document.elementFromPoint(x, y) })

tracker.on(({ x, y, closed }) => {     // your hand, gaze or gamepad
  hand.move(x, y)                      // closed and moving: the drag
  if (closed) hand.down()              // a fist closes over a card
  else hand.up()                       // it opens over a folder: onDrop
})
```
<details>
<summary>With Mastok</summary>

```vue
<script setup lang="ts">
import { createGestures, createVirtualPointer } from 'gesture-os'
import { MDrag, vDragSource, vDropTarget, type MDragEvent } from 'mastok/drag'

const gestures = createGestures()
const hand = createVirtualPointer(gestures, { targetAt: (x, y) => document.elementFromPoint(x, y) })
const stop = tracker.on(({ x, y, closed }) => {
  hand.move(x, y)
  if (closed) hand.down()
  else hand.up()
})
onBeforeUnmount(() => { stop(); gestures.destroy() })

const drop = (e: MDragEvent) => move(e.source as string, e.target as string)
</script>

<template>
  <!-- MDrag attaches its own root too: a mouse and a finger still work -->
  <MDrag :gestures="gestures" @drop="drop">
    <p v-drag-source="'rose'">rose</p>
    <p v-drop-target="'lessons'">lessons</p>
  </MDrag>
</template>
```

</details>
<!-- /example -->

`targetAt` finds the pressed source; without it the drag uses `document.elementFromPoint`. `hand.cancel()` cancels the
drag with reason `api`.

### Testing the rule

`createDragCore` is the whole state machine without a DOM.

<!-- example: drag/test -->
```ts
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createDragCore } from 'gesture-os/drag'

test('a folder does not go into itself', () => {
  const core = createDragCore<string, string>({ accept: (source, target) => source !== target })
  core.press('lessons')                    // sources and targets are any values
  core.lift(['lessons', 'misc'])           // every target is validated here
  core.hover('lessons')
  assert.deepEqual(core.end(), { type: 'cancel', source: 'lessons', reason: 'refused' })
})
```
<!-- /example -->

`createDrag` also takes `window`, `frame`, `now`, `setTimeout` and `clearTimeout`, so a
[fake clock](testing.md#a-fake-clock) drives it without a browser.

## Complete example

A library of nested folders: the move is saved and undone if the server refuses it, folders open on hover, and each row
has a "Move to…" menu.

<!-- example: drag/complete -->
```ts
// <ul id="library" data-gos-drop data-id="root"></ul> <p id="status" role="status"></p>
import { createDrag } from 'gesture-os/drag'

const library = document.querySelector<HTMLElement>('#library')!
const status = document.querySelector<HTMLElement>('#status')!
const open = new Set<string>()
let items = await load()

const find = (id: string) => items.find((i) => i.id === id)
function canMove(id: string, into: string): boolean {
  if (find(id)!.parent === into) return false
  for (let f: string | undefined = into; f; f = find(f)?.parent) if (f === id) return false
  return true
}

async function move(ids: string[], into: string) {
  const before = items
  items = items.map((i) => (ids.includes(i.id) && canMove(i.id, into) ? { ...i, parent: into } : i))
  render()
  try {
    await save(items)                    // the server checks the rule again
    status.textContent = 'Moved'
  } catch {
    items = before
    render()
    status.textContent = 'Not saved'
  }
}

function el(tag: string, attrs: Record<string, string>, ...children: (Node | string)[]): HTMLElement {
  const node = document.createElement(tag)
  for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value)
  node.append(...children)
  return node
}

function row(item: Item): HTMLElement {
  const id = { 'data-id': item.id }
  const menu = el('button', { type: 'button', 'data-move': '' }, 'Move to…')
  if (!item.folder) return el('li', { ...id, 'data-gos-drag': '' }, item.name, menu)
  const li = el('li', { ...id, 'data-gos-drop': '' },
    el('div', { ...id, 'data-gos-drag': '' }, item.name, menu),
    el('ul', {}, ...items.filter((i) => i.parent === item.id).map(row)))
  li.toggleAttribute('data-open', open.has(item.id))      // CSS: li[data-gos-drop]:not([data-open]) > ul
  return li
}
function render() {
  library.replaceChildren(...items.filter((i) => i.parent === 'root').map(row))
}

const drag = createDrag(library, {
  multiple: true,
  accept: (source, target) => canMove(source.dataset.id!, target.dataset.id!),
  onOpen: ({ target }) => {              // no render() here: the dragged element must stay
    open.add(target.dataset.id!)
    target.setAttribute('data-open', '')
  },
  onDrop: ({ sources, target }) => void move(sources.map((s) => s.dataset.id!), target.dataset.id!),
  onCancel: ({ reason }) => { if (reason === 'refused') status.textContent = 'It cannot go there' },
})

library.addEventListener('click', (e) => {
  const clicked = e.target as Element
  const id = clicked.closest<HTMLElement>('[data-id]')?.dataset.id
  if (!id) return
  if (!clicked.closest('[data-move]')) {
    if (find(id)?.folder) { if (!open.delete(id)) open.add(id); render() }
    return
  }
  const folders = [{ id: 'root', name: 'Library' }, ...items.filter((i) => i.folder)]
  const dialog = el('dialog', {}, ...folders.map((folder) => {
    const choice = el('button', { type: 'button' }, folder.name) as HTMLButtonElement
    choice.disabled = !canMove(id, folder.id)
    choice.onclick = () => { void move([id], folder.id); dialog.close() }
    return choice
  })) as HTMLDialogElement
  dialog.onclose = () => dialog.remove()
  document.body.append(dialog)
  dialog.showModal()
})

render()

export const destroy = () => drag.destroy()
```
<details>
<summary>With Mastok</summary>

```vue
<script setup lang="ts">
import {
  MDrag, MFlipGroup, MMoveSheet, vDragSource, vDropTarget,
  type MDragEvent, type MoveDestination,
} from 'mastok/drag'

const items = shallowRef<Item[]>([])
const open = reactive(new Set<string>())
const status = ref('')
const moving = ref<string>()
const sheet = ref(false)
onMounted(async () => { items.value = await load() })

const find = (id: string) => items.value.find((i) => i.id === id)
function canMove(id: string, into: string): boolean {
  if (find(id)?.parent === into) return false
  for (let f: string | undefined = into; f; f = find(f)?.parent) if (f === id) return false
  return true
}

async function move(id: string, into: string) {
  const before = items.value
  items.value = before.map((i) => (i.id === id && canMove(id, into) ? { ...i, parent: into } : i))
  try {
    await save(items.value)
    status.value = 'Moved'
  } catch {
    items.value = before
    status.value = 'Not saved'
  }
}

/** The tree as the lines that show: `all` also goes into closed folders, for the sheet. */
function lines(all: boolean, parent = 'root', depth = 0): { item: Item; depth: number }[] {
  return items.value.filter((i) => i.parent === parent).flatMap((item) => [
    { item, depth },
    ...(item.folder && (all || open.has(item.id)) ? lines(all, item.id, depth + 1) : []),
  ])
}
const shown = computed(() => lines(false))
const folders = computed<MoveDestination[]>(() => [
  { id: 'root', label: 'Library', depth: 0 },
  ...lines(true).filter((l) => l.item.folder).map((l) => ({ id: l.item.id, label: l.item.name, depth: l.depth + 1 })),
])

const drop = (e: MDragEvent) => void move(e.source as string, e.target as string)
const unfold = (e: MDragEvent) => { open.add(e.target as string) }
const cancel = (e: MDragEvent) => { if (e.reason === 'refused') status.value = 'It cannot go there' }
const toggle = (item: Item) => { if (item.folder && !open.delete(item.id)) open.add(item.id) }
function ask(id: string) {
  moving.value = id
  sheet.value = true
}
</script>

<template>
  <MDrag :accept="canMove" @drop="drop" @open="unfold" @cancel="cancel">
    <div v-drop-target="'root'">
      <MFlipGroup tag="ul">
        <!-- a folder's line takes drops; every line can be taken -->
        <li v-for="{ item, depth } in shown" :key="item.id" :style="{ paddingLeft: `${depth * 20}px` }">
          <div v-if="item.folder" v-drop-target="item.id">
            <div v-drag-source="item.id" @click="toggle(item)">
              {{ item.name }} <button type="button" @click.stop="ask(item.id)">Move to…</button>
            </div>
          </div>
          <div v-else v-drag-source="item.id">
            {{ item.name }} <button type="button" @click="ask(item.id)">Move to…</button>
          </div>
        </li>
      </MFlipGroup>
    </div>
  </MDrag>
  <p role="status">{{ status }}</p>

  <MMoveSheet
    v-model:open="sheet"
    :destinations="folders"
    :source="moving"
    :item="moving ? find(moving)?.name : undefined"
    :accept="canMove"
    @move="(folder) => move(moving!, folder.id)"
  />
</template>
```

</details>
<!-- /example -->

To try a similar one, run `npm ci && npm run build`, serve the repository root (`npx serve .`) and open
[`/examples/drag/`](../examples/drag/).

## With Mastok

| Component | What it does |
| --- | --- |
| [`MDrag`](https://mastok.gesture-os.com/#/drag/MDrag) | Runs `createDrag` on its root, draws the states and the ghost's shadow, gives a reactive `state`. |
| `v-drag-source`, `v-drop-target` | Mark an element and give it its payload, which `accept` and the events receive. |
| [`MFlipGroup`](https://mastok.gesture-os.com/#/drag/MFlipGroup) | A list or grid whose items glide when one leaves or arrives. |
| [`MMoveSheet`](https://mastok.gesture-os.com/#/drag/MMoveSheet) | The "Move to…" sheet, with keyboard and announcements. |

Your data and the rule stay yours. `MDrag` has no `multiple`, `attach`, `priority` or hold-progress event: call
`createDrag` yourself for those.

## Reference

### Options

`createDrag(root: HTMLElement, options?: DragOptions): Drag`

| Option | Default | |
| --- | --- | --- |
| `source` · `target` | `[data-gos-drag]` · `[data-gos-drop]` | Selectors. A target is found with `closest`: the innermost one under the pointer wins. |
| `data(source)` | `{ ...dataset }` | The payload, read once when the drag starts, given to callbacks as `data`. |
| `accept(source, target)` | always | Asked once per source and target per drag: for every target of the document at the start, then for those that appear. A throw is a refusal. |
| `multiple` | `false` | `true` or `(source, candidate) => boolean`: taps of a second finger add sources. A throw is a refusal. |
| `holdMs` | 400 | How long a finger or pen holds still before the source lifts. |
| `startPx` | 6 | How far a mouse moves before the drag starts. With a shared `gestures`, its `tapPx` is used instead. |
| `holdCancelPx` | 8 | A finger that moves more before the hold is scrolling: nothing starts. |
| `ghost` | `'clone'` | `'clone'`, `(source) => HTMLElement` (an element it may move and remove) or `false`. |
| `ghostScale` | 0.6 | Scale of the clone. |
| `scroll` | `{ zone: 60, speed: 18 }` | Distance from the edge and pixels per frame at the edge. `false`: none. |
| `openDelayMs` | 800 | Hover time before `onOpen`. `null` or 0: never. |
| `clickGuardMs` | 350 | The click after a drag is swallowed for this long. |
| `lockBody` | `true` | `user-select: none` and the `grabbing` cursor on `<body>` while dragging. |
| `gestures` | a private one | Your [`Gestures`](gestures.md). |
| `attach` | `true` | `false` when something else already feeds the instance (your own `attach`, a virtual pointer). |
| `priority` | 10 | Of the handlers on the instance. |
| `window` · `frame` · `now` · `setTimeout` · `clearTimeout` | globals | Injectable, for tests. |

The module has no key in `gesture-os.config.json`.

### Callbacks

Every callback gets one object with `source`, `data`, `sources`, `items`, `x`, `y` (client pixels) and `pointer`
(`'mouse' | 'touch' | 'pen'`), except `onHoldProgress`.

| Callback | Extra fields | When |
| --- | --- | --- |
| `onStart` | | The source is lifted and every target was asked. |
| `onOver` | `target` (or `null`), `accepted` | The target under the pointer changed, or `accepted` did after an add or remove. |
| `onAdd` · `onRemove` | `added` · `removed` | A source joined or left (`multiple`); `sources` is already up to date. |
| `onOpen` | `target` | The pointer stayed on an accepting target. Once per hover; the drag goes on. |
| `onDrop` | `target` | Released over an accepting target, after the attributes are removed. |
| `onCancel` | `reason`, `target` | Ended any other way. `target` is set for `refused` only. |
| `onHoldProgress` | gets `source`, `progress` 0..1, `phase` | A finger waits for its hold. Registering makes the instance tick, only then. |

| `reason` | |
| --- | --- |
| `outside` · `refused` | Released over no target, or over one that refuses. |
| `escape` · `blur` | The Escape key, or the window lost focus. |
| `pointercancel` · `multitouch` · `leave` | The browser took the pointer, a second finger landed, the pointer left. |
| `api` | `drag.cancel()`, `destroy()`, or another owner took the press. |

### The `Drag` object

| Member | |
| --- | --- |
| `cancel()` | Cancels the drag in progress (reason `api`). |
| `recentlyDragged()` | A drag ended less than `clickGuardMs` ago, for what is not a click. |
| `state` | `{ phase: 'idle' \| 'pending' \| 'dragging', source, sources, over, accepted }`. `pending`: a source is pressed. |
| `destroy()` | Cancels, removes listeners, attributes and ghosts, destroys its private instance. |

Handlers it registers, listed by `gestures.describe()`: `drag.press`, `drag.held`, `drag.drag`, `drag.holdDrag`,
`drag.hold`, `drag.tap`, `drag.cancel`, and `drag.holdProgress` with that callback.

### Attributes

Written for the length of a drag and always removed.

| Attribute | On | Means |
| --- | --- | --- |
| `data-gos-dragging` | every dragged source | It is being carried. |
| `data-gos-over` | a target | The pointer is on it, accepting or not. |
| `data-gos-refused` | every target that does not accept | Set from the start, and on those that appear later. |
| `data-gos-drag-active` | `<html>` | A drag runs; the value is the pointer kind. |
| `data-gos-ghost` | the ghost | |
| `data-gos-count` | the ghost | Number of items, while more than one. |

### Exports

| Export | |
| --- | --- |
| `createDragCore({ accept?, openDelayMs?, setTimer?, clearTimer? })` | `press(source)`, `release()`, `lift(targets)`, `add(source)`, `remove(source)`, `sync(targets)`, `hover(target \| null)`, `accepts(target)`, `end()`, `cancel(reason)`, `on(fn)`, `state`. Sources and targets are any values. |
| `dragScrollDelta(x, y, band, zone?, speed?)` | Scroll per frame on both axes. `band` is the visible `{ x, y, width, height }` (`left, top, right, bottom` is deprecated). |
| `ghostOrigin(pointer, grab, scale)` | Where a scaled ghost goes. |
| Types | `Drag`, `DragOptions`, `DragState`, `DragInfo`, `DragOverInfo`, `DragTargetInfo`, `DragAddInfo`, `DragRemoveInfo`, `DragCancelInfo`, `DragHoldInfo`, `DragCore`, `DragCoreOptions`, `DragCoreEvent`, `DragCoreState`, `DragPhase`, `DragCancelReason`, `Rect`, `ScrollBand` (deprecated). |

Generated reference: <https://gesture-os.com/docs/#/drag>.

## Rules and limits

- Only the left button starts a drag.
- A finger held on a source and released without moving counts as a release in place: the drop is looked for there.
- After a real drag the browser's click is swallowed, so a card does not open when dropped. A press that never moved
  stays a click.
- The native HTML5 drag of images and links inside a source is turned off.
- With a shared instance, its press config applies, including `holdDragPx` after a finger's hold (the private instance
  uses 0).
- A finger or pen gets a short vibration on the lift, and on each add or remove, where the browser supports it.
- A callback that throws is logged and the drag goes on.
- The drop is only what your code does with it: a server must check the same rule as `accept`.
- There is no built-in keyboard drag and no sorting inside a list: the drop gives a target, not a position.

---

<div align="center">

[← Grid](grid.md) &nbsp;·&nbsp; [Docs home](README.md) &nbsp;·&nbsp; [Pages →](pages.md)

</div>
