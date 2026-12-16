<div align="center">

<img src="media/brand/icons/presence.svg" width="72" alt="" />

# Presence

**Several people on the same view: who is there, their role, their pointer, whose view to follow, shared settings and a shared document.**

<code>import { createPresence, createShared, createSimulation } from 'gesture-os/presence'</code>

[Quick start](#presence) · [Roles](#roles) · [Audience](#who-is-in-a-session) · [Settings](#shared-settings) · [Simulation](#simulation) · [Shared document](#shared-document) · [Cursor chat](#cursor-chat) · [Pings](#pings) · [API](api.md#gesture-ospresence)

</div>

---

`gesture-os/presence` lets several people look at the same view from different screens: who is there, in what role,
where their pointer is, whose view to follow, which settings are shared, and the operations the app sends to everybody.
It is the multiplayer core: no DOM, no network, only a `Transport` (tabs, the account relay, the in-memory hub: see [Relay › Transports](relay.md#transports)) and
injected clocks. Everything travels on the channel `presence`.

```ts
import { createPresence, broadcastTransport } from 'gesture-os/presence'

const transport = broadcastTransport({ name: 'Studio tab' })          // or relayTransport('/api/gos', { name }) for other devices
const presence = createPresence({ transport, session: 'board-42', name: 'Ada', os })   // `os`: createCommands(), optional

presence.on('participants', (list) => renderAvatars(list))            // { id, name, user?, color, role, owner, self, cursor, following, kind, meta? }[]
presence.on('cursor', ({ id, cursor }) => moveRemoteCursor(id, cursor))
board.onpointermove = (e) => presence.cursor({ x: e.offsetX / board.clientWidth, y: e.offsetY / board.clientHeight })
board.onpointerleave = () => presence.cursor(null)

presence.view({ x: camera.x, y: camera.y, zoom: camera.zoom })        // what my view shows (JSON, yours)
presence.follow(list[1].id)                                           // then `view` events come from that person only
presence.on('view', ({ state }) => camera.set(state))

presence.op('shape:add', shape)                                       // an operation of the app, to everybody; false if my role forbids it
presence.on('op', ({ from, type, body, role }) => apply(type, body))
```

Only screens of the same `session` see each other. Participants are listed self first, then by name; `participants()` is
the same array until someone comes, leaves or changes (name, user, color, role, owner, following, meta), and never changes for a
cursor (`participant.cursor` is updated in place and the `cursor` event says so). `name` is what the screen says about itself;
`user` is the display name of the account behind it as your server vouches for it (`Peer.user`, from the relay's `authenticate`;
`transport.self.user` for self; absent on other transports), never read from a presence message: show it next to a bridged
guest's `name`, but it is a hint for people, not an identity to trust in the browser. The cursor is sent at most `cursorHz`
times a second (20), the latest position wins, and `cursor(null)` goes at once; `view` is throttled the same way (`viewHz`,
15) and the last view is given to newcomers. `follow(id)` shows `following` to everybody; the `view` event only fires for the
person you follow (once at the start of following, with their last view), and following ends when they leave. The
position's `x` and `y` are in your own unit (usually 0..1 of the view), `space` says what they are relative to; a view onto a
3D model may add `z`, a third coordinate (finite number, else dropped without dropping the cursor), so that every screen points at
the same point of the model and projects it with its own camera. Drawing the
cursors, avatars and follow badges is the job of a component library, not of this core.

## Roles

One rule, computed the same way on every screen. A participant is an *owner* in my eyes when it claims `owner` and
I trust it (`trust(peer)`, by default the peers of kind `own`: your own tabs and devices), or it is me and my `owner` option
is true. Its effective role is the last role an owner gave it with `setRole(id, role)`, else the role it claims when it is
an owner, else `guestRole` (default `observer`). Assignments travel in a `role` message and in the `hello` of every owner, so
a newcomer learns them. The sender checks its own role (the call returns `false`) and every receiver checks the sender's
(the message is dropped and `refused` is emitted), so a modified client gains nothing.

| Role | Cursor, view, follow | Ops | Settings |
| --- | --- | --- | --- |
| `full` | yes | all | yes |
| `comment` | yes | only types that start with `comment:` | no |
| `observer` | yes | no | no |

Tabs and devices of one account need nothing: everybody is owner and `full`. For a host and a guest, join through a bridge,
with the host as owner, the guest told whom to believe, and **each side naming the other in `audience`** (see [Who is in a session](#who-is-in-a-session)):

```ts
const host = createPresence({
  transport: hostLink, name: 'Host',                                  // owner, full
  audience: (peer) => peer.kind === 'own' || invited.has(peer.id),    // host side: own screens plus the invited bridge peer ids
})
const guest = createPresence({
  transport: guestLink, name: 'Guest', owner: false,
  trust: (peer) => peer.kind === 'own' || peer.id === hostId,        // the guest believes the host's claims
  audience: (peer) => peer.kind === 'own' || peer.id === hostId,     // guest side: the host's peer id
})                                                                    // observer on both screens until...
host.setRole(guest.self.id, 'comment')                                // ...the host says otherwise; both screens agree
```

## Who is in a session

`audience(peer)` says who is let in at all; `trust(peer)` says whose claims of role and ownership are
believed: two different questions. By default the audience is `peer.kind === 'own'` (this account's screens), so a screen of
another account linked by a bridge, even with the same `session` id, is not part of it: presence messages (hello included),
and those of everything built on it (`presence.extend`, `createShared`), are sent **only** to the peers of the audience, each
time addressed (one message listing them, never a broadcast), and whatever comes from any other peer is ignored as if it had not
arrived (it never becomes a participant, raises no `refused`). A bridge is a link accepted by hand so that chosen things can be
sent, not an invitation to every session: to let a bridged screen in, **both sides** name each other. The predicate is asked
when the transport's peers change and on `presence.refresh()`, and the answer is kept: never per message (a throw counts as
`false`). When the answer changes for a reason the transport does not report (the app invited somebody), call `presence.refresh()`:
the peers that entered get this screen's hello and current view as a newcomer would (and answer with theirs), the peers that left
are told this screen is gone from the session (as `destroy()` tells), forgotten here (out of `participants()` at once, cursor and
view dropped, no longer followed) and sent nothing afterwards, shared document included. `presence.audience()` lists the ids in
it now. With an empty audience nothing is sent (`op()` and `extend().send()` return `false`); an audience of more than 64 peers is
sent in several messages.

## A participant as an actor

A participant is who is there; an actor is whose press it is. They meet by name only: use the participant's `id` as the
actor of a [pointer field](virtual-pointer.md#several-pointers-at-once) (`field.sync(list.map((p) => ({ actor: p.id, x: p.cursor.x * w, y: p.cursor.y * h, down })))`), or as the `actor` of a `createGestures`. Every gesture
and command event then says `e.actor` = that id. Presence does not know the field, and the field does not read presence.

## Shared settings

With `os` (a `createCommands()`), a change made here to a value, toggle or choice is sent as
`setting`, at most `settingsHz` times a second (20) per name, with the latest value winning and the last one always sent;
a setting received is applied with `os.restore()` and never sent back. `settings` chooses which are shared: `true` (all, the
default with `os`), `false`, a list of names, or a predicate. Unknown names and wrong types are ignored, and only `full`
may change settings.

## Simulation

`createSimulation({ hub, participants })` (same entry) plays scripted participants on a memory hub, for a demo
or a test without a second device. Each one joins with its own `createPresence` and plays steps at times in ms:
`{ at, cursor }`, `{ at, view }`, `{ at, op: [type, body] }`, `{ at, setting: [name, value] }`, `{ at, follow }`, `{ at, leave: true }`;
`loop: true` plays the script again. A scripted participant of another account is let in by `audience` like any other (its own
`audience` option, default its account's screens). The clocks are injectable (`now`, `setTimer`, `clearTimer`).

```ts
const hub = createMemoryHub()
const sim = createSimulation({ hub, participants: [{ name: 'Grace', steps: [
  { at: 0, cursor: { x: 0.2, y: 0.2 } }, { at: 800, cursor: { x: 0.6, y: 0.4, down: true } }, { at: 1500, op: ['comment:add', { text: 'here?' }] },
], loop: true }] })
sim.start()
```

## Shared document

For several people editing the same thing live, `createShared` (same entry) gives a replicated key/value document on top of
a presence: you describe your data as keyed JSON values and get live two-way editing, a late joiner's catch-up and repair of
lost messages, without inventing ordering, merging or syncing yourself.

```ts
import { createPresence, createShared } from 'gesture-os/presence'

const presence = createPresence({ transport, session: 'board-42' })
const shared = createShared({ presence, name: 'board:42' })    // screens that pass the same name share the document

shared.on('change', ({ changes, local }) => { for (const c of changes) render(c.key, c.value) })   // value undefined: deleted
shared.set('note/a1/text', 'hello')                            // any JSON value; false when refused here (role, limits, bad key)
shared.set('note/a1/pos', { x: 10, y: 20 })
shared.batch(() => { shared.delete('note/a1/pos'); shared.set('note/a2/text', 'two') })   // one message, one event
shared.keys('note/a1/')                                        // sorted live keys under a prefix; also get, has, entries, size
shared.seed(savedNotes, savedAt)                               // load a document you stored at `savedAt` (ms): see below
localStorage.board = JSON.stringify(shared.snapshot())         // and shared.load(JSON.parse(localStorage.board)) to keep it between sessions
```

The rules, in plain words:

- **One key, one value, last writer wins.** Writes are ordered by a hybrid logical clock (the writer's wall clock, then a
  counter, then its replica id as the last tie-break; it never goes backwards and jumps past any clock it sees). Replicas
  that have seen the same writes hold exactly the same entries, whatever the order or duplication of delivery. A deletion is
  a *tombstone* with a clock, so a late write older than the deletion does not bring the key back. Tombstones are kept;
  `compact(before)` forgets those older than `before`, and is safe only when every replica is past that time (a screen that
  was away and still holds the value would bring it back).
- **A write from the future is refused.** A received clock more than `maxDriftMs` (5 minutes) ahead of this screen's clock is
  dropped (`refused`, reason `drift`): one such write would otherwise make the key lose every later write until that time.
- **Joining.** A newcomer asks one participant for the state (a synced one, with the power to write, is preferred; another is
  tried after a timeout or when the source leaves), receives it in chunks that respect `chunkBytes`, and `synced` turns true
  (and the `synced` event fires; again after a reconnection that was not a resume). Writes arriving meanwhile are merged, not
  lost. Alone, `synced` is true from the start.
- **Repair.** The relay is at most once: replicas also exchange a small digest (count and an order-independent hash of
  key and clock) when someone joins and, a bounded number of times, after their own writes; replicas whose digests differ
  send each other what they hold. Two connected replicas end up equal even if a message was lost. Nothing is sent while idle.
- **The audience is the presence's.** Every message of the document (writes, digests, state) is sent only to the presence's
  audience and read only from it: a bridged screen that was not let in never receives a write and cannot ask for the state or
  inject one; a screen let in later with `presence.refresh()` is brought up to date, one taken out receives nothing more.
- **Roles are the presence's.** By default `full` may write every key, `comment` only keys that start with `comment:`, `observer`
  none; every receiver checks the sender's role as it sees it, and the sender checks its own (`set` returns false). A refused
  write is dropped and raises `refused`. `canWrite(role, key)` replaces the default rule. State offered during a sync or a
  repair is accepted per key from a sender who may write that key, and a participant only offers keys its own role may write:
  an observer reads everything but never serves state, so a newcomer needs someone who can write to catch up.
- **Seeding.** `seed(entries, t)` merges a saved document as writes made at time `t`: two replicas that seed the same saved copy
  agree, and an older copy never undoes a live edit or a newer seed. Seeding what is already there changes nothing and sends no
  state. `load(snapshot)` merges a `snapshot()` (clocks included) and never replaces what is newer here.
- **Limits** (`SHARED_LIMITS`): a key is 1..512 characters (not `__proto__`, `constructor`, `prototype`), a value at most 32 KiB of
  JSON, 10 000 keys (tombstones included), 200 entries per message, a name 200 characters. What is invalid or too big is dropped
  without throwing, on send and on receive. Values are plain JSON: treat what `get` returns as immutable.

What it is not: there is **no text merging inside a value** (two people typing in the same string: the last write wins, so
give each independently edited thing its own key), **no history** and **no undo**, and it is not a database (everything is
in memory on every screen). Use it for boards, forms, settings, lists; for a text document use an editor-grade CRDT.

Not in this lot: declaring which roles a command allows (an op is judged by its type prefix only), comments and pins on the
view, recording and replaying a session, and the rendering of cursors and avatars. The wire protocol is in [SPEC.md](../SPEC.md).

## Cursor chat

`createCursorChat` (same entry) gives each participant a short message next to their pointer, seen live by everyone in the
session, like the cursor chat of a design tool: it shows while it is being typed, stays a few seconds once sent, then goes.
Nothing is kept or replayed; it is not a comment thread.

```ts
import { createPresence, createCursorChat } from 'gesture-os/presence'

const presence = createPresence({ transport, session: 'board-42' })
const chat = createCursorChat({ presence })                  // maxLength 140, holdMs 5000 by default

input.oninput = () => chat.type(input.value)                  // live: the others see each letter (10 updates a second at most)
input.onkeydown = (e) => { if (e.key === 'Enter') chat.send(); if (e.key === 'Escape') chat.clear() }
chat.on('message', ({ id, message }) => drawBubble(id, message))   // message null: it went (mine included)
chat.messages()                                               // everyone's message now, by participant id; also get(id), mine()
```

- **Live, then held.** `type(text)` is what I am typing (`typing: true`), sent at most `hz` times a second (10), the latest
  text winning; '' or only spaces takes it away. `send()` (or `send(text)`) marks it sent: it stays `holdMs` (5 s) on every
  screen, the hold counted from when it was sent (a newcomer gets what is left of it), then goes by itself. `clear()` takes
  it away at once, everywhere.
- **It goes with its writer.** A participant who leaves takes their message with them. A message still being typed is
  repeated every half of `staleMs` (30 s), and the others drop it when they hear nothing for that long (a tab left in the
  background mid-sentence).
- **One line of text.** Control characters and line breaks become spaces, the text is cut at `maxLength` (140, at most
  `CHAT_LIMITS.text`, 500) by code points, never in the middle of an emoji (`cleanChatText`). Receivers clean and cap what
  arrives the same way, and cap a hold at `CHAT_LIMITS.hold` (60 s). Draw it as text, never as HTML.
- **Who may write.** Every role by default: a cursor message is like a cursor. `canChat(role)` narrows it, checked for my own
  messages (`type` and `send` return false) and by every receiver with the sender's role as it sees it (`refused`); taking a
  message away is always accepted. When my role changes to one that may not chat, my message goes.
- **The audience is the presence's** (it rides on `presence.extend`): a bridged screen that was not let in never sees a message.

Drawing the bubbles and the input (a key that opens it at the pointer, Enter, Escape) is the job of a component library.

## Pings

`createPings` (same entry) lets a participant mark a point of the shared view for a few seconds, a "look here": everyone in
the session sees it, and each screen may bring its own view to it (the app moves its own camera). Nothing is kept.

```ts
import { createPresence, createPings } from 'gesture-os/presence'

const presence = createPresence({ transport, session: 'board-42' })
const pings = createPings({ presence, view: () => [...camera.position, ...target] })   // holdMs 8000, perAuthor 3 by default

onKey('!', () => pings.ping())                               // at my cursor, as I last gave it to presence.cursor()
pings.ping({ x: 0.4, y: 0.2, z: 1.5, space: 'part:wheel' })  // or at a point of my choosing
pings.on('ping', ({ ping }) => drawMark(ping))               // appeared (mine included) or given again
pings.on('gone', ({ ping }) => removeMark(ping.id))
pings.list()                                                 // every live ping, oldest first; also get(id)
onMarkClick((ping) => goTo(toWorld(ping.at), ping.view))     // centring the view is the app's, from the author's angle if it likes
```

- **A point like a cursor.** `ping()` takes where my cursor is now (`presence.self.cursor`, null when the pointer is off the
  view: no ping), or the point given: `x`, `y`, a `z` for a point in space, and a `space` naming its frame. Each screen
  places it with its own projection, as it does the cursors, so a ping on a part follows that part.
- **A few seconds, then gone.** A ping stays `holdMs` (8 s) on every screen, counted from when it was made (a newcomer gets
  what is left of it), then goes by itself. `remove(id)` takes one of mine away everywhere; a participant who leaves takes
  theirs with them. Each author keeps at most `perAuthor` (3) live pings, the oldest going first, and my own pings are at
  least `gapMs` (250 ms) apart (`ping()` returns null otherwise), so a held key does not flood the view.
- **The author's view, if the app gives one.** `view` (an option, called at each ping) or `ping(at, view)` gives up to 16 finite
  numbers whose meaning is the app's, a camera's position and target for instance; they travel with the ping (`ping.view`, kept
  as they were when it was made, also to a newcomer), so a screen that goes to the ping may take the author's angle. A view that
  is not one is left out, not the ping (`readPingView`).
- **Who may ping.** Every role by default, like a cursor. `canPing(role)` narrows it, checked for mine and by every receiver
  with the sender's role as it sees it (`refused`); taking a ping away is always accepted. When my role changes to one that
  may not ping, my pings go.
- **The audience is the presence's** (it rides on `presence.extend`).

Drawing the marks, a tray for the ones off screen, and the key or click that makes one, is the job of a component library.

---

<div align="center">

[← Handoff](handoff.md) &nbsp;·&nbsp; [Docs home](README.md) &nbsp;·&nbsp; [Relay →](relay.md)

</div>
