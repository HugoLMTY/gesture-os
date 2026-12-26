<div align="center">

<img src="media/brand/icons/presence.svg" width="72" alt="" />

# Presence

**Several people on the same view: who is there, their role, their pointer, whose view to follow, shared settings and a shared document.**

<code>import { createPresence, createShared, createSimulation } from 'gesture-os/presence'</code>

[Minimal](#minimal) · [Roles](#roles) · [Audience](#who-is-in-a-session) · [Shared document](#shared-document) · [Cursor chat](#cursor-chat) · [Pings](#pings) · [Places](#places) · [Simulation](#simulation) · [Complete example](#complete-example) · [With Mastok](#with-mastok) · [Reference](#reference) · [Rules and limits](#rules-and-limits)

</div>

---

`gesture-os/presence` lets several screens look at the same view: who is there and in what role, where their pointer is,
whose view to follow, shared settings and data, and operations sent to everybody. It draws nothing and touches the network
only through a `Transport` ([tabs, relay, socket, in memory](relay.md#transports)).

## Minimal

Open the page in two tabs: each draws the other's pointer. For other devices, swap in `relayTransport('/api/gos', { name })`
([the relay](relay.md#the-relay)).

<!-- example: presence/minimal -->
```ts
import { broadcastTransport, createPresence } from 'gesture-os/presence'

const transport = broadcastTransport({ name: 'Desk' })     // the tabs of one browser; no server
const presence = createPresence({ transport, session: 'project-42', name: 'Ann' })

presence.on('participants', (people) => drawPeople(people.map((p) => p.name)))
presence.on('cursor', ({ id, cursor }) =>
  drawCursor(id, cursor && { left: cursor.x * board.clientWidth, top: cursor.y * board.clientHeight }))

// Published as 0..1 of the board, so it lands at the same place on a screen of another size
board.onpointermove = (e) => presence.cursor({ x: e.offsetX / board.clientWidth, y: e.offsetY / board.clientHeight })
board.onpointerleave = () => presence.cursor(null)
```
<details>
<summary>With Mastok</summary>

```vue
<script setup lang="ts">
const transport = broadcastTransport({ name: 'Desk' })
const presence = createPresence({ transport, session: 'project-42', name: 'Ann' })
onUnmounted(() => { presence.destroy(); transport.close() })

const board = useTemplateRef('board')
usePresencePointer(presence, board)                     // publishes my pointer, 0..1 of the element
</script>

<template>
  <MPresenceAvatars :presence="presence" />
  <div ref="board" style="position: relative; height: 400px">
    <MPresence :presence="presence" />                   <!-- cursors and the follow banner -->
  </div>
</template>
```

</details>
<!-- /example -->

## Step by step

### Participants and cursors

Only screens of the same `session` see each other. `participants()` lists them self first, then by name.

- The array stays the same until someone comes, leaves or changes; a cursor move never changes it
  (`participant.cursor` is updated in place and `cursor` says so).
- Cursors go at most `cursorHz` times a second (20), the latest wins, `cursor(null)` goes at once.
- `x` and `y` are your unit (usually 0..1 of the view) and `space` says what they are relative to. In a 3D view add `z`
  (a finite number, else only `z` is dropped) so that each screen projects the same point with its own camera.
- `name` is what the screen says about itself. `user` is the account's name as your server vouches for it (from the
  relay's [`authenticate`](relay.md#who-the-account-is-user); absent on other transports, never read from a presence
  message): a hint for people, not an identity to trust in the browser.

### Following a view

`view()` says what my view shows; `follow()` makes me listen to one person's.

<!-- example: presence/view -->
```ts
camera.onchange = () => presence.view({ x: camera.x, y: camera.y, zoom: camera.zoom })   // what I see, any JSON
presence.on('view', ({ state }) => camera.set(state))       // only from the person I follow

avatars.onclick = (e) => {
  const id = (e.target as HTMLElement).dataset.participant
  if (id) presence.follow(presence.self.following === id ? null : id)
}
```
<!-- /example -->

`view` is throttled to `viewHz` (15), newcomers get the last one, and it fires only for the person you follow (once with
their last view when you start). Everybody sees `following`, which ends when that person leaves.

### Operations

The app's own messages to everybody, checked against the sender's role on both ends.

<!-- example: presence/op -->
```ts
presence.on('op', ({ type, body, from, role }) => apply(type, body, from, role))
presence.on('refused', ({ from, what, type }) => warn(`${from} may not send ${what} ${type}`))

export function addShape(x: number, y: number) {
  if (!presence.op('shape:add', { x, y })) warn('not sent: my role does not allow it, or nobody is there')
}
export const comment = (text: string) => presence.op('comment:add', { text })   // the only kind a `comment` role may send
```
<!-- /example -->

### Roles

A participant is an **owner** in my eyes when it claims `owner` and I trust it (`trust`, default: peers of kind `own`, my
tabs and devices), or it is me and my `owner` option is true. Its **role** is the last one an owner gave it with `setRole`,
else the one it claims if it is an owner, else `guestRole` (`observer`).

| Role | Cursor, view, follow | Ops | Settings |
| --- | --- | --- | --- |
| `full` | yes | all | yes |
| `comment` | yes | types starting with `comment:` | no |
| `observer` | yes | none | no |

The sender checks its own role (the call returns `false`) and every receiver checks the sender's (dropped, `refused`), so a
modified client gains nothing. Assignments travel in a `role` message and in every owner's `hello`, so newcomers learn them.
Your own tabs and devices need no setup. A host and a guest connected by a [bridge](relay.md#bridges) each name the other:

<!-- example: presence/roles -->
```ts
import { createPresence } from 'gesture-os/presence'

// The host's screen: owner and `full` by default. It lets in its own screens and the invited guests.
const host = createPresence({
  transport: hostLink, name: 'Host',
  audience: (peer) => peer.kind === 'own' || invited.has(peer.id),
})

// The guest's screen: it believes the host, and lets the host in
const guest = createPresence({
  transport: guestLink, name: 'Guest', owner: false,
  trust: (peer) => peer.kind === 'own' || peer.id === hostId,
  audience: (peer) => peer.kind === 'own' || peer.id === hostId,
})

host.setRole(guest.self.id, 'comment')                      // `observer` until then; both screens agree

export function invite(peerId: string) {
  invited.add(peerId)
  host.refresh()                                            // the app changed its mind: ask `audience` again
}
```
<details>
<summary>With Mastok</summary>

```vue
<script setup lang="ts">
const props = defineProps<{ presence: Presence }>()
// An owner changes roles from an avatar's menu. Here guests of another account can only watch or comment.
const roles = (p: Participant | { kind: string }) =>
  p.kind === 'bridge' ? (['comment', 'observer'] as const) : (['full', 'comment', 'observer'] as const)
</script>

<template>
  <MPresenceAvatars :presence="props.presence" :roles="roles" />
</template>
```

</details>
<!-- /example -->

### Who is in a session

`audience(peer)` says who is let in; `trust(peer)` says whose claims of role and ownership are believed. The default
audience is `peer.kind === 'own'`: a bridged screen is **not** in, even with the same `session`, until **both sides** name
it, as above.

| | What happens |
| --- | --- |
| Sending | presence messages, and those of everything built on `extend` (shared document, chat, pings, places), go only to the audience, addressed (over 64 peers, in several messages), never as a broadcast |
| Receiving | anything from outside the audience is ignored: no participant, no `refused` |
| Asked | when the transport's peers change and on `refresh()`, never per message; a throw counts as `false` |
| After `refresh()` | peers let in get my hello and view (and answer); peers taken out are told I left, forgotten at once (list, cursor, view, follow) and sent nothing more |
| Empty | nothing is sent: `op()` and `extend().send()` return `false` |

`audience()` lists the ids in it now.

### A participant as an actor

A participant is who is there, an actor is whose press it is. They meet by name only: use the participant's `id` as the
actor of a [pointer field](virtual-pointer.md#several-pointers-at-once) (or of `createGestures`), and every gesture and
command event says `e.actor` = that id. Presence and the field do not know each other.

<!-- example: presence/actor -->
```ts
import { createPointerField } from 'gesture-os'

// Every participant's cursor presses as an actor of a pointer field, named by their participant id
const field = createPointerField<string>({ targetAt: seatAt, kind: 'touch' })
field.on('tap', (e) => (e.target ? (claim(e.target, e.actor), true) : false))

presence.on('cursor', () => field.sync(presence.participants().flatMap((p) =>
  p.self || !p.cursor ? [] : [{ actor: p.id, x: p.cursor.x * innerWidth, y: p.cursor.y * innerHeight, down: p.cursor.down }])))
```
<!-- /example -->

### Shared settings

With `os` (`createCommands()`), a value, toggle or choice changed here reaches the others, and theirs apply here.

<!-- example: presence/settings -->
```ts
import { createCommands } from 'gesture-os'
import { createPresence } from 'gesture-os/presence'

const os = createCommands()
os.value('zoom', { range: [0.5, 4], get: () => view.zoom, set: (v) => { view.zoom = v; redraw() } })
os.toggle('grid', { get: () => view.grid, set: (v) => { view.grid = v; redraw() } })

const presence = createPresence({ transport, session: 'project-42', os, settings: ['zoom', 'grid'] })
presence.on('setting', ({ name, value, from }) => console.log(from, name, value))

export const toggleGrid = () => os.run('grid')              // a change made through the commands reaches the others
```
<!-- /example -->

- Sent at most `settingsHz` times a second (20) per name, the latest winning and the last always sent.
- A received value is applied with `os.restore()` and not sent back. Unknown names and wrong types are ignored. Only
  `full` may change settings.
- `settings`: `true` (all, the default with `os`), `false`, a list of names, or a predicate.

### Shared document

For several people editing the same data live, `createShared` is a replicated key/value document: live two-way changes,
catch-up for late joiners and repair of lost messages.

<!-- example: presence/shared -->
```ts
import { createShared } from 'gesture-os/presence'

const shared = createShared({ presence, name: 'board:42' })   // screens with the same name share the document

shared.on('change', ({ changes }) => { for (const c of changes) render(c.key, c.value) })   // undefined: deleted
shared.on('refused', ({ reason, key }) => warn(`${reason}: ${key}`))

shared.set('note/a1/text', 'hello')                           // any JSON; false when refused here
shared.batch(() => {                                          // one message, one event
  shared.set('note/a2/text', 'two')
  shared.delete('note/a1/text')
})
console.log(shared.keys('note/'), shared.get('note/a2/text'), shared.size)

export const write = (text: string) => shared.set(`note/${crypto.randomUUID()}/text`, text)

// Keep it between sessions: merged, never replacing what is newer here
const saved = localStorage.getItem('board:42')
if (saved) shared.load(JSON.parse(saved))
addEventListener('pagehide', () => localStorage.setItem('board:42', JSON.stringify(shared.snapshot())))
```
<!-- /example -->

| Rule | Detail |
| --- | --- |
| One key, one value, last writer wins | ordered by a hybrid logical clock (wall clock, counter, replica id); replicas that saw the same writes are identical, whatever the order or duplicates |
| Deletion | a tombstone with a clock, so an older late write does not bring the key back. `compact(before)` forgets older ones: safe only when every replica is past that time, or a screen that was away brings the value back |
| Clock from the future | more than `maxDriftMs` (5 min) ahead of this screen: dropped (`refused`, `drift`) |
| Joining | asks one participant (preferably synced and able to write; another after a timeout or if it leaves) for the state, in chunks of `chunkBytes`; `synced` turns true and fires (again after a reconnection that is not a resume). Writes meanwhile are merged. Alone, synced from the start |
| Repair | the relay delivers at most once, so replicas compare a digest (count and hash of key and clock) when someone joins and a bounded number of times after their own writes, and send each other what differs. Nothing is sent while idle |
| Audience | the presence's: a screen outside it never receives a write, asks for state or injects one; let in later it is brought up to date |
| Roles | default: `full` writes every key, `comment` only keys starting with `comment:`, `observer` none. Checked by the writer (`set` returns false) and by every receiver (`refused`). `canWrite(role, key)` replaces the rule |
| State transfer and roles | a participant offers, and a receiver accepts, only keys the sender may write: an observer reads all and serves none, so a newcomer needs someone who can write |
| Saved copies | `seed(entries, t)` writes a saved document as of time `t`: replicas seeding the same copy agree, an older one never undoes a live edit, and seeding what is there sends nothing. `load(snapshot)` merges a `snapshot()` (clocks included) and never replaces newer values |

There is **no text merging inside a value** (two people in one string: the last write wins, so give each separately edited
thing its own key), **no history or undo**, and it is not a database (all in memory on every screen). Good for boards,
forms, settings and lists; for a text document use an editor-grade CRDT.

### Cursor chat

A short message next to each pointer, seen live, kept a few seconds once sent. Nothing is replayed: it is not a comment
thread.

<!-- example: presence/chat -->
```ts
import { createCursorChat } from 'gesture-os/presence'

const chat = createCursorChat({ presence })                  // maxLength 140, holdMs 5000

input.oninput = () => chat.type(input.value)                  // the others see it while it is typed
input.onkeydown = (e) => {
  if (e.key === 'Enter') chat.send()
  if (e.key === 'Escape') chat.clear()
}
chat.on('message', ({ id, message }) => drawBubble(id, message?.text ?? null))   // null: it went
```
<details>
<summary>With Mastok</summary>

```vue
<script setup lang="ts">
const props = defineProps<{ presence: Presence }>()
const chat = createCursorChat({ presence: props.presence })
onUnmounted(() => chat.destroy())

const board = useTemplateRef('board')
usePresencePointer(props.presence, board)
</script>

<template>
  <div ref="board" style="position: relative; height: 400px">
    <MPresence :presence="props.presence" :chat="chat" />   <!-- others' bubbles, and my input on "/" -->
  </div>
</template>
```

</details>
<!-- /example -->

- `type()` is sent at most `hz` times a second (10); empty or only spaces removes it. `send()` holds it `holdMs` (5 s),
  counted from the send, on every screen (a newcomer gets what is left). `clear()` removes it everywhere.
- It leaves with its writer. While typing it is repeated every half of `staleMs` (30 s) and dropped by others after that
  long without news.
- One line: control characters become spaces, the text is cut at `maxLength` by code points; receivers clean and cap the
  same way. Draw it as text, never as HTML.
- Every role may write; `canChat(role)` narrows it, for my `type` and `send` and by every receiver (`refused`). Removing is
  always accepted, and a role change to one that may not chat removes mine.

### Pings

Marks a point of the view for a few seconds, a "look here". Nothing is kept.

<!-- example: presence/pings -->
```ts
import { createPings } from 'gesture-os/presence'

const pings = createPings({ presence })                      // 8 s each, 3 per person
pings.on('ping', ({ ping }) => drawMark(ping))               // new, mine included
pings.on('gone', ({ ping }) => removeMark(ping.id))

addEventListener('keydown', (e) => { if (e.key === '!') pings.ping() })   // where my cursor is
marks.onclick = (e) => {
  const ping = pings.get((e.target as HTMLElement).dataset.ping ?? '')
  if (ping) centreOn(ping.at)                                // moving the view is the app's job
}
```
<details>
<summary>With Mastok</summary>

```vue
<script setup lang="ts">
const props = defineProps<{ presence: Presence }>()
const pings = createPings({ presence: props.presence })
onUnmounted(() => pings.destroy())

const board = useTemplateRef('board')
usePresencePointer(props.presence, board)
</script>

<template>
  <div ref="board" style="position: relative; height: 400px">
    <!-- "!", middle click or ⌘/Ctrl click pings; a click on a mark asks to centre on it -->
    <MPresence :presence="props.presence" :pings="pings" @ping-pick="(p) => centreOn(p.at)" />
  </div>
</template>
```

</details>
<!-- /example -->

- `ping()` takes my cursor's point (no ping when the pointer is off the view), or `ping(at, view)` a point of your choosing.
  Each screen places it with its own projection, as it does cursors.
- It lasts `holdMs` (8 s) from when it was made (a newcomer gets what is left, view included). `remove(id)` takes one of mine away; a participant who leaves takes theirs.
  `perAuthor` (3) are live at once, the oldest going first, and mine are at least `gapMs` (250 ms) apart (`ping()` returns
  `null`).
- The author's view (`view` option or argument): up to 16 finite numbers of your meaning, a camera for instance, kept as
  they were; an invalid view is dropped, not the ping.
- `canPing(role)` narrows who may (default everyone), checked like chat.

### Places

`createPlaces` answers "who is looking at the same thing as me?". A **canvas** is a surface with a stable id that screens can
show; pages and applications are canvases the library declares.

<!-- example: presence/places -->
```ts
import { attach } from 'gesture-os'
import { createPlaces } from 'gesture-os/presence'

const places = createPlaces({ presence })
const view3d = places.canvas('view3d')                       // a surface of the app, by a stable id
attach(viewerEl, gestures, { canvas: view3d })               // shown while on screen; my pointer over it is my cursor

view3d.on('here', (people) => drawAvatars(people.map((p) => p.name)))   // who shows it, me first
view3d.on('bring', showViewer)                               // the one I follow is there and I am not
```
<details>
<summary>With Mastok</summary>

```vue
<script setup lang="ts">
const props = defineProps<{ presence: Presence }>()
const places = createPlaces({ presence: props.presence })
const view3d = places.canvas('view3d')

const el = useTemplateRef('el')
let detach = () => {}
onMounted(() => { if (el.value) detach = attachCanvas(el.value, view3d) })   // no usePresencePointer as well
onUnmounted(() => { detach(); places.destroy() })
</script>

<template>
  <MPresenceAvatars :presence="props.presence" :canvas="view3d" />     <!-- only the people who show it -->
  <div ref="el" style="position: relative; height: 400px">
    <MPresence :presence="props.presence" :canvas="view3d" />          <!-- only their cursors -->
  </div>
</template>
```

</details>
<!-- /example -->

With `gesture-os/pages` and `gesture-os/apps`:

<!-- example: presence/pages -->
```ts
import { createPlaces } from 'gesture-os/presence'

const places = createPlaces({ presence, pages, apps })       // either may be left out

places.page('home').on('here', (people) => drawAvatars(people.map((p) => p.name)))
places.app('notes').cursor({ x: 0.2, y: 0.4 })               // on the application: space 'app:notes'
places.on('here', (people) => drawAvatars(people.map((p) => p.name)))   // who shares any surface with me
```
<!-- /example -->

| Canvas | Shown |
| --- | --- |
| `places.canvas(id)` | by `show()` / `show(false)`, or `attach` while the element is on screen |
| `places.page(id)` | while it is the current page and no application is in front |
| `places.app(id)` | while it is in front |

On a page or application, `show` does nothing. An id is `[A-Za-z0-9][A-Za-z0-9:._-]{0,63}` (else `RangeError`), the same id
gives the same object, and a screen shows at most 16 canvases of its own.

- **Where each is** travels as one message type, `x:place` (`{ page, app, canvases, at }`): on change (several in a turn are
  one send) and in full to whoever arrives. `at` is the canvas last shown or pointed at.
- **Cursors**: `canvas.cursor(c)` publishes in its `space` (`canvas:view3d`, `page:home`, `app:notes`); draw only the cursors
  a canvas `owns`. `cursor(null)` and hiding clear my cursor only when it is on that canvas. `places.cursor(c)` uses
  `places.space()`: the front application, else the current page, else the canvas I am on.
- **The object aimed at**: `canvas.cursor(c, { sub: 'p:42' })` publishes in `canvas:view3d/p:42` (1 to 32 characters, no
  space or control). `owns` and the function `spaceWithin(space, root)` cover sub-spaces; `here`, `together` and `at` do not
  change. An invalid `sub` is dropped with a warning outside production.
- **Following brings the place**: following someone applies their page (`pages.go`) and application (`apps.open` or `home`),
  and a canvas of mine they are on that I do not show gets `bring`, once per arrival. **Going somewhere myself stops the
  follow** (a page or application change the follow did not cause, apart from the idle return and list changes; or a
  `show` / `show(false)` after which I no longer show their canvas, checked at the end of the turn so swapping two views
  keeps it). While a `bring` is honoured, hiding the old view does not stop it, showing another canvas does.
  `follow: false` leaves it all to you.
- `handoff` keeps a canvas's place on another screen that declares the same id.

#### Channels

An ephemeral state for those who show a surface, for instance to run a simulation together.
(Free pages use one too: [Several screens](space.md#several-screens), `connectSpaceLive`, [`examples/space-live/`](../examples/space-live/).)

<!-- example: presence/channel -->
```ts
const trial = bench.channel<{ speed: number }>('trial')      // lives only among those who show the bench
trial.on('state', ({ state }) => drawTrial(state.speed))
trial.on('cmd', ({ type }) => { if (type === 'play') play() })

export const setSpeed = (speed: number) => trial.set({ speed })   // merged per key, at most 10 times a second
export const start = () => trial.send('play')                     // a command: delivered, never kept
```
<!-- /example -->

| | |
| --- | --- |
| Which surface | `canvas.channel(name)`; `places.channel(name)`: my main surface (emptied when it changes) or, with `scope: 'session'`, everyone |
| Names | `[a-z0-9][a-z0-9:-]{0,63}`; one message type `x:ch:<name>` serves all surfaces |
| `set(patch)` | merged per key, last write wins, at most 64 keys, under `PRESENCE_LIMITS.body`; deltas at most `hz` (10) a second, the last always sent |
| `send(type, body)` | a command, delivered and never kept; it never overtakes the state written before it |
| Who | only those showing the surface send and receive; my state empties when I stop showing it |
| Arrival | the present screen with the smallest id sends the whole state; a channel opened late asks |
| Roles | only `full` may `set` and `send`; a command type starting with `comment:` is also open to `comment`. Checked on both ends |

### Simulation

Scripted participants on a memory hub, for a demo or a test without a second device.

<!-- example: presence/simulate -->
```ts
import { createMemoryHub, createPresence, createSimulation } from 'gesture-os/presence'

const hub = createMemoryHub()
const me = createPresence({ transport: hub.join({ name: 'Me' }) })
me.on('cursor', ({ id, cursor }) => console.log(me.get(id)?.name, cursor?.x, cursor?.y))

const sim = createSimulation({ hub, participants: [{ name: 'Grace', loop: true, steps: [
  { at: 0, cursor: { x: 0.2, y: 0.2 } },
  { at: 800, cursor: { x: 0.6, y: 0.4, down: true } },
  { at: 1500, op: ['comment:add', { text: 'here?' }] },
] }] })
sim.start()
```
<!-- /example -->

A step is `{ at }` (ms) with `cursor`, `view`, `op: [type, body]`, `setting: [name, value]`, `follow` (id or name) or
`leave: true`; `loop: true` plays again. A participant of another `account` is let in by `audience` like any other (its own `audience` option:
its account's screens by default).

## Complete example

A shared board: cursors on a canvas, chat, pings, a saved document of notes and a clean leave.

<!-- example: presence/complete -->
```ts
import { attachCanvas, createCursorChat, createPings, createPlaces, createPresence, createShared, relayTransport } from 'gesture-os/presence'

const transport = relayTransport('/api/gos', { name: localStorage.screenName ?? 'Screen' })
const presence = createPresence({ transport, session: 'project-42' })
const places = createPlaces({ presence })
const canvas = places.canvas('board')
const chat = createCursorChat({ presence })
const pings = createPings({ presence })
const notes = createShared({ presence, name: 'project-42:notes' })

transport.onStatus((s) => { if (s !== 'open') warn('reconnecting') })
presence.on('participants', drawPeople)
presence.on('cursor', ({ id, cursor }) => {
  if (cursor && canvas.owns(cursor.space ?? '')) drawCursor(id, cursor.x, cursor.y)
  else drawCursor(id, null)                                  // gone, or on another surface
})
chat.on('message', ({ id, message }) => drawBubble(id, message?.text ?? null))
pings.on('ping', ({ ping }) => drawMark(ping))
pings.on('gone', ({ ping }) => removeMark(ping.id))
notes.on('change', ({ changes }) => { for (const c of changes) drawNote(c.key, c.value) })
notes.on('refused', ({ reason }) => warn(`change refused: ${reason}`))

const detach = attachCanvas(board, canvas)                   // my pointer, 0..1 of the board
board.ondblclick = (e) => { if (!notes.set(`note/${crypto.randomUUID()}`, { x: e.offsetX, y: e.offsetY, text: '' })) warn('read only') }
addEventListener('keydown', (e) => { if (e.key === '!') pings.ping() })
say.onchange = () => { chat.send(say.value); say.value = '' }

const saved = localStorage.getItem('project-42:notes')
if (saved) notes.load(JSON.parse(saved))

addEventListener('pagehide', () => {
  localStorage.setItem('project-42:notes', JSON.stringify(notes.snapshot()))
  detach()
  presence.destroy()                                         // tells the others, ends chat, pings, places and notes
  transport.close()
})
```
<details>
<summary>With Mastok</summary>

```vue
<script setup lang="ts">
const transport = relayTransport('/api/gos', { name: localStorage.screenName ?? 'Screen' })
const presence = createPresence({ transport, session: 'project-42' })
const places = createPlaces({ presence })
const canvas = places.canvas('board')
const chat = createCursorChat({ presence })
const pings = createPings({ presence })
const shared = createShared({ presence, name: 'project-42:notes' })

const notes = shallowRef<[string, unknown][]>([])
shared.on('change', () => { notes.value = [...shared.entries('note/')] })
const saved = localStorage.getItem('project-42:notes')
if (saved) shared.load(JSON.parse(saved))
const save = () => localStorage.setItem('project-42:notes', JSON.stringify(shared.snapshot()))
const add = () => shared.set(`note/${crypto.randomUUID()}`, 'New note')

const board = useTemplateRef('board')
let detach = () => {}
onMounted(() => { if (board.value) detach = attachCanvas(board.value, canvas); addEventListener('pagehide', save) })
onUnmounted(() => {
  save()
  removeEventListener('pagehide', save)
  detach()
  presence.destroy()
  transport.close()
})
</script>

<template>
  <MPresenceAvatars :presence="presence" :canvas="canvas" />
  <button type="button" @click="add">Add a note</button>
  <div ref="board" style="position: relative; height: 480px">
    <p v-for="[key, text] in notes" :key="key">{{ text }}</p>
    <MPresence :presence="presence" :canvas="canvas" :chat="chat" :pings="pings" />
  </div>
</template>
```

</details>
<!-- /example -->

## With Mastok

[Mastok](https://mastok.gesture-os.com/) (`mastok/presence`) draws what this library reports; it opens no transport.

| Component | What it draws and does |
| --- | --- |
| [`MPresence`](https://mastok.gesture-os.com/) | The others' cursors and the follow banner; with `chat`, bubbles and my input (`/`); with `pings`, marks and the `!` / middle click triggers; `canvas`, `space`, `map` (3D) |
| [`MPresenceAvatars`](https://mastok.gesture-os.com/) | Avatars with a menu to follow and, for an owner, to set roles (`roles` narrows them) |
| [`MPresenceCursors`](https://mastok.gesture-os.com/), [`MPresenceFollowBar`](https://mastok.gesture-os.com/), [`MCursorChat`](https://mastok.gesture-os.com/), [`MPresencePings`](https://mastok.gesture-os.com/) | The same pieces one by one |
| [`usePresence`, `usePresencePointer`](https://mastok.gesture-os.com/) | The participants as reactive state; my pointer published from an element |

The transport, the session, the shared document, the camera and where each canvas is drawn stay yours.

## Reference

### `createPresence(options)`

| Option | Default |
| --- | --- |
| `transport` | required |
| `session` | `'default'` (200 characters at most) |
| `name`, `color` | `transport.self.name`; a palette colour from the peer id |
| `role`, `owner` | the role I claim, `'full'`; `true` |
| `trust(peer)`, `audience(peer)` | `peer.kind === 'own'` |
| `guestRole` | `'observer'` |
| `os`, `settings` | none; `true` with `os` |
| `cursorHz`, `viewHz`, `settingsHz` | 20, 15, 20 (0 or negative: not throttled) |
| `now`, `setTimer`, `clearTimer` | the real clock |

| Member | Description |
| --- | --- |
| `self`, `session`, `participants()`, `get(id)` | `Participant`: `{ id, name, user?, color, role, owner, self, cursor, following, kind: 'own' \| 'bridge' \| 'self', meta? }` |
| `cursor(c \| null)` | `{ x, y, z?, down?, space? }` |
| `view(state)`, `viewOf(id)` | what I show; what they last showed |
| `follow(id \| null)` | `false` for myself or an unknown id |
| `setRole(id, role)` | owners only |
| `op(type, body)` | `false` when my role forbids it or nothing was sent |
| `update({ name, color, meta })` | change my own |
| `refresh()`, `audience()` | ask `audience` again; the ids in it, sorted |
| `extend(type, fn, onDestroy?)` | your own `x:…` message type (else `RangeError`), from participants only, with their role: `{ send(body, to?), off(), now, setTimer, clearTimer }` |
| `on(type, fn)` | returns unsubscribe |
| `destroy()` | tells the others, ends what is built on it |

| Event | Payload | When |
| --- | --- | --- |
| `participants` | the list | someone or something changed (not a cursor) |
| `cursor` | `{ id, cursor \| null }` | a cursor moved or went |
| `view` | `{ from, state }` | the person I follow |
| `follow` | `{ id \| null }` | whom I follow changed |
| `role` | `{ role }` | my role changed |
| `op` | `{ from, type, body, role }` | an allowed operation arrived |
| `setting` | `{ from, name, value }` | a setting was applied |
| `refused` | `{ from, what: 'op' \| 'setting' \| 'role', type }` | a message its sender may not send |

Exports: `ROLES`, `canOp(role, type)`, `canSetting(role)`, `peerColor(id)`, `isCssColor`, and `PRESENCE_LIMITS`: name 200,
color 64, session 200, id 200, type 100, meta 4096, view 64 KiB, body 64 KiB, value 1000, peers 256, roles 256.
`gesture-os/presence` also re-exports all of [`gesture-os/transport`](relay.md#reference).

### `createShared({ presence, name, ... })`

Options: `canWrite(role, key)`, `replica`, `chunkBytes` (48 KiB, 2 to 128), `maxDriftMs` (5 min), `repairMs` (2000),
`syncTimeoutMs` (3000), `now`, `setTimer`, `clearTimer`.

| Member | Description |
| --- | --- |
| `set(key, value)`, `delete(key)` | `false` when refused; deleting nothing is `true` |
| `get`, `has`, `keys(prefix)`, `entries(prefix)`, `size` | live keys, sorted; treat values as immutable |
| `batch(fn)` | one message, one event |
| `seed(entries, t)` → count, `load(snapshot)` → boolean, `snapshot()` → `{ v: 1, entries }`, `compact(before)` → count | see above |
| `synced`, `name`, `replica`, `destroy()` | entries stay readable after `destroy` |
| `on('change')` | `{ changes: [{ key, value, previous, from \| null }], local }` |
| `on('synced')` | `{ from \| null }` |
| `on('refused')` | `{ from, reason: 'role' \| 'drift', key, count }` |

`SHARED_LIMITS`: name 200, key 1 to 512 (not `__proto__`, `constructor`, `prototype`), value 32 KiB of JSON, 10 000 keys
(tombstones included), 200 entries per message. `canWriteKey` is the default rule. Invalid or too big is dropped without
throwing, on send and receive.

### `createCursorChat`, `createPings`

| | `createCursorChat({ presence, … })` | `createPings({ presence, … })` |
| --- | --- | --- |
| Options (default, range) | `canChat`, `maxLength` (140, 1 to 500), `holdMs` (5000, 500 to 60000), `staleMs` (30000, 2000 to 600000), `hz` (10) | `canPing`, `holdMs` (8000, 500 to 60000), `perAuthor` (3, 1 to 10), `gapMs` (250, 0 to 10000), `view()` |
| Calls | `type(text)`, `send(text?)`, `clear()`, `mine()`, `messages()`, `get(id)`, `maxLength` | `ping(at?, view?)`, `remove(id)`, `list()` (oldest first), `get(id)`, `holdMs` |
| Events | `message` `{ id, message \| null }`, `refused` `{ from }` | `ping` `{ ping }`, `gone` `{ ping }`, `refused` `{ from }` |
| Value | `{ id, text, typing, at }` | `{ id, from, at: { x, y, z?, space? }, view?, time, until }` |
| Also | `CHAT_LIMITS` (text 500, hold 60 s), `cleanChatText` | `PING_LIMITS` (hold 60 s, live 10, name 200, view 16), `readPingPoint`, `readPingView` |

Both end with `destroy()`.

### `createPlaces({ presence, pages?, apps?, follow?, hz? })`

`follow` default true; `hz` 10 (0 or less: not throttled).

| Member | Description |
| --- | --- |
| `canvas(id, { shown? })`, `page(id)`, `app(id)` | `PlaceCanvas`: `id`, `space`, `shown`, `show(on)`, `cursor(c, { sub })`, `owns(space)`, `here()`, `channel(name, { hz })`, `destroy()`, events `here`, `shown` `{ shown }`, `bring` `{ from }` |
| `place()`, `placeOf(id)` | `{ page, app, canvases, at? }`; `null` while unknown |
| `here()`, `together(id)` | who shares a surface with me (me first, the same array until a change) |
| `space(place?)`, `cursor(c)` | the main surface; `presence.cursor` there |
| `channel(name, { hz, scope })` | `state()` (same object until it changes), `set`, `send`, `on('state' \| 'cmd')`, `off()` |
| `on('place' \| 'here')`, `destroy()` | `{ id, place }`; the list |

`PLACE_LIMITS`: 16 canvases, 64 keys, id 64, key 64. `spaceWithin(space, root)` is exported.

### `attachCanvas(el, canvas, options?)`

The DOM side (returns detach): shows the canvas while `el` is on screen (`watch: false` turns that off) and publishes the
pointer (`point(event, box)`, default 0..1 of the box; `window`). `attach(el, gestures, { canvas })` of `gesture-os` does
the same.

### `createSimulation({ hub, participants, session? })`

Participant: `{ name, steps, loop?, id?, color?, role?, owner?, account?, audience? }`; also `now`, `setTimer`,
`clearTimer`. Returns `start()`, `stop()`, `running`, `participants()`.

Module page: [gesture-os.com/docs](https://gesture-os.com/docs/#/presence) · [API](api.md#gesture-ospresence)

## Rules and limits

- Nothing that arrives from the network throws; what is too big, too many or malformed is dropped.
- Nothing is stored: presence, chat, pings and channels live in memory, and the shared document only while a screen holds it
  (keep a `snapshot()`).
- No DOM, no network of its own, injectable clocks.
- Not built: a role per command (an op is judged by its type prefix), comments and pins on the view, recording and replaying a
  session. The wire protocol is in [SPEC.md](../SPEC.md).

---

<div align="center">

[← Handoff](handoff.md) &nbsp;·&nbsp; [Docs home](README.md) &nbsp;·&nbsp; [Relay →](relay.md)

</div>
