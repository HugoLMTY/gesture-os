<div align="center">

<img src="media/brand/icons/handoff.svg" width="72" alt="" />

# Handoff

**Send a view to another screen, or copy it: the content, the settings, the menus and the windows arrive as an exact copy.**

<code>import { createHandoff, createHandoffSpatial, broadcastTransport } from 'gesture-os/handoff'</code>

[Minimal](#minimal) · [Steps](#step-by-step) · [Placing devices](#placing-devices-and-dragging-to-an-edge) · [Pairing](#pairing-by-dragging-across) · [Throwing](#the-hand-throws) · [Notes](#notes) · [Cursor crossing](#cursor-crossing-experimental) · [Complete](#complete-example) · [Reference](#reference) · [API](api.md#gesture-oshandoff)

</div>

---

`gesture-os/handoff` sends a view of your app to another screen (a tab, a window, another device running the app), where it
is rebuilt. It can move the view or copy it. You say how to serialize and receive the content, and a `Transport` links the
screens ([Transports](relay.md#transports)). The library draws nothing, and its core touches neither the DOM nor the network.

> [!NOTE]
> [Notes](#notes) and the [cursor crossing](#cursor-crossing-experimental) are only under the npm tag `next`. The crossing
> is experimental: its API and its messages may change.

<p><picture>
  <source media="(prefers-color-scheme: dark)" srcset="media/readme/screens-dark.webp">
  <img src="media/readme/screens-light.webp" alt="A view crosses the edge of one screen to the next, two people see each other's cursors, and a transport links the screens" width="100%">
</picture></p>

## Minimal

Register what can leave, then send it to one of the screens that accept it. Each screen registers the same `kind`. The key
(`el` here) is any object that stands for the view: the library never reads it, so no CSS or markup is required.

<!-- example: handoff/minimal -->
```ts
import { createHandoff, broadcastTransport } from 'gesture-os/handoff'

const transport = broadcastTransport({ name: 'Studio tab' })   // the tabs and windows of this browser
const handoff = createHandoff({ transport })

// What can leave: how to serialize it and how to receive it. Every screen runs this.
handoff.register(el, {
  kind: 'doc',
  serialize: () => doc.export(),
  hydrate: (content) => doc.import(content),
  close: () => closeDoc(),                                     // after a move, not after a copy
})

handoff.on('targets', (targets) => showTargets(targets))       // the screens that can receive it

export async function sendTo(target: string) {
  const res = await handoff.send(target)                       // a move
  if (!res.ok) console.warn(res.reason)
}
```
<details>
<summary>With Mastok</summary>

```vue
<script setup lang="ts">
import { onMounted, onUnmounted, ref, useTemplateRef } from 'vue'
import { MHandoff, MHandoffBar } from 'mastok/handoff'
import { createHandoff, broadcastTransport } from 'gesture-os/handoff'

const transport = broadcastTransport({ name: 'Studio tab' })
const handoff = createHandoff({ transport })

const text = ref('Write here, then send this tab')
const view = useTemplateRef<HTMLElement>('view')

onMounted(() => handoff.register(view.value!, {
  kind: 'doc',
  serialize: () => text.value,
  hydrate: (state) => { text.value = String(state) },
  close: () => { text.value = '' },
}))
onUnmounted(() => {
  handoff.destroy()
  transport.close()
})
</script>

<template>
  <MHandoff :handoff="handoff" :band="false">
    <textarea ref="view" v-model="text" />
    <MHandoffBar expand="right" />
  </MHandoff>
</template>
```

</details>
<!-- /example -->

Open [`examples/handoff/`](../examples/handoff/) in two tabs to try it.

## Step by step

### Move or copy

`send` moves the view: `close()` runs on the source once the other screen has applied it. `copy(id)`, or
`send(id, { mode: 'copy' })`, keeps the source. The result and the `transfer` event say how it went.

<!-- example: handoff/copy -->
```ts
handoff.on('transfer', (t) => {
  if (t.role !== 'source') return
  if (t.phase === 'offering') progress.show(`Sending to ${t.peer.name}…`)
  else progress.hide()                                         // done, failed or cancelled
})

export async function copyTo(target: string) {
  const res = await handoff.copy(target)                       // the same as send(target, { mode: 'copy' })
  if (!res.ok && res.reason !== 'cancelled') console.warn(res.reason, res.message)
}

export const stop = () => handoff.cancel()                            // every transfer of this screen, or cancel(id)
```
<!-- /example -->

- On a refusal, a timeout (`timeoutMs`, 8 s), a `cancel()` or a failed send, nothing is closed.
- A view is sent once at a time (`busy`).
- `cancel()` stops a transfer the other screen has not applied yet. One it already applied stays there, and the source
  keeps its view too.

### The screens that can receive

`targets()` lists the screens that accept a kind you registered, and the `targets` event follows who comes and goes.

<!-- example: handoff/targets -->
```ts
function draw(targets: Target[]) {
  list.replaceChildren(...targets.map((t) => {
    const button = document.createElement('button')
    button.textContent = t.kind === 'bridge' ? `${t.name} (another account)` : t.name
    button.onclick = () => void handoff.send(t.id)
    return button
  }))
}
draw(handoff.targets())
handoff.on('targets', draw)                                    // a screen came, left or changed
handoff.on('received', (e) => console.info(`A ${e.kind} came from ${e.peer.name}`))
```
<details>
<summary>With Mastok</summary>

```vue
<script setup lang="ts">
// `handoff` is the one of the minimal example, with its view registered
defineProps<{ handoff: Handoff }>()
</script>

<template>
  <!-- a chip for each screen, and a notice for what was sent, received or failed -->
  <MHandoff :handoff="handoff">
    <slot />
  </MHandoff>
</template>
```

</details>
<!-- /example -->

A screen of another account, reached through a [bridge](#bridges-between-accounts), has `kind: 'bridge'`: mark it in your UI.

### Settings, menus and windows

Give `os`, `layout` or `panels` and their state travels with the content. A part is any object with `snapshot()` and
`restore()`: [`createCommands()`](commands.md#toggles-and-choices) (the settings), [a layout](layout-arrange.md#keeping-it-for-next-time)
(mode, collapsed zones, active tools) and [panels](panels.md#snapshot) (the windows) already have them.

<!-- example: handoff/parts -->
```ts
import { createHandoff } from 'gesture-os/handoff'

// Settings, menus and windows now travel with the content
const handoff = createHandoff({ transport, os, layout, panels })
handoff.register(el, { kind: 'doc', serialize: () => doc.export(), hydrate: (c) => doc.import(c) })

// The same state without a transport: keep it, and put it back later
export async function keep() {
  localStorage.setItem('doc.state', JSON.stringify(await handoff.capture()))
}
export async function putBack() {
  const saved = localStorage.getItem('doc.state')
  if (saved) await handoff.apply(JSON.parse(saved))
}
```
<!-- /example -->

On the receiving screen the content is hydrated first, then the settings, the layout and the panels, so what the content
creates exists before it is set.

### Who may send, and what

`accept(offer)` decides on the receiving screen. By default it takes your own screens (peers of kind `'own'`) and open
[bridges](#bridges-between-accounts) (kind `'bridge'`), which only exist after the person on that side agreed. Pass your own
to ask each time, or to refuse bridges. `serialize` and `hydrate` are told who is on the other end.

<!-- example: handoff/accept -->
```ts
import { createHandoff } from 'gesture-os/handoff'

const handoff = createHandoff({
  transport,
  accept: (offer) => offer.peer.kind === 'own' || ask(`Take the ${offer.kind} from ${offer.peer.name}?`),
  timeoutMs: 30_000,                                           // leaves time to answer the question
})

handoff.register(el, {
  kind: 'doc',
  // Another account cannot read my data: send it the content, only what it may see, not a reference
  serialize: ({ target }) => target.kind === 'bridge' ? { content: doc.excerpt() } : { id: doc.id },
  hydrate: (state, { source }) => {
    const s = state as { id?: unknown; content?: unknown }
    if (source.kind === 'own' && typeof s.id === 'string') doc.load(s.id)
    else if (s.content !== undefined) doc.import(s.content)
    else throw new Error('Not a document')                     // the sender gets reason 'failed'
  },
})
```
<!-- /example -->

- The source stops waiting after `timeoutMs` and tells the target, as `cancel()` does: a question answered later applies
  nothing, on either side. If the target is already applying the view when the time runs out (a long `hydrate`, or an
  answer still on its way), it keeps it while the source reports `timeout` and keeps its own. Raise `timeoutMs` when a
  person has to answer or `hydrate` takes long.
- To a bridge, send content by value (the other account cannot open your ids or links), and only what it may see.
- `refusalCode(message)` on a view turns the message of a refusal into a stable `code` on the failed result.

### Light views

A light view is a small block sent on its own, which leaves the menus and windows of the receiving screen alone.

<!-- example: handoff/light-view -->
```ts
handoff.register(chip, {
  kind: 'link',
  parts: false,                  // only the content: no settings, menus or windows
  implicit: false,               // never the view taken when none is named
  serialize: () => chip.href,
  hydrate: (url) => addLink(String(url)),
})

export async function sendLink() {
  const [first] = handoff.targets(chip)                        // the screens that accept a 'link'
  if (first) await handoff.send(first.id, { view: chip, mode: 'copy' })
}
```
<!-- /example -->

- `parts` can also be a list among `'settings'`, `'layout'` and `'panels'`. A part left out is not captured, and the view
  registered on the target never restores a part it does not take.
- With `implicit: false`, a call without `view` still means your main view. With no other view, or several, the result is
  `no-view`.
- `targets()` then ignores a screen that only takes the light kind; `targets(view)` lists it.

### Placing devices and dragging to an edge

The person places their screens on a plan once. Dragging the view towards an edge that leads to a screen then lights the
edge, shows the card coming in on the other screen, and sends it on release or on a throw.

<!-- example: handoff/edges -->
```ts
import { createHandoffSpatial, trackHandoffSpatial, approxSizeMm } from 'gesture-os/handoff'

const spatial = createHandoffSpatial({
  handoff, transport,
  device: 'desk',                                              // the stable id of this screen
  size: () => ({ width: host.clientWidth, height: host.clientHeight }),
})

// The plan, in millimetres: this screen, and the screen whose device id is 'phone' on its right
const here = approxSizeMm(innerWidth, innerHeight)
spatial.place({ x: 0, y: 0, ...here })
spatial.place({ x: here.width + 10, y: 40, width: 70, height: 150 }, 'phone')

trackHandoffSpatial(host, spatial)                             // data-gos-handoff* and --gos-handoff-* for your CSS
spatial.on('incoming', drawIncoming)                           // a card another screen is dragging towards this one

// Your drag feeds the controller, in coordinates relative to the host
const at = (e: PointerEvent) => {
  const r = host.getBoundingClientRect()
  return { x: e.clientX - r.left, y: e.clientY - r.top }
}
card.onpointerdown = (e) => { if (spatial.start(at(e))) card.setPointerCapture(e.pointerId) }
card.onpointermove = (e) => spatial.move(at(e))
card.onpointerup = (e) => void spatial.end(at(e))              // resolves to the send, or null: nothing left
card.onpointercancel = () => spatial.cancel()
```
<details>
<summary>With Mastok</summary>

```vue
<script setup lang="ts">
// `spatial` is created as in the plain example, with `size` returning the size of the screen area below
defineProps<{ handoff: Handoff; spatial: HandoffSpatial }>()

const screen = useTemplateRef<InstanceType<typeof MHandoffSpatial>>('screen')
const host = () => screen.value?.host ?? null
</script>

<template>
  <MHandoff :handoff="handoff" :band="false">
    <!-- the edge light, the card coming in from a neighbour and the landing -->
    <MHandoffSpatial ref="screen" :handoff="handoff" :spatial="spatial">
      <slot />
      <!-- its handle is dragged to an edge -->
      <MHandoffBar :handoff="handoff" :spatial="spatial" :host="host" expand="right" />
    </MHandoffSpatial>
  </MHandoff>
</template>
```

</details>
<!-- /example -->

- The card needs `touch-action: none`, or a finger scrolls the page instead of dragging.
- A device that is not placed has no neighbour: it stays a target you pick from a list.
- The plan is saved through `store` and shared with your other screens, including ones that join later. The last change wins
  (the larger text on a tie). It never goes to or comes from a bridge.
- You draw: light the edge, show the incoming card, and spring your card back when a `drop` has no result.
- A finger cannot pass the edge of the glass, so aiming starts `edgeZone` (72 px) before it and the speed counts.
- Release sends when the card is at least halfway into the zone, or moves towards the edge at `flingSpeed` or more. A
  throw from further away counts when its line lands on an edge with an online neighbour.
- A bar or chip of yours inside an edge zone: pass `aim: false` to `start` and `move` while the pointer is over it. No edge
  is aimed at there, and a release sends nothing through an edge. It holds for that position only.
- Sizes and placement are approximate (96 CSS px per inch, placed by eye). The position carried across is proportional to
  the edge: a hint to draw with.

**Screens that do not touch.** By default an edge only leads to a screen within 30 mm of it. With
`neighbours: { reach: 'direction' }` it leads to every online screen lying in that direction, however far, even one that
overlaps (windows are rarely tiled; an overlapping one counts for the direction its centre mostly lies in). That edge leads
somewhere over its whole length, and the position along it only chooses between several screens: the nearest takes the part
it faces, a farther one what still shows, and the parts that face nothing go to the span next to them. A screen beyond a
corner gets the free end of both edges (`corner`, 0.25 of the edge; 0 leaves it out). One wholly behind a nearer screen is
not offered.

**Placing them.** `screens()` lists what to draw, and `snap` keeps a dragged screen against the others.

<!-- example: handoff/placement -->
```ts
import { snap } from 'gesture-os/handoff'

// Your placing UI: every known screen, placed or not
spatial.on('screens', draw)
spatial.on('arrangement', () => draw(spatial.screens()))
draw(spatial.screens())

// A screen was dragged to (x, y), in mm
export function moved(screen: ScreenInfo, x: number, y: number) {
  const size = screen.placed ?? { width: 300, height: 190 }
  const rect = snap(spatial.arrangement(), screen.device, { ...size, x, y })
  spatial.place(rect, screen.device)                           // saved, and sent to your other screens
}
export const forget = (screen: ScreenInfo) => spatial.unplace(screen.device)
```
<details>
<summary>With Mastok</summary>

```vue
<script setup lang="ts">
defineProps<{ spatial: HandoffSpatial }>()
</script>

<template>
  <MHandoffPlacement :spatial="spatial" :snap="snap" />
</template>
```

</details>
<!-- /example -->

### Pairing by dragging across

The plan can fill itself. A drag that leaves one screen by an edge and comes in on another a moment later says they are
neighbours. It only proposes: the person answers on either screen.

<!-- example: handoff/pairing -->
```ts
import { watchEdgeEntries } from 'gesture-os/handoff'

watchEdgeEntries(host, spatial)                                // reports a drag that arrives over an edge

spatial.on('pairing', async (e) => {
  if (e.phase === 'exit') return                               // a drag left by an edge with no neighbour
  if (e.phase !== 'proposed') return question.close()          // accepted, declined or expired
  if (await question.open(`Place ${e.to.name} on the ${e.edge} of ${e.from.name}?`)) spatial.acceptPairing(e.id)
  else spatial.declinePairing(e.id)
})
```
<details>
<summary>With Mastok</summary>

```vue
<script setup lang="ts">
defineProps<{ handoff: Handoff; spatial: HandoffSpatial }>()
</script>

<template>
  <!-- `entries` wires the arriving drag; the question card is part of the component -->
  <MHandoffSpatial :handoff="handoff" :spatial="spatial" :entries="watchEdgeEntries">
    <slot />
  </MHandoffSpatial>
</template>
```

</details>
<!-- /example -->

- **Leaving.** A drag released through an edge with no placed neighbour sends an `exit` notice to your own screens (never a
  bridge) and emits `{ phase: 'exit', id, edge, pos }`, so you can say "bring it to the other screen". Nothing is
  transferred. Through an edge that has a neighbour, online or not, it is a normal send.
- **Arriving.** `watchEdgeEntries` reports a mouse, finger or pen whose first position is within 72 px of an edge and that
  then moves 6 px inward. It never calls `preventDefault`. Without it, call `spatial.entered({ edge, pos })`.
- The entry counts only within `pairWindow` (2.5 s) of the exit notice arriving, on the receiving screen's clock. When
  several screens report one, the first wins.
- **Proposal.** Both screens get the same `proposed` event. Neither placed: the source goes to the origin and the other next
  to it. One placed: the other goes next to it. Both: the entering one moves, and `moves` names it. The exit and entry
  positions face each other. No answer in `pairTtl` (15 s) is `expired`.
- `entryEdge` is not the opposite of `edge` when a screen is turned. Rotation is not modelled; you may warn.
- Accepting changes the plan as `place` does and tells the other screen. `pairPlacement()` gives the same geometry as a pure
  function, and `autoAccept` skips the question.
- What arrives is validated and bounded (one pending exit per screen, one entry per exit); malformed or stale messages are
  dropped.

### Windows of one computer

Windows can read where they are (`screenX`, `outerWidth`), so those of one computer need no placing.

<!-- example: handoff/windows -->
```ts
import { createHandoffSpatial, trackWindowPlacement } from 'gesture-os/handoff'

// One id per window, and one key shared by all the windows of this browser profile
const device = sessionStorage.getItem('device') ?? crypto.randomUUID()
sessionStorage.setItem('device', device)
const desktop = localStorage.getItem('desktop') ?? crypto.randomUUID()
localStorage.setItem('desktop', desktop)

const spatial = createHandoffSpatial({
  handoff, transport, device, desktop,
  size: () => ({ width: host.clientWidth, height: host.clientHeight }),
  neighbours: { reach: 'direction' },                          // windows of a desktop are rarely tiled
})
trackWindowPlacement(spatial)                                  // places each window where it really is
```
<!-- /example -->

- `desktop` must be the same for the windows of one computer, and `device` different for each.
- `trackWindowPlacement` places this window once an online screen announced the same key, then follows it by polling every
  second (no event reports a window move). It stops with `spatial.destroy()` or the function it returns. Other devices are
  never moved.
- `windowPlacement(win?, { ppi, content })` returns the window's rectangle in mm, or `null`, and never throws. The Window Management API
  (`getScreenDetails()`) is not used.

### Bridges between accounts

Over a relay, a screen of another account can be connected for as long as both stay open. The pairing of accounts belongs to
the transport ([Relay › Bridges](relay.md#bridges)): codes, nearby screens, limits. Handoff only adds the link and its
reader.

<!-- example: handoff/bridge -->
```ts
import { createHandoff, relayTransport, bridgeLink, readBridgeCode } from 'gesture-os/handoff'

const transport = relayTransport('/api/gos', { name: 'Ann’s laptop' })   // your server mounts the relay there
const handoff = createHandoff({ transport })

// One side shows a code, to type or to scan as a QR you draw
export async function offer() {
  const r = await transport.bridge.offer()
  if (r.ok) showCode(r.code, bridgeLink(location.href, r.code))
}

// The other side opens the link, or types the code into readBridgeCode()
const code = readBridgeCode(location.href)
if (code) void transport.bridge.join(code)

// The side that showed the code is asked
transport.bridge.on('request', async ({ id, from }) => {
  if (await ask(`${from.user ?? from.name} wants to connect`)) await transport.bridge.accept(id)
  else await transport.bridge.decline(id)
})
```
<details>
<summary>With Mastok</summary>

```vue
<script setup lang="ts">
const props = defineProps<{ transport: RelayTransport }>()
const linkBase = location.href.split('#')[0]
</script>

<template>
  <!-- show a code, type one, or pick a screen nearby -->
  <MBridgePanel :bridge="props.transport.bridge" :link-base="linkBase" />
  <!-- the question asked to the side that showed the code -->
  <MBridgeRequests :bridge="props.transport.bridge" />
</template>
```

</details>
<!-- /example -->

Once open, a bridge's screens appear in `targets()` and may send back. The default `accept` takes their views without
asking again.

### From a key or a gesture

With `os` (or `commands`), the handoff registers `handoff.send`, `handoff.copy` and `handoff.cancel`, and the spatial
controller `handoff.throw` and its variants. A key, a gesture or a hand pose can then start a transfer.

<!-- example: handoff/commands -->
```ts
import { createCommands, attachKeys } from 'gesture-os'
import { createHandoff, createHandoffSpatial } from 'gesture-os/handoff'

const os = createCommands({
  bindings: {
    'handoff.send': ['key:Mod+Alt+S'],
    'handoff.throwLeft': ['key:Mod+Alt+ArrowLeft'],
    'handoff.throwRight': ['key:Mod+Alt+ArrowRight'],
  },
})
attachKeys(window, os)

const handoff = createHandoff({ transport, os })               // registers handoff.send, copy and cancel
const spatial = createHandoffSpatial({                         // registers handoff.throw*
  handoff, transport, os, device: 'desk',
  size: () => ({ width: host.clientWidth, height: host.clientHeight }),
})

os.run('handoff.copy')                                         // no `to`: works when there is one target
spatial.throwTo('left', { mode: 'copy' })                      // the same without commands
```
<!-- /example -->

`to` is optional when there is one target. Each command returns `false` when it did nothing, so the trigger can fall
through to another one.

### The hand throws

A hand flick sends the view to the screen on that side, with no drag. Bind it to `handoff.throw`, which reads the
`direction` of the flick:

```json
{ "bindings": {
    "handoff.throw": ["hand:flick"],
    "handoff.throwRight": ["key:Mod+Alt+ArrowRight"],
    "handoff.throwLeft": ["key:Mod+Alt+ArrowLeft"]
} }
```

- The hands need `hands.use('wall')`, which raises `hand:flick`, and `bindHands(hands, os)`.
- A flick to the right of the picture goes to the right neighbour. A mirrored camera swaps the sides.
- Another trigger fits a fixed edge, such as `"handoff.throwRight": ["hand:thumbupHold"]`.
- `hand:flick` is the only swipe trigger.
- `spatial.throwTo(edge, { pos, mode, view })` returns `false` when nothing was offered: no online neighbour there, a
  drag is on, that screen does not take the kind, or the view is already being sent. When it returns `true`, what
  follows is the same as a drag: `aim`, then `drop`, which also reports a failure found later (too big to send, refused
  by the other screen).

### Notes

A note is a small block of text and freehand strokes that a screen keeps and sends like a view. It is a light view of kind
`'note'`, so receiving one never touches settings, menus or windows, and your calls for the app's view do not change. Give
`createNotes` the app's own handoff: two handoffs on one transport do not work together.

> [!NOTE]
> Under the npm tag `next`.

<!-- example: handoff/notes -->
```ts
import { createNotes } from 'gesture-os/handoff'

const store: NotesStore = {
  load: () => JSON.parse(localStorage.getItem('notes') ?? 'null'),
  save: (data) => localStorage.setItem('notes', JSON.stringify(data)),
}
const notes = createNotes({ handoff, name: 'Desk', store })    // the app's handoff, not a second one
notes.on('change', draw)
notes.on('received', ({ note, from }) => toast(`${from.name}: ${note.text}`))

export async function sendNewNote() {
  const note = notes.create({ text: 'Call Léa back' })
  const [first] = notes.targets()                              // the screens that accept notes
  if (!note || !first) return
  const [result] = await notes.send(note.id, first.id)         // one result per screen
  if (!result.ok) toast(result.code ?? result.reason)          // the note stayed here
}
```
<details>
<summary>With Mastok</summary>

```vue
<script setup lang="ts">
const props = defineProps<{ handoff: Handoff }>()

const store = notesLocalStore()
const notes = createNotes({ handoff: props.handoff, name: 'Desk', store, preview: (note) => notePreview(note) })
void store.adopt(notes)                                        // takes back the notes of closed tabs
onUnmounted(() => notes.destroy())

const layer = useTemplateRef<InstanceType<typeof MNotes>>('layer')
</script>

<template>
  <MHandoff :handoff="handoff" :band="false">
    <MNotes ref="layer" :notes="notes" :handoff="handoff" />
    <!-- a "new note" button next to the handoff handle -->
    <MHandoffBar :handoff="handoff" :notes="notes" expand="right" @note="(n) => layer?.focus(n.id)" />
  </MHandoff>
</template>
```

</details>
<!-- /example -->

- **A note** is `{ id, text, strokes, at, pinned, page, author, from, t }`. `text` is plain text, never HTML (control
  characters other than line breaks and tabs are removed). `at` is the top-left corner as shares of the host; keep the note
  whole in view when you draw it. `stroke(id, [x0, y0, x1, y1…])` draws, in 0..1 of the note's box.
- **Pinning.** `pin(id, page?)` sticks a note, on a page of your app if you pass one. A pinned note does not move, and
  sending it sends a copy. `create({ page })` makes one already pinned.
- **Sending** takes one screen or several and resolves with one result per screen. A move removes the note once every screen
  answered, if at least one confirmed (several screens each get a copy first). It stays with `mode: 'copy'`, when pinned, or
  when it was edited or drawn on while on its way. Further sends wait their turn.
- **Receiving.** A new note lands near the middle. One sent back keeps its id: text and strokes are replaced, place, pin,
  page and author are kept.
- **Refusing.** `canReceive(note, ctx)` refuses what you do not want; `accept` of the handoff still decides who may send.
  The sender keeps the note and reads `code`: `invalid` (including a note over the limits below), `refused`, `sender-limit`
  or `limit` (30 notes there already). The source's `transfer` event and `spatial.end` carry it too, and screens of
  0.9.0-rc.12 give it as well. Without a `code`, the reason is a timeout, a screen that left, or another failure.
- **Reply.** `reply(id)` sends it back to whoever sent it: that peer while it is online, else the only screen with the same
  name (a peer id does not survive a reload). Otherwise, or for a note made here, `no-target`.
- **Keeping.** `store.load()` is read once and `save(data)` called after each change. Errors are logged and damaged entries
  left out. `restore(data)` takes what another tab wrote, without saving back.

A note can also be dragged to an edge. `aim(id)` names the note the next transfer carries, and `notes.view` is the view to
give the spatial controller. The `preview(note)` option gives the picture shown on the target meanwhile (a `data:image/`
URL of at most 64 KB).

<!-- example: handoff/notes-drag -->
```ts
// The header of a note is dragged to a neighbouring screen
header.onpointerdown = (e) => {
  const mode = notes.aim(noteId)                               // 'move', or 'copy' when the note is pinned
  if (mode && spatial.start(at(e), { view: notes.view, mode })) header.setPointerCapture(e.pointerId)
}
header.onpointermove = (e) => spatial.move(at(e))
header.onpointerup = async (e) => {
  await spatial.end(at(e))
  notes.aim(null)
}
header.onpointercancel = () => {
  spatial.cancel()
  notes.aim(null)
}
```
<!-- /example -->

Open [`examples/notes/`](../examples/notes/) in two tabs.

### Cursor crossing (experimental)

The mouse of one screen goes on to the neighbouring screen of the plan, and hovers, clicks, drags and scrolls there as a
guest cursor. Each screen keeps its own view. It is mouse only: the keyboard is not sent.

> [!NOTE]
> Experimental, under the npm tag `next`.

<!-- example: handoff/crossing -->
```ts
import { createCursorCrossing, attachCursorCrossing } from 'gesture-os/handoff'

// Every screen runs this: it sends its own mouse out and receives the others'
const crossing = createCursorCrossing({
  transport, spatial,
  size: () => ({ width: innerWidth, height: innerHeight }),
})
const binding = attachCursorCrossing(crossing)                 // the DOM side: mouse, Pointer Lock, guest events

crossing.on('edge', drawHint)                                  // the mouse is against an edge that leads out
crossing.on('away', (away) => showAway(away?.name ?? null))    // it is on another screen
crossing.on('guest', () => drawCursors(crossing.guests()))     // other people's cursors on this screen
```
<details>
<summary>With Mastok</summary>

```vue
<script setup lang="ts">
const props = defineProps<{ transport: Transport; spatial: HandoffSpatial }>()

const crossing = createCursorCrossing({
  transport: props.transport,
  spatial: props.spatial,
  size: () => ({ width: innerWidth, height: innerHeight }),
})
const binding = attachCursorCrossing(crossing)
onUnmounted(() => {
  binding.destroy()
  crossing.destroy()
})
</script>

<template>
  <!-- the guests' cursors, the hint at the edge and the notice while the mouse is away -->
  <MCrossing :crossing="crossing" />
</template>
```

</details>
<!-- /example -->

- **Leaving.** Hold the mouse for 150 ms against an edge that leads to an online screen of the plan, with no button down.
  The mouse is then captured (Pointer Lock), the other screen is asked, and your movements drive the guest cursor.
- **Coming back.** Push the guest cursor 30 px against the edge it came through, press Escape, or call `back()`. The other
  screen can send it home with `dismiss()`.
- **Make the window full screen (or kiosk).** In a smaller window the mouse leaves the page instead of crossing.
- The browser may refuse the capture without a recent click. The state is then `blocked`: say "click to cross". That click
  crosses and reaches nothing else. No click is needed after coming back by the edge; one is after Escape. This depends on
  the browser.
- Without Pointer Lock (`binding.supported` is false) nothing leaves, and guests are still received.
- If you draw the guests' cursors yourself, give them `pointer-events: none`.
- While away, your mouse events do not reach your page (`mute`). Your keyboard still types in it; Escape releases.
- **Who may enter.** By default only your own screens (`accept`). Whoever you let in can click anything on your screen: widen
  it only for people you would hand your mouse to. `send: false` keeps your own cursor at home.
- A guest cannot open a native `select`, type in a field, click inside an iframe, trigger real `:hover` or `:active` styles
  (style `[data-gos-air]` too) or do anything that needs a user gesture. If your code calls `el.setPointerCapture`, use
  `capturePointer` instead. All of these come from the [air pointer](virtual-pointer.md#on-the-page-the-air-pointer).

It was checked in two windows of one Chromium on a virtual display, with a real mouse under Pointer Lock. Other browsers, two
physical screens, a touchpad, a network transport and a refused first crossing have not been tried. The page is
[`examples/crossing/`](../examples/crossing/).

## Complete example

One app with a document card: relay, saved plan and notes, pairing, windows, a question for other accounts, errors, and the
experimental crossing.

<!-- example: handoff/complete -->
```ts
import {
  createHandoff, createHandoffSpatial, createNotes, createCursorCrossing, attachCursorCrossing,
  relayTransport, trackHandoffSpatial, trackWindowPlacement, watchEdgeEntries,
} from 'gesture-os/handoff'
import { createCommands, attachKeys } from 'gesture-os'

// Stable ids: `device` per window, `desktop` shared by the windows of this browser
const keep = (storage: Storage, key: string) => {
  const value = storage.getItem(key) ?? crypto.randomUUID()
  storage.setItem(key, value)
  return value
}
const device = keep(sessionStorage, 'device')
const desktop = keep(localStorage, 'desktop')
const stored = (key: string) => ({
  load: () => JSON.parse(localStorage.getItem(key) ?? 'null'),
  save: (value: unknown) => localStorage.setItem(key, JSON.stringify(value)),
})
const size = () => ({ width: host.clientWidth, height: host.clientHeight })

const transport = relayTransport('/api/gos', { name: document.title })
const os = createCommands({ bindings: { 'handoff.throwRight': ['key:Mod+Alt+ArrowRight'] } })
attachKeys(window, os)

const handoff = createHandoff({
  transport, os, size, timeoutMs: 30_000,
  accept: (offer) => offer.peer.kind === 'own' || ui.ask(`Take the ${offer.kind} from ${offer.peer.name}?`),
})
handoff.register(card, {
  kind: 'doc',
  serialize: () => doc.export(),
  hydrate: (content) => doc.import(content),                   // check what another account sends
  close: () => doc.clear(),
})
handoff.on('transfer', (t) => {
  if (t.phase === 'failed') ui.toast(`Not sent: ${t.message ?? t.reason}`)
})

// Screens side by side: the plan, the edges, pairing, the windows of this computer
const spatial = createHandoffSpatial({
  handoff, transport, os, device, desktop, size,
  store: stored('screens'),
  neighbours: { reach: 'direction' },
})
trackHandoffSpatial(host, spatial)
watchEdgeEntries(host, spatial)
trackWindowPlacement(spatial)
spatial.on('pairing', async (e) => {
  if (e.phase !== 'proposed') return
  if (await ui.ask(`Place ${e.to.name} on the ${e.edge} of ${e.from.name}?`)) spatial.acceptPairing(e.id)
  else spatial.declinePairing(e.id)
})

// The view is dragged by its card
const at = (e: PointerEvent) => {
  const r = host.getBoundingClientRect()
  return { x: e.clientX - r.left, y: e.clientY - r.top }
}
card.style.touchAction = 'none'
card.onpointerdown = (e) => { if (spatial.start(at(e))) card.setPointerCapture(e.pointerId) }
card.onpointermove = (e) => spatial.move(at(e))
card.onpointerup = (e) => void spatial.end(at(e))
card.onpointercancel = () => spatial.cancel()

// Notes and the cursor crossing use the same handoff, transport and plan (both only under `next`)
const notes = createNotes({ handoff, name: document.title, store: stored('notes') })
notes.on('change', ui.notes)
const crossing = createCursorCrossing({ transport, spatial, size: () => ({ width: innerWidth, height: innerHeight }) })
attachCursorCrossing(crossing)
```
<details>
<summary>With Mastok</summary>

```vue
<script setup lang="ts">
import { onMounted, onUnmounted, ref, useTemplateRef } from 'vue'
import {
  attachCursorCrossing, createCursorCrossing, createHandoff, createHandoffSpatial, createNotes,
  relayTransport, snap, trackWindowPlacement, watchEdgeEntries, type Arrangement,
} from 'gesture-os/handoff'
import { createCommands, attachKeys } from 'gesture-os'
import {
  MBridgeDialog, MBridgeRequests, MCrossing, MHandoff, MHandoffBar, MHandoffPlacement, MHandoffSpatial,
} from 'mastok/handoff'
import { MNotes, notePreview, notesLocalStore } from 'mastok/notes'

const keep = (storage: Storage, key: string) => {
  const value = storage.getItem(key) ?? crypto.randomUUID()
  storage.setItem(key, value)
  return value
}
const screen = useTemplateRef<InstanceType<typeof MHandoffSpatial>>('screen')
const layer = useTemplateRef<InstanceType<typeof MNotes>>('layer')
const view = useTemplateRef<HTMLElement>('view')
const host = () => screen.value?.host ?? null
const size = () => ({ width: host()?.clientWidth ?? innerWidth, height: host()?.clientHeight ?? innerHeight })

const text = ref(localStorage.getItem('text') ?? '')
const bridging = ref(false)
const placing = ref(false)

const transport = relayTransport('/api/gos', { name: document.title })
const os = createCommands({ bindings: { 'handoff.throwRight': ['key:Mod+Alt+ArrowRight'] } })
const keys = attachKeys(window, os)
const handoff = createHandoff({
  transport, os, size, timeoutMs: 30_000,
  accept: (offer) => offer.peer.kind === 'own' || confirm(`Take the ${offer.kind} from ${offer.peer.name}?`),
})
const spatial = createHandoffSpatial({
  handoff, transport, os, size,
  device: keep(sessionStorage, 'device'),
  desktop: keep(localStorage, 'desktop'),
  neighbours: { reach: 'direction' },
  store: {
    load: () => JSON.parse(localStorage.getItem('screens') ?? 'null') as Arrangement | null,
    save: (plan) => localStorage.setItem('screens', JSON.stringify(plan)),
  },
})
const stopWindows = trackWindowPlacement(spatial)
const store = notesLocalStore()
const notes = createNotes({ handoff, name: document.title, store, preview: (note) => notePreview(note) })
void store.adopt(notes)
const crossing = createCursorCrossing({ transport, spatial, size: () => ({ width: innerWidth, height: innerHeight }) })
const binding = attachCursorCrossing(crossing)

const saveText = () => localStorage.setItem('text', text.value)

onMounted(() => handoff.register(view.value!, {
  kind: 'doc',
  serialize: () => text.value,
  hydrate: (content) => { text.value = String(content); saveText() },
  close: () => { text.value = ''; localStorage.removeItem('text') },
}))
onUnmounted(() => {
  binding.destroy()
  crossing.destroy()
  notes.destroy()
  stopWindows()
  spatial.destroy()
  handoff.destroy()
  keys()
  os.destroy()
  transport.close()
})
</script>

<template>
  <button @click="bridging = true">Connect another account</button>
  <button @click="placing = !placing">Place the screens</button>
  <MHandoffPlacement v-if="placing" :spatial="spatial" :snap="snap" />

  <MHandoff :handoff="handoff" :band="false">
    <MHandoffSpatial ref="screen" :handoff="handoff" :spatial="spatial" :entries="watchEdgeEntries">
      <textarea ref="view" v-model="text" @change="saveText" />
      <MNotes ref="layer" :notes="notes" :handoff="handoff" />
      <MHandoffBar
        :handoff="handoff" :spatial="spatial" :host="host" :notes="notes" expand="right"
        @note="(n) => layer?.focus(n.id)"
      />
    </MHandoffSpatial>
  </MHandoff>

  <MBridgeDialog v-model="bridging" :bridge="transport.bridge" />
  <MBridgeRequests :bridge="transport.bridge" />
  <MCrossing :crossing="crossing" />
</template>
```

</details>
<!-- /example -->

## With Mastok

[Mastok](https://mastok.gesture-os.com/) draws what this library only reports.

| Component | What it draws and does |
| --- | --- |
| [`MHandoff`](https://mastok.gesture-os.com/) | A chip per target (move or copy) and notices for what was sent, received or failed |
| [`MHandoffBar`](https://mastok.gesture-os.com/) | A handle to drag the view, the move / copy choice and the targets; with `spatial` and `host`, the handle drags to edges; with `notes`, a new-note button |
| [`MHandoffSpatial`](https://mastok.gesture-os.com/) | The lit edge, the card coming in, the landing and the pairing question |
| [`MHandoffPlacement`](https://mastok.gesture-os.com/) | The plan of screens, dragged into place |
| [`MHandoffRipple`](https://mastok.gesture-os.com/) | A ripple from the point or edge where something left or arrived |
| [`MBridgePanel`, `MBridgeDialog`, `MBridgeRequests`](https://mastok.gesture-os.com/) | Showing and typing a code, nearby screens, and the request to answer |
| [`MNotes`](https://mastok.gesture-os.com/) (`mastok/notes`) | The notes: moving, drawing, pinning, sending, replying |
| [`MCrossing`](https://mastok.gesture-os.com/) | The guest cursors, the hint at the edge and the notice while away |

The components come from `mastok/handoff` unless said otherwise. You still create the controllers, register your views and
decide who is accepted.

## Reference

### `createHandoff(options)`

| Option | Default | |
| --- | --- | --- |
| `transport` | required | The link to the other screens |
| `os`, `layout`, `panels` | none | Parts that travel: `snapshot()` / `restore()` |
| `commands` | `os` if it has `command` | Where `handoff.send` (`{ to?, mode? }`), `handoff.copy` and `handoff.cancel` register |
| `accept(offer)` | `own` and `bridge` peers | `offer`: `{ id, mode, peer, kind, state, via? }`; may be async |
| `size()` | none | Size of the view, put in the state |
| `timeoutMs` | 8000 | Wait for the other screen's answer |
| `now`, `setTimer`, `clearTimer` | platform | For tests |

| Method | |
| --- | --- |
| `register(key, view)` | Declares a view; returns the unregister function. A view without `kind` throws |
| `targets(view?)` | `{ id, name, kind, kinds, meta? }[]`; `view` is a registered key |
| `send(id, { mode, view, via, id })` | Resolves a result; `mode` is `'move'` by default |
| `copy(id, { view })` | `send` with `mode: 'copy'` |
| `cancel(transferId?)` | Cancels one transfer, or all |
| `view(key?)` | The registered view, or the one taken by default, or `null` |
| `capture(view?, ctx?)` | The state without sending; throws when no view can be taken |
| `apply(state, { mode, source, view })` | Puts a state back; throws on something that is not a state, or with no view for its kind |
| `on(event, fn)` | Returns unsubscribe |
| `destroy()` | Cancels and unsubscribes. The transport stays open |

| View field | |
| --- | --- |
| `kind` | What the content is; a screen only receives the kinds it registered (the first registered view of the kind takes it) |
| `serialize({ mode, target })` | The content, as JSON; may be async |
| `hydrate(content, { mode, source, state, via? })` | Receives it; throwing refuses the transfer with `failed` and the error's message |
| `close({ target, id })` | Source, after a confirmed move |
| `parts` | `true` (default), `false`, or a list of `'settings'`, `'layout'`, `'panels'` |
| `implicit` | `false`: only used when named |
| `preview()` | A `data:image/` URL of at most 64 KB, shown on the target during a drag |
| `refusalCode(message)` | Names the other screen's refusal |

| Event | When | Handler gets |
| --- | --- | --- |
| `targets` | Either target list changed | The default list |
| `transfer` | Each change, on both sides | `{ id, role: 'source' \| 'target', mode, peer, kind, phase, reason?, message?, code?, via? }`; `phase`: `offering` (source), `receiving` (target), `done`, `failed`, `cancelled` (source) |
| `received` | Target, after the view is applied | `{ id, mode, peer, kind, state, via? }` |
| `sent` | Source, after the other screen confirmed (after `close()`) | `{ id, mode, peer, kind }` |

A result is `{ ok: true, id, mode }` or `{ ok: false, id, reason, message?, code? }`. `message` is free text, possibly
technical. `reason` is one of `no-view`, `no-target` (not a target, or it left), `unsupported-kind`, `busy`, `refused`,
`timeout`, `cancelled`, `failed`, `too-big` (over `transport.maxBytes`, or not JSON). The state is
`{ v: 1, kind, content, settings, layout, panels, size }`.

### `createHandoffSpatial(options)`

| Option | Default | |
| --- | --- | --- |
| `handoff`, `transport` | required | |
| `device` | required | This screen's id, kept across reloads |
| `size()` | required | Size of the view host in px; drag positions are relative to it |
| `store` | none | `{ load(), save(plan) }`, may be async |
| `neighbours` | `{ gap: 30, reach: 'touch', corner: 0.25 }` | Which screens an edge leads to |
| `edgeZone` | 72 | px from an edge where aiming starts |
| `flingSpeed` | 1.2 | px/ms that counts as a throw |
| `previewHz` | 30 | Previews sent to the target per second, at most |
| `sizeMm()` | `approxSizeMm(size())` | This screen's real size, sent when pairing |
| `desktop` | none | Same key for the windows of one computer (128 characters at most) |
| `autoAccept` | `false` | Apply a pairing without asking |
| `pairWindow` / `pairTtl` | 2500 / 15000 ms | |
| `commands`, `os` | `os` if it has `command` | Where `handoff.throw*` register |
| `now`, `setTimer`, `clearTimer` | platform | For tests |

| Method | |
| --- | --- |
| `arrangement()`, `setArrangement(plan)` | The plan; setting saves it and sends it to your screens (an invalid one is ignored) |
| `place(rect, device?)`, `unplace(device?)` | One screen, this one by default |
| `screens()` | `{ device, peer, name, placed, self, desktop }[]`: placed ones, and online ones not placed yet |
| `neighbours()` | This screen's, with `peer: null` when offline (not a drop target) |
| `start(at, { view, mode, aim })` | Starts a drag; `false` if one is on or no view can be taken |
| `move(at, { mode, aim })`, `cancel()` | |
| `end(at?)` | Resolves the transfer result, or `null` when nothing was sent |
| `throwTo(edge, { pos, mode, view })` | Sends without a drag |
| `aim`, `pairing`, `desktop` | Current values, or `null` |
| `entered({ edge, pos })` | The other half of a pairing drag |
| `acceptPairing(id)`, `declinePairing(id)` | `false` when `id` is not the current proposal |
| `on(event, fn)`, `destroy()` | |

| Event | When | Handler gets |
| --- | --- | --- |
| `arrangement` | The plan changed | `Arrangement` |
| `screens` | A screen came, left or moved | `ScreenInfo[]` |
| `aim` | Each move of a drag, or a throw | `{ at, edge, pos, progress, target, mode, velocity }` or `null`; `progress` 0 to 1 at the edge |
| `incoming` | Another screen drags a card here | `{ id, from, edge, pos, progress, mode, kind, image }`, `edge` being mine; `null` when it left, was dropped, or 2 s without news |
| `drop` | End of every drag or throw | `{ result, aim, velocity }` |
| `pairing` | A pairing gesture | `exit`: `{ id, edge, pos }`; `proposed`, `accepted`, `declined`, `expired`: `{ id, from, to, edge, entryEdge, rects, moves }`, `from` and `to` being `{ device, peer, name }`, `rects` in mm |
| `destroy` | `destroy()` | `null` |

The commands are `handoff.throw` (`{ edge, pos?, mode?, view? }`, or `direction: 'left' | 'right'` instead of `edge`;
`pos` 0.5 by default), `handoff.throwCopy`, and `handoff.throwLeft`, `throwRight`, `throwTop`, `throwBottom` with their
`throwCopyLeft`… forms.

### The plan and DOM helpers

The plan is `{ v: 1, t, screens: { [device]: { x, y, width, height } } }` in millimetres, origin top left, y down.

| Export | |
| --- | --- |
| `place(plan, device, rect, now)`, `unplace(plan, device, now)` | A new plan |
| `neighbours(plan, device, opts)` | `{ device, edge, from, to, map(pos) }[]`: the span of my edge that touches, and my position mapped to theirs |
| `neighbourAt(plan, device, edge, pos, opts?)` | The one at that point, if any |
| `snap(plan, device, rect, { within: 25 })` | Aligns with or touches nearby screens, never overlaps |
| `approxSizeMm(width, height, { ppi: 96 })` | Pixels to millimetres |
| `readArrangement(value)` | The plan in a value from a network or a storage, bounded, or `null` |
| `isArrangement(value)` | Whether it is one |
| `emptyArrangement()`, `opposite(edge)`, `MAX_SCREENS` | 64 screens at most |
| `pairPlacement(plan, { from, to })` | `{ rects, moves }`; each side is `{ device, edge, pos, mm }` |
| `validMm`, `MAX_SCREEN_MM` | Bounds a size in mm (10 000) |
| `trackHandoffSpatial(el, spatial)` | Writes the attributes below; returns cleanup |
| `watchEdgeEntries(el, spatial, { edgeZone: 72, inward: 6 })` | Passive pointer listeners for pairing |
| `windowPlacement(win?, { ppi, content: true })` | A window's rectangle in mm, or `null` |
| `trackWindowPlacement(spatial, { win, intervalMs: 1000, tolerance: 4, ppi, content })` | Follows this window; returns stop |
| `bridgeLink(baseUrl, code)` | `<base>#gos-bridge=CODE`; throws on a bad code |
| `readBridgeCode(text)` | The code typed (any case, spaces, dashes) or in a link, or `null` |
| `MAX_PREVIEW_IMAGE` | 64 × 1024 |

| Attribute or property of `trackHandoffSpatial` | |
| --- | --- |
| `data-gos-handoff` | `idle`, `aiming`, `incoming` |
| `data-gos-handoff-edge`, `data-gos-handoff-mode` | The edge, `move` or `copy` |
| `--gos-handoff-progress`, `--gos-handoff-pos` | 0 to 1 |
| `--gos-handoff-x`, `--gos-handoff-y` | The pointer in px, while aiming |
| `--gos-handoff-vx`, `--gos-handoff-vy` | px/ms |

### `createNotes(options)`

Options: `handoff` (required), `name` (author shown elsewhere), `store`, `canReceive(note, ctx)`, `preview(note)`, `now`,
`newId`.

| Method | |
| --- | --- |
| `list()`, `get(id)` | The notes; `list()` is the same array until it changes |
| `create({ text, at, page })` | The note, or `null` |
| `edit(id, { text })`, `move(id, at)`, `close(id)` | `move` is `false` while pinned |
| `stroke(id, points)`, `undoStroke(id)`, `clearStrokes(id)` | At least two points |
| `pin(id, page?)`, `unpin(id)` | |
| `targets()` | Screens that accept notes |
| `send(id, to \| to[], { mode })`, `reply(id)` | Results with `to`, `note` and, when refused, `code` |
| `view`, `aim(id)` | For a drag: `'move'`, `'copy'` when pinned, `null` if unknown; `aim(null)` clears |
| `snapshot()`, `restore(data)` | What `save` gets, and its reverse |
| `on(event, fn)`, `destroy()` | |

| Event | Handler gets |
| --- | --- |
| `change` | The notes |
| `received` | `{ note, from, via?, updated }` |
| `sent` | `{ note, to, mode }`, one per screen, dragged notes included |
| `refused` | `{ from, reason }`: `invalid`, `refused`, `sender-limit`, `limit` |

`NOTE_LIMITS`: 1000 characters (code points), 200 strokes and 4000 points per note, 30 notes a screen, 3 notes received from
one sender and still here (an update does not count), author names of 80 and page ids of 128 characters. A note received
over a limit is refused, not cut. `NOTE_KIND` is `'note'`.

### `createCursorCrossing(options)`

| Option | Default | |
| --- | --- | --- |
| `transport`, `spatial`, `size()` | required | `size`: this viewport in px |
| `enabled`, `send` | `true` | Everything; my own cursor leaving |
| `accept` | own screens | `false`, or `(peer) => boolean` |
| `name`, `color` | the transport's name, a colour from its id | On the other screen |
| `edgeZone` / `trigger` / `dwell` | 48 px / 2 px / 150 ms | Where the hint starts, what counts as against the edge, how long |
| `rearm` | 12 px | To come back from the edge before crossing again |
| `speed` / `inset` | 1 / 6 px | Guest movement per px; where it appears |
| `push` | 30 px | Against the entry edge to go back (not counted with a button held, or for a drag along the edge) |
| `hz` | 50 | Moves sent per second, at most |
| `askTimeout` / `guestTtl` | 1500 / 6000 ms | Waiting for an answer; removing a silent guest |
| `maxGuests` | 8 | One cursor per screen |
| `busy()` | none | `true` while the crossing must wait (a drag of yours; a view being dragged already waits) |
| `now`, `setTimer`, `clearTimer` | platform | For tests |

`attachCursorCrossing(crossing, options)` returns `{ supported, locked, pointerOf(id), destroy() }`. Options: `window`,
`document`, `lock` (the element locked, the document by default), `air(guest)` (options of the guest's air pointer), `wheel`
(`true`: guests scroll), `mute` (`true`). Destroying the crossing destroys the binding, not the reverse. Guests skip
`[data-gos-no-air]`.

| State | |
| --- | --- |
| `idle` | Nothing near |
| `near` | In the zone of an edge that leads out |
| `ready` | The dwell is over: capture the mouse, then `start()` |
| `blocked` | The capture was refused; a click is needed |
| `asking` | The other screen is being asked |
| `away` | The cursor is there |

| Method or property | |
| --- | --- |
| `state`, `edge`, `away`, `dwell`, `enabled`, `enable(on)` | |
| `hover(at, { pressed })`, `start()`, `block()` | Leaving, when you drive it without the binder |
| `move(dx, dy)`, `down({ button, mods })`, `up()`, `wheel(dx, dy)`, `back()` | While asking or away |
| `guests()`, `dismiss(id?)` | `{ id, peer, name, color, edge, x, y, down, button }[]` |
| `on(event, fn)`, `destroy()` | |

| Event | Handler gets |
| --- | --- |
| `state` | `{ state, was }` |
| `edge` | `{ edge, pos, progress, against, dwelling, target }` or `null`; draw a filling line from `dwelling` |
| `ready` | The edge |
| `away` | `{ id, peer, name, device, edge, pos }` or `null` |
| `end` | `{ reason, away }`: `back`, `returned`, `refused`, `timeout`, `gone`, `off` |
| `guests` | The list, when someone comes or leaves (not on moves) |
| `guest` | `{ type, guest }`: `enter`, `move`, `up`; `down` adds `button`, `mods`; `wheel` adds `dx`, `dy`; `leave` adds `reason` (`left`, `returned`, `dismissed`, `gone`, `timeout`, `off`) |
| `destroy` | `null` |

It talks on the `cursor` channel of the transport (`CHANNEL_CURSOR`).

### Types

`Handoff`, `HandoffOptions`, `HandoffView`, `HandoffPart`, `HandoffState`, `HandoffMode`, `HandoffEvents`, `Part`, `Target`,
`IncomingOffer`, `TransferResult`, `TransferEvent`, `TransferPhase`, `FailReason`, `Via`, `SerializeContext`,
`HydrateContext`; `HandoffSpatial`, `SpatialOptions`, `SpatialEvents`, `ScreenInfo`, `SpatialNeighbour`, `Aim`, `Incoming`,
`DropEvent`, `ArrangementStore`, `PairingEvent`, `PairingProposal`; `Arrangement`, `PlacedScreen`, `Edge`, `Neighbour`,
`NeighbourOptions`; `Note`, `NoteStroke`, `Notes`, `NotesOptions`, `NotesStore`, `NotesEvents`, `NoteSendResult`,
`NoteRefusal`; `CursorCrossing`, `CrossingOptions`, `CrossingState`, `CrossingEvents`, `CrossingEdge`, `CrossingAway`,
`CrossingGuest`, `GuestEvent`, `CrossingBinding`.

The transports are re-exported from `gesture-os/handoff` too: `createMemoryHub()` (in one process, for tests and demos),
`broadcastTransport()` (the tabs and windows of one browser; a closed or crashed tab leaves the list), `relayTransport()`
(other devices, through your server), `socketTransport()` (fast links on a local network through a hub you run, without accounts, [Socket link](relay.md#socket-link))
and `directTransport()` (a [direct path](relay.md#direct-path)). The wire protocol is in [SPEC.md](../SPEC.md).

The same reference in the browser: [gesture-os.com/docs/#/handoff](https://gesture-os.com/docs/#/handoff).

## Rules and limits

- The receiving screen needs a view of the same `kind` registered, or it is not a target.
- What arrives comes from a network: check it in `hydrate`, above all from a bridge. Your server, not the page, decides
  who is on your account.
- On a move the order is `close()`, `sent`, `transfer` done, then the promise resolves. On the target: `transfer`
  receiving, `hydrate`, the parts, `transfer` done, `received`.
- A retried offer is confirmed again and applied once (the last 64 are remembered).
- The library keeps nothing: the plan and the notes live in your stores, and a transfer is lost if the screen closes.
- Screen rotation is not modelled, and the Window Management API is not used.
- The cursor crossing does not send the keyboard.

---

<div align="center">

[← Arranging the layout](layout-arrange.md) &nbsp;·&nbsp; [Docs home](README.md) &nbsp;·&nbsp; [Presence →](presence.md)

</div>
