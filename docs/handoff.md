<div align="center">

<img src="media/brand/icons/handoff.svg" width="72" alt="" />

# Handoff

**Send a view to another screen, or copy it: the content, the settings, the menus and the windows arrive as an exact copy.**

<code>import { createHandoff, createHandoffSpatial, broadcastTransport } from 'gesture-os/handoff'</code>

[Quick start](#handoff) · [Notes](#notes) · [Placing devices](#placing-devices-and-dragging-to-an-edge) · [Pairing](#pairing-by-dragging-across) · [Throwing](#the-hand-throws) · [Transports](relay.md#transports) · [API](api.md#gesture-oshandoff)

</div>

---

<p><picture>
  <source media="(prefers-color-scheme: dark)" srcset="media/readme/screens-dark.webp">
  <img src="media/readme/screens-light.webp" alt="A view crosses the edge of one screen to the next, two people see each other's cursors, and a transport links the screens" width="100%">
</picture></p>

`gesture-os/handoff` takes a view and sends it to another screen (a browser tab, a window, a device running the app),
where it reappears as an exact copy. By default it is *moved*: the source closes it once the target confirmed. It can be
*copied*: the source keeps it. The core is pure (no DOM, no network at import time); the link between screens is an
injected `Transport` (`gesture-os/transport`, re-exported by `gesture-os/handoff`).

<!-- example: handoff/minimal -->
```ts
import { createHandoff, broadcastTransport } from 'gesture-os/handoff'

const transport = broadcastTransport({ name: 'Studio tab' })   // the tabs and windows of this browser
const handoff = createHandoff({ transport })            // add os, layout, panels: each part given travels

// What can leave: how to serialize it, how to receive it
handoff.register(el, {
  kind: 'doc',
  serialize: () => doc.export(),
  hydrate: (state) => doc.import(state),
  close: () => closeDoc(),                              // after a send (not after a copy)
})

handoff.on('targets', (targets) => showTargets(targets))   // the screens that can receive

async function sendTo(target: string) {
  const res = await handoff.send(target)                // or handoff.copy(target)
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

What travels, and who owns it: the **content** is the app's (`serialize` / `hydrate`); the **settings** are `os`
(`os.snapshot()`: the values of `createCommands()`); the **menus** are `layout` (mode, collapsed zones, active tools); the
**windows** are `panels`. A part is any object with `snapshot()` and `restore()` ([Commands](commands.md#toggles-and-choices), [Layout](layout.md#saving-the-users-arrangement) and [Panels](panels.md#snapshot) have them). On the target the content is hydrated
first, then the settings, the layout and the panels: what the content creates must exist before it is set. `handoff.capture()`
and `handoff.apply(state)` do the same without a transport (save a view, restore it).

## Light views

Some things to send are not a whole view: a small block that must not touch the menus and windows of the screen that
receives it. Two options of the registered view say so.

```ts
handoff.register(clip, {
  kind: 'clip',
  parts: false,               // only the content: no settings, menus or windows, neither taken nor restored
  implicit: false,            // never the view taken when `view` is omitted
  serialize: () => clip.value,
  hydrate: (content) => clip.receive(content),
})

await handoff.send(peer)                        // still the board: the only view taken by default
await handoff.send(peer, { view: clip })        // the clip, and only its content
```

- `parts` is `true` (the default: all of them), `false` (none) or a list among `'settings'`, `'layout'` and `'panels'`. On
  the source a part left out is `null` in the state and its `snapshot()` is not called. On the target the view registered
  there decides: a part it does not take is never restored, even if the state received holds one.
- `implicit: false` keeps a view out of the choice made when `view` is omitted (`send`, `copy`, `view()`, `capture`, the
  commands `handoff.send` and `handoff.copy`, the spatial controller). The default then stays the only other view; with none
  left, or several, the result is `no-view`. Declaring such a view next to an application's changes nothing for its calls.
- `handoff.targets()` lists the screens that accept a kind of a view taken by default (every shared kind when no view
  is), so a screen that only takes the light kind never shows among an application's own targets. `handoff.targets(view)`
  lists the screens that accept that view's kind. The `targets` event fires when either list changed, with the default one.

## Notes

A note is a small block, text and freehand strokes, that a screen holds and sends to another with the same gesture as a
view. `createNotes` keeps the notes of a screen and makes them travel through the app's own handoff (two handoffs on one
transport do not work together). It registers a light view (kind `NOTE_KIND`, `'note'`), so receiving a note never touches
the settings, menus or windows, and declaring it changes nothing for the calls that send the app's view. It draws nothing.

```ts
import { createNotes } from 'gesture-os/handoff'

const notes = createNotes({
  handoff,
  name: 'Studio tab',                                    // the author shown on the other screens
  store: { load: () => JSON.parse(localStorage.notes ?? 'null'), save: (d) => { localStorage.notes = JSON.stringify(d) } },
})
notes.on('change', draw)                                 // notes.list(): the same array until it changes
const note = notes.create({ text: 'Call back' })
notes.stroke(note.id, [0.1, 0.8, 0.4, 0.9])              // x0, y0, x1, y1... in 0..1 of the note's box
await notes.send(note.id, notes.targets()[0].id)         // [{ ok: true, to, note, id, mode: 'move' }]
```

- **A note** is `{ id, text, strokes, at, pinned, page, author, from, t }`. `text` is plain text (never HTML; control
  characters other than line breaks and tabs are removed). `at` is its top-left corner as shares of the host; the renderer
  keeps it whole in view. `pin(id, page?)` sticks it (`page`: the app's own page id): a pinned note does not move, and
  sending it sends a copy. `create({ page })` makes one pinned on that page.
- **Sending.** `send(id, to)` takes one screen or several (`targets()`: those that accept notes) and resolves with one result
  per screen. It moves the note: it leaves once the screens answered, if at least one confirmed it (several screens each get
  a copy first). With `mode: 'copy'`, or when pinned, it stays. A note edited or drawn on while it was on its way stays too.
  A handoff sends a view once at a time: further sends wait their turn.
- **Receiving.** A new note is added near the middle, `from` the sender (`{ id, name }`), `author` whoever made it. A note
  **sent back keeps its id**: if it is still here, its text and strokes are replaced and it keeps its place, pin, page and
  author. `on('received')` gives `{ note, from, via?, updated }` (`via`: the edge it came through), `on('refused')` gives
  `{ from, reason }` (`invalid`, `refused`, `sender-limit`, `limit`); the sender then keeps its note. `canReceive(note, ctx)`
  refuses what the app does not want; `accept` of the handoff still decides who may send at all. A refusal is foreseen, so
  the screen that refuses logs nothing (an exception thrown by `canReceive` is still logged).
- **Why it was refused.** On the sender, a failed result of `send` / `reply` has `code`, the other screen's `reason` above
  (`invalid`: not a note for it, which includes one over its limits of text, strokes or points; `limit`: it already holds
  30 notes). The source's `transfer` event and the result of a dragged note (`spatial.end`) have it too. No `code`: unknown
  (a timeout, a screen that left, another failure); `reason` and `message` are what they always were. The code is read from
  the `message` the other screen sends back, so screens of 0.9.0-rc.12 give it as well.
- **Reply.** `reply(id)` sends it back to `from`: that peer while it is online, else the only screen with the same name (a
  peer id does not survive a reload). `no-target` otherwise, and for a note made here.
- **Dragging a note to an edge.** `notes.view` is the view to give the [spatial controller](#placing-devices-and-dragging-to-an-edge).
  `aim(id)` names the note the next transfer carries and says its mode:

  ```ts
  const mode = notes.aim(note.id)                        // 'move', or 'copy' when pinned
  spatial.start(at, { view: notes.view, mode })
  // ... move, then end(at); afterwards: notes.aim(null)
  ```

  The option `preview(note)` gives the picture shown on the target while the note is dragged to it (a `data:image/...` of
  at most 64 KB); without it the target shows its plain card.

- **Keeping them.** `store.load()` is read once at creation and `store.save(data)` called after each change; errors are
  caught and logged, damaged entries left out. `restore(data)` replaces the notes with what a store holds now (another tab
  wrote it) without saving back; `snapshot()` is what `save` gets.
- **Limits** (`NOTE_LIMITS`): 1000 characters, 200 strokes and 4000 points a note, 30 notes a screen, 3 notes received from
  one sender and still here (an update does not count). Past them a note received is refused, not cut.

A runnable page is in [`examples/notes/`](../examples/notes/) (open it in two tabs).

- **Move or copy.** `send(id)` moves, `send(id, { mode: 'copy' })` and `copy(id)` copy. On a move the source's `close()` is
  called only after the target applied the view and answered; on a refusal, a timeout (`timeoutMs`, 8 s), a `cancel()` or a
  failed send nothing is closed and the result says why (`refused`, `timeout`, `cancelled`, `unsupported-kind`, `failed`,
  `too-big`, `busy`, `no-target`, `no-view`). A view is sent once at a time. `cancel()` stops a transfer the target has not
  applied yet; one it applied stays there (the source then keeps its own view too).
- **Who may send.** `accept(offer)` decides on the target; the default accepts the screens of your own account or browser
  (peers of kind `'own'`) and of an open bridge (kind `'bridge'`, see [Relay › Bridges](relay.md#bridges)). A bridge exists only
  after the person on the receiving side agreed to it, and while it is open its screens accept transfers without another
  question. Before this default, `'bridge'` peers were refused; pass `accept` to ask each time (or to keep refusing).
- **Through a bridge.** The other screen does not share your account: it cannot open a link into your storage and may not
  be allowed to see everything you can. `serialize(ctx)` gets `ctx.target` (a `Peer` with `kind`): when `ctx.target.kind` is
  `'bridge'`, send the content by value, not a reference (an id, a URL that needs your session), and send a restricted
  version if the document has parts that are yours alone. On the other side `hydrate(content, ctx)` sees `ctx.source.kind`
  and can treat a document that came from a bridge as a copy. `targets()` lists bridge screens with `kind: 'bridge'`, so the
  UI can mark them. The move or copy goes both ways: the guest can send back.
- **Commands.** With `os` (or `commands`) `handoff.send` (`{ to?, mode? }`), `handoff.copy` and `handoff.cancel` are
  registered (the spatial controller adds `handoff.throw`, see [The hand throws](#the-hand-throws)), so a key, a gesture or a hand pose can start a transfer; with a single target `to` is optional.
- **Events.** `handoff.on('targets' | 'transfer' | 'received' | 'sent', fn)`: `transfer` reports every state change on both
  sides (`offering`, `receiving`, `done`, `failed`, `cancelled`; a failure has `reason` and, when known, `message`, the same free
  text as the result's, for the app to show or not), `received` fires on the target after the view is applied,
  `sent` on the source after the ack. A view may name the refusals of the other screen: `refusalCode(message)` turns the
  message it sent back into a `code` on the failed result and on the source's `transfer` event (the notes do).

Transports that exist today are described in [Relay › Transports](relay.md#transports): `createMemoryHub()` (in-process, for
tests and demos), `broadcastTransport()` (the tabs and windows of one browser, over BroadcastChannel; a tab that closes or
crashes leaves the target list), `relayTransport()` for screens on other devices (through the account relay, see
[Relay](relay.md)), `socketTransport()` for fast links on a local network (a hub you run, no accounts: [Socket link](relay.md#socket-link)) and `directTransport()` for a direct path between two screens. The wire protocol is in [SPEC.md](../SPEC.md), and a runnable page is in
[`examples/handoff/`](../examples/handoff/) (open it in two tabs).

## Placing devices and dragging to an edge

Chips are the base. On top of them the person can place their devices on a plan once (a few millimetres off is fine), and
then drag the view towards a screen edge that has a neighbour: the edge lights, the neighbour shows the card coming in
at the right height in real time, and a release (or a throw) sends the view there. The library provides the model, the
maths, the protocol and the progress values; **it draws nothing**, a component library does.

```ts
import { createHandoffSpatial, trackHandoffSpatial, approxSizeMm } from 'gesture-os/handoff'

const spatial = createHandoffSpatial({
  handoff, transport,
  device: 'studio-laptop',                                // this screen's stable id: the app keeps it across reloads
  size: () => ({ width: host.clientWidth, height: host.clientHeight }),
  store: { load: () => JSON.parse(localStorage.gosPlan ?? 'null'), save: (a) => { localStorage.gosPlan = JSON.stringify(a) } },
})
spatial.place({ x: 0, y: 0, ...approxSizeMm(innerWidth, innerHeight) })                  // this screen, on the plan
spatial.place({ x: 330, y: 40, width: 70, height: 150 }, 'phone')                         // a neighbour to its right
trackHandoffSpatial(host, spatial)                                                         // data-gos-handoff* and --gos-handoff-*

layout.on('card:drag', (e) => {                           // an item { "type": "action", ..., "drag": true }: see Layout › The drag stream
  const at = { x: e.at!.x - hostLeft, y: e.at!.y - hostTop }                               // host coordinates
  if (e.phase === 'start') spatial.start(at)
  else if (e.phase === 'move') spatial.move(at)
  else if (e.cancelled) spatial.cancel()
  else void spatial.end(at)                               // sent, or null: the card springs back
})
```

- **The plan** is `Arrangement`: `{ v: 1, t, screens: { [device]: { x, y, width, height } } }` in millimetres, origin top
  left, y down. Pure functions in `gesture-os/handoff`: `place`, `unplace`, `neighbours(a, device, { gap })` (facing edges
  within `gap`, 30 mm, whose spans overlap: the span of my edge that touches, and `map(pos)` from my position along the edge to
  the neighbour's), `neighbourAt`, `snap(a, device, rect, { within })` (for the placement screen: touches or aligns with the
  screens nearby, never overlaps), `approxSizeMm`, `isArrangement` (a lenient, bounded reader for what comes from a
  network or a storage). A device that is not placed has no neighbour: it stays a chip.
- **Screens that do not touch.** `neighbours(a, device, { reach: 'direction' })`, and `createHandoffSpatial({ neighbours:
  { reach: 'direction' } })` for the controller, make an edge lead to every screen that lies in its direction, however
  far, and even to one that overlaps this one (the windows of one desktop are rarely tiled; an overlapping window counts
  for the one direction its centre mostly lies in). An edge with a screen in its direction leads somewhere over its whole
  length; where along the edge only chooses between several screens: the nearest takes the part of the edge it faces, a
  farther one what still shows either side of it, and the parts that face nothing go to the span next to them. A screen
  beyond a corner gets the free end of both edges of that corner (`corner`, a share of the edge, 0.25; 0 leaves such
  screens out). A screen wholly behind a nearer one is not offered by that edge: it stays a chip. The controller then
  reads the plan without the screens that are offline, which would hide the ones behind them. The default (`touch`) is
  unchanged.
- **The plan is shared.** `setArrangement` / `place` / `unplace` save to `store`, and send the plan to the other screens of
  the account; the last change wins (`t`, the larger text on a tie), also for a screen that joins later. It never goes
  through, nor comes from, a bridge peer. `spatial.screens()` lists the known devices (placed ones, online or not, and online
  ones not placed yet) for the placement screen; `spatial.neighbours()` the ones of this screen, with `peer: null` when
  the device is offline (not a drop target).
- **Aiming.** While the card is dragged, `spatial.aim` (and `on('aim')`, at every move) says the edge within `edgeZone` (72 px)
  that has an *online* neighbour at that position, `pos` along it, `progress` from 0 (outside the zone) to 1 (at the edge) and
  the `target`. A finger cannot pass the physical edge, so the zone starts before it and the speed counts: `velocity` is
  smoothed from the last moves.
- **Where the app takes the drop itself.** A bar or a chip of the app's may stand inside an edge zone (a bar docked at the
  top of the view). Give `aim: false` with the positions over it, `spatial.move(at, { aim: false })` (also on `start`): no
  edge is aimed at there, the neighbour stops seeing the card come, and a release there sends nothing through an edge (no
  throw, no pairing exit). It holds for that position only; the next `move` without it aims again.
- **The neighbour sees it coming.** Up to `previewHz` (30) times a second the target gets a preview; `on('incoming')`
  there gives `{ id, from, edge, pos, progress, mode, kind, image }`: `edge` is *its own* edge the card comes through and `pos`
  the mapped position along it. `image` is the view's `preview()` (a `data:image/` URL of at most 64 KB, asked once at the
  start of the drag, never waited for) or null. `null` ends it: the card left, the drag was cancelled or dropped, the sender
  disappeared, or 2 s passed without news.
- **Release.** `end()` sends (`handoff.send` with the edge it comes through) when the aim is at least half way, or the
  speed towards that edge is at least `flingSpeed` (1.2 px/ms); a throw from further away counts too when the line lands
  on an edge that has an online neighbour. Otherwise it resolves `null`. `on('drop')` always fires, with the result.
  The target's `received` and `transfer` events carry `via: { edge, pos }` so the card can enter through the right edge.
- **What a renderer reads.** `trackHandoffSpatial(el, spatial)` sets `data-gos-handoff` (`idle` | `aiming` | `incoming`),
  `data-gos-handoff-edge`, `data-gos-handoff-mode` and the custom properties `--gos-handoff-progress`, `--gos-handoff-pos`
  (0..1), `--gos-handoff-x`, `--gos-handoff-y` (the pointer, px, aiming only), `--gos-handoff-vx`, `--gos-handoff-vy` (px/ms),
  and returns a cleanup. No styles: light the edge, draw the ghost, spring the card back on a `null` drop.
- **What is approximate.** The sizes (`approxSizeMm` assumes 96 CSS px per inch; a phone's real density differs) and the
  placement (by eye), so a neighbour is "about there"; a gap of a few centimetres is tolerated on purpose. The mapped
  position is proportional to the edge span, not to the physical distance. `pos` is a hint to draw with, never an address.

## Pairing by dragging across

Placing devices by hand is the fallback. The plan can also fill itself: a drag that leaves one screen through an edge and
comes in at another one a moment later says that the two are neighbours across those edges. No hardware, it works
everywhere, and it is precise enough for a plan that is approximate anyway. It only ever *proposes*: the person decides.

```ts
const spatial = createHandoffSpatial({ handoff, transport, device, size, store,
  sizeMm: () => ({ width: 70, height: 150 }),             // optional: the real size in mm (default approxSizeMm(size()))
  // autoAccept: true,                                    // optional: no question, the proposal is applied at once
})
watchEdgeEntries(host, spatial)                           // the other half: a pointer coming in through an edge

spatial.on('pairing', (e) => {
  if (e.phase === 'proposed') showQuestion(e, () => spatial.acceptPairing(e.id), () => spatial.declinePairing(e.id))
  else closeQuestion(e)                                   // 'accepted' | 'declined' | 'expired' (after pairTtl, 15 s)
})
```

- **Source.** A drag released (or thrown) through an edge that has no placed neighbour at that position sends an `exit`
  notice to the other screens of the account (`own` peers only; never a bridge) and emits `{ phase: 'exit', id, edge, pos }`
  so a renderer can say "bring it to the other screen". Nothing is transferred: there was no target. An exit through an
  edge that has a neighbour, online or not, is the normal transfer.
- **Target.** `watchEdgeEntries(el, spatial, { edgeZone, inward })` (DOM, passive listeners, never `preventDefault`) reports
  `spatial.entered({ edge, pos })` for a pointer, mouse, finger or pen, whose first position on `el` is within `edgeZone`
  (72 px) of an edge and that then moves `inward` (6 px) in. Without the helper, call `entered` yourself. It is ignored
  (returns `false`) unless another screen's drag left within `pairWindow` (2500 ms). The window is measured on the
  receiving screen's own clock, from the time the notice *arrived*, so screens whose clocks differ still pair. Several
  screens may report an entry for one exit: the first one the source gets wins.
- **The proposal.** The source computes it and both screens get the same `{ phase: 'proposed', id, from, to, edge, entryEdge,
  rects, moves }`: `from` is the screen the drag left and `to` the one it entered, each `{ device, peer, name }`; `edge` is the
  source's edge, `entryEdge` the edge of the other one (not `opposite(edge)` when that screen is turned: it is placed across
  `edge` all the same, rotation is not modelled, and a renderer may warn); `rects` the two screens as they would be placed
  (mm); `moves` the device that was already placed and would move (both were placed), else `null`. Neither placed: the source
  goes to the origin and the other next to it. One placed: the other goes next to it. Both: the entering one moves. In all
  cases the exit position and the entry position face each other. `acceptPairing(id)` on either screen applies it through
  the normal plan change (saved, synced, last change wins) and tells the other (`accepted`); `declinePairing(id)` says
  `declined`; nobody answering in `pairTtl` is `expired`. `spatial.pairing` is the proposal waiting, or `null`.
- **The geometry alone.** `pairPlacement(arrangement, { from: { device, edge, pos, mm }, to: { device, edge, pos, mm } })`
  returns `{ rects, moves }`, pure.
- **Limits.** Everything received is validated and bounded (one pending exit per peer, sizes, numbers); a malformed or
  stale message is dropped; the source accepts one entry per exit.

### Windows of one computer

Two windows of the same computer can read where they are (`screenX`, `outerWidth`...). Give
the controller a `desktop` key that is the same for the windows of one computer (an id the app keeps in `localStorage`,
which the windows of one browser profile share): it travels in the `device` message. Then
`trackWindowPlacement(spatial, { intervalMs: 1000 })` places *this* window on the plan from its position and follows it
(no event reports a window move, so it polls at a low rate) as soon as an online screen announced the same key; it stops
on `spatial.destroy()` or when you call the function it returns. Other devices are never moved by it.
`windowPlacement(win?, { ppi?, content? })` is the reading alone (the rectangle in mm, or `null`; it never throws).
It lives in its own file (`spatial-window.ts`), takes `win` as an argument and feature-detects what it reads. The
Window Management API (`getScreenDetails()`) could refine it with the true size and position of each monitor; it is not used.

### Cursor crossing (experimental)

**Experimental: the API and the messages may change.** My mouse cursor leaves this screen by an edge that leads to
another one (the plan above), shows up there as a *guest* and acts on that page: it hovers, clicks, drags and scrolls.
Pushed back against the edge it came through, or called back, it comes home. **Mouse only**, and the keyboard is not sent.

```ts
import { createCursorCrossing, attachCursorCrossing } from 'gesture-os/handoff'

const crossing = createCursorCrossing({ transport, spatial, size: () => ({ width: innerWidth, height: innerHeight }) })
const binding = attachCursorCrossing(crossing)          // feeds it the mouse, gives each guest an air pointer

crossing.on('edge', drawHint)                           // { edge, pos, progress, against, dwelling, target } or null
crossing.on('state', drawHint)                          // idle, near, ready, blocked, asking, away
crossing.on('away', drawAwayLine)                       // where my cursor is, or null
crossing.on('guest', drawCursor)                        // { type: 'enter' | 'move' | ... | 'leave', guest }
```

The library draws nothing. `examples/crossing/` draws the guests' cursors (give them `pointer-events: none`), a hint on
the edge and a line while the cursor is away.

In an `edge` event, `against` says only that the cursor is within `trigger` px of the edge; `dwelling` says the dwell is
running or over (`ready`, `blocked`), so draw a filling line from `dwelling`.

- **Leaving.** The cursor must stay against an edge that leads to an *online* neighbour (`trigger`, 2 px) for `dwell`
  (150 ms) with no button held. Then the state is `ready`, the binder asks for Pointer Lock and calls `start()`, and the
  target answers. In a window that is not full screen, a cursor pushed past the edge leaves the page and nothing crosses:
  the gesture suits full screens and kiosks best.
- **Pointer Lock is needed.** A browser may grant it only within a few seconds of a click on the page, so a first crossing
  can end `blocked`: say "click to cross", the next click crosses (and reaches nothing else). No click is needed after a
  return through the edge; after Escape (the browser releases the lock) one is needed again. How strict this is depends on
  the browser. Without Pointer Lock (`binding.supported` false) nothing is sent; guests are still received.
- **Coming back.** Push the guest `push` px (30) against the edge it came through, press Escape, or call
  `crossing.back()`. The other screen can send it home (`dismiss(id?)`).
- **While away**, my own mouse events do not reach the page (`mute`, default true).
- **My keyboard still types in my own page** while my cursor is away: keys are not sent and not muted; only Escape
  matters to the browser, which releases the mouse.
- **Who may come.** `accept`, by default only my own screens (`peer.kind === 'own'`); `false` for nobody, or a function.
  `send: false` keeps my cursor here. **A screen that lets a cursor in lets that person click anything on it**: widen
  `accept` only for people you would hand the mouse to.
- **What a guest cannot do** (it is an [air pointer](virtual-pointer.md#on-the-page-the-air-pointer), its events are synthetic): open a native `select`, click
  inside an `iframe`, trigger a real `:hover` or `:active` (style `[data-gos-air]` too), or anything that needs a user
  gesture. An application that calls `el.setPointerCapture` itself must use `capturePointer(el, pointerId)`, which also
  works for a guest.
- **A screen that goes quiet** loses its guest after `guestTtl` (6 s); the sender's ask times out after `askTimeout`
  (1.5 s).
- Without the binder, drive the model yourself: `hover`, `start` / `block`, `move`, `down`, `up`, `wheel`, `back`, and
  the `guest` event on the other side. The model has no DOM; its clock and timers can be injected.

What was checked: two windows of one Chromium (headed, on a virtual display) driven by a real mouse under Pointer Lock.
What was not: other browsers, two physical screens, a touchpad, a network transport, and the refusal of a first crossing
made without any click (that Chromium granted the lock without one).

### The hand throws

With `os` (or `commands`, as for `createHandoff`) the controller registers `handoff.throw`
`{ edge: 'left' | 'right' | 'top' | 'bottom', pos?: 0.5, mode?: 'move' | 'copy', view? }` and `handoff.throwCopy`: they send the
view to the *online* neighbour across that edge at that position, with the same `via`, `aim` and `drop` as a released
drag (a renderer animates them like a thrown card), and return `false` when there is none, so a binding falls through.
`spatial.throwTo(edge, opts)` is the same without a command. A binding line has no arguments of its own: the command
gets the trigger's. So there are two ways to say the edge without code. `handoff.throwLeft`, `handoff.throwRight`,
`handoff.throwTop`, `handoff.throwBottom` (and `handoff.throwCopyLeft`...) fix it, and `handoff.throw` reads `direction`
(`'left'` or `'right'`) when there is no `edge`, which is what the wall recognizer's `hand:flick` carries in its `detail`:

```json
{ "bindings": {
    "handoff.throw": ["hand:flick"],
    "handoff.throwRight": ["key:Mod+Alt+ArrowRight"],
    "handoff.throwLeft": ["key:Mod+Alt+ArrowLeft"]
} }
```

`hands.use('wall')` and `bindHands(hands, os)` are all that is needed on the hand side. A flick to the *right* of the
picture (as the recognizer reports it: check it on your camera, a mirrored one swaps the sides) sends the view to the
right neighbour. There is no separate swipe trigger: `hand:flick` is the one that exists today, and it needs the `wall`
recognizer. Another hand trigger (`hand:fist`, a held pose) fits a fixed edge the same way:
`"handoff.throwRight": ["hand:thumbupHold"]`.

---

<div align="center">

[← Layout](layout.md) &nbsp;·&nbsp; [Docs home](README.md) &nbsp;·&nbsp; [Presence →](presence.md)

</div>
