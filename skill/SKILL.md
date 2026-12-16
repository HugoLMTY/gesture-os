---
name: gesture-os
description: Use before adding or changing any pointer/touch gesture or shortcut in an app that uses GestureOS.
---

# GestureOS: adding or changing a gesture

One press yields tap, hold, hold+drag (and plain drag) as events. Handlers are asked by priority; the first to return `true` takes the gesture.

1. Always go through `gestures.on(type, handler, opts)`. Never write `pointerdown` listeners or long-press timers by hand.
2. Before writing code, read the existing handlers: call `gestures.describe()` (or grep for `.on(`). State in your answer what the new gesture overlaps (same type, button, kind, mods) and which priority you chose and why.
3. Thresholds (tolerance, hold delay, double-tap timing) come only from config (`gesture-os.config.json` / user settings via `resolveConfig`). Never hard-code them in a handler. Separate long-press tolerances: `press.holdPx` / `holdTouchPx` (null = tap tolerance); `press.holdDragPx` (null = tap tolerance, 0 = a held object drags from the first pixel). `attach(..., { blurCancels: false })` ignores window blur. A per-press hold delay is returned from a `'press'` handler as `{ holdMs }`. A cursor with no button (hand, gamepad, gaze) that must hold on a target returns `{ holdMs, sticky: true, inside }` (sticky: moving does not disarm the hold or start a drag) and shows its ring with `createGauge({ fillMs, drainMs })`, one per target; never `holdPx: 1e9` or a hand-made drain.
4. Modifiers are event data (`e.mods`), not separate events. Use `opts.when` (`button`, `kind`, `mods`) as a cheap pre-filter, and read `e.mods` live inside drags.
5. Return `true` only when the handler actually takes the gesture. Return nothing or `false` to let lower priorities try. `'press'` and `'held'` are informational and never claimed.
6. Give every handler an `id` (e.g. `part.move`) and a `label` so help tables built from `describe()` stay correct.
7. Keep the computation pure (input: event data, output: new state or command) and cover it with `node --test`. Handlers stay thin.
8. Two-finger view math (pan, zoom, rotate) belongs to the view-gesture module, not to press handlers. A press handler only reacts to `multiTap` or `cancel` with `reason: 'multitouch'`.
9. Drags: `start` is where you claim; later `move`/`end` arrive only for the owner. Handle `e.cancelled` on `end` (undo, do not commit).
10. Unsubscribe with the function returned by `on(...)` when the owning component goes away.
11. Selection rectangle: GestureOS supplies the drag (`drag` or `holdDrag`) and the pure `marquee()`; drawing and the objects' hit test stay in the app.
    - Never hand-roll the rectangle or its mode: `const m = marquee(e, cfg.marquee)` with `cfg = resolveConfig(...)`. Rightward = whole objects inside, solid frame; leftward or Shift = objects touched, distinct look (dashed green in Strive apps). Which of direction/Shift counts is the per-app `marquee.crossing` config, never hard-coded.
    - Recompute `m` on every `move` from the event, so crossing back over the start point or pressing Shift mid-drag switches the frame and the preview live.
    - A key never means both "crossing" and "add to selection" in the same view: if Shift adds, set `marquee.crossing` to `'leftward'`; add with another key otherwise.
    - Hit-test screen boxes with `marqueeTakes(m, box)` (or `rectContains` / `rectIntersects`); an `m.empty` rectangle takes nothing.
    - On `end` with `e.cancelled` (Escape, blur, lost pointer), remove the rectangle and change nothing.
12. A progress ring or bar for a long press = a `holdProgress` handler (draw on `start`/`move`, remove on `end`, read `e.progress`/`e.elapsed`), never a local timer or `requestAnimationFrame` loop. Cancelling a press when the pointer leaves its target = return `{ inside }` (e.g. `insideOf(el)`) from a `'press'` handler, not a `pointerleave` listener.
13. A non-mouse cursor (hand tracking, gamepad, game character) goes through `createVirtualPointer(gestures, ...)` (`move`, `down`, `up`, `cancel`), never by calling handlers directly or faking DOM events.

## Floating panels (`gesture-os/panels`)

1. Draggable, collapsible, resizable windows over a host zone are `createPanels` panels, never hand-written drag, resize or snap code. The title bar and handle go through `panel.mount({ root, bar, resize })`; do not add `pointerdown` listeners to them.
2. Never hard-code thresholds (margin, snap distance, drag threshold, key steps, minimum sizes). They come from `panels` in the layered config (`resolvePanelsConfig`); the drag threshold is `panels.dragPx`, else `press.tapPx`.
3. Style through the `data-gos-*` attributes (`ready`, `animate`, `dragging`, `resizing`, `collapsed`, `pinned`, `visible`; present = true), not classes toggled in JS. No CSS ships with the kit; the app decides whether a hidden panel is rendered.
4. Use one `createPanels` per host zone. Persistence is an adapter (`localStorageStore`, `layeredStore`, or a `PanelStore`); with `autosave: false` the draft is saved by `panels.save()` and `dirty`, `revert()`, `rearrange()` drive the toolbar.
5. Controls inside the title bar must be `button, a, input, select, textarea` or carry `data-gos-no-drag`, otherwise they start a drag.
6. In Vue use `providePanels` once and `usePanel(def, { root, bar, resize })` per panel; vue imports live only in `gesture-os/panels/vue`.

## Commands, bindings and values

1. An action the user can trigger (menu, undo, orbit, explode) is a command: `os.command(name, handler)` from `createCommands({ gestures, bindings })`. Never bind a key, a click or a gesture to a function directly; add the trigger to the `bindings` config (`"menu": ["mouse:rightClick", "touch:hold", "key:Shift+F10"]`) so users can rebind it.
2. Check what is bound first: `os.describe()` or the `bindings` key. A trigger is `<origin>:<gesture>`; the origin is `mouse`, `touch`, `touch2`..`touch5`, `key`, `hand`, `offhand`, `hands`, or a layout object (`undo:tap` calls the command `undo`). Validate with `checkBindings` and write the key with `Mod`, never `Ctrl` or `Meta`, for a shortcut.
3. Returning `false` from a command means "not taken, ask the next one". Use `when` (`"!tool:wire"`, `"mode:edit"`) or `priority` to separate overlaps, not hand-written `if`s on the event. Two names on one trigger with no `when` is a `checkBindings` warning.
4. A drag command is `{ start, move, end }`: return `false` from `start` to refuse; handle `e.cancelled` on `end`. Keys go through `attachKeys(window, os)`, never a `keydown` listener.
5. A continuous setting (explode, opacity, zoom, volume) is a value: `os.value(name, { range, get, set, commit, snap, smooth })`. Every writer goes through GestureOS: gesture or hand through bindings (`map`, `gain`, `smooth`), keys through `step`, a slider through `os.grab(name, 'slider')`, MCP through `os.run(name, { to })`. Never write the setting from two places. Put the undo entry in `commit`, not in `set`; an end with `e.cancelled` never commits.
6. A skin that shows a value subscribes with `os.watch(name, fn)`; after a change the app made itself call `os.notify(name)`. `os.snapshot()` and `os.restore()` are the plain-JSON state of every setting (`{ values, toggles, choices }`).
7. An on/off switch is `os.toggle(name, { get, set, commit })`, a one-of-a-list setting `os.choice(name, { options, get, set, commit })`: a discrete trigger or `os.run(name)` flips / goes to the next option, `os.run(name, { to })` sets, `{ by }` steps a choice. Same watchers (`os.watch('*', fn)` hears all), `notify` and `when` as values.
8. A layout `toggle` item follows a registered toggle of its name (or its `setting` field) and a tap flips it, so keep that state out of the app; `choice` + `option` do the same for mutually exclusive items.
9. Panels: `panelCommands(panels, os)` gives `panel.pin`, `panel.collapse`, `panel.open`, `panel.close`, `panel.reset`, `panels.save` and the `panel.opacity` value; bind them in config, do not write them by hand.
10. To carry the floating windows to another screen, send `panels.snapshot()` (JSON) and call `panels.restore(snapshot)` there: positions are kept as shares of the host, so they land at the same relative place. Never copy pixel positions by hand.

## Pages (`gesture-os/pages`)

1. A list of screens with one current (dashboards on a wall, tabs, a carousel) is `createPages({ pages, config })`: `next()`, `prev()`, `go(id)`, `setPages(list)` when the list changes; never keep an index of your own. A page with `on: false` is not in `pages.list`. `go` returns `false` for the current or an unknown page.
2. Going back after nobody touched the screen is `config.idleMs` + `idlePage`; call `pages.touch()` on any activity that is not a page change. Do not write a second timer.
3. A dragged track: `attachPager(el, pages, { axis })` feeds `beginDrag` / `dragTo` / `endDrag`; draw the track from `pages.index + pages.drag.offset` (in pages) and listen to `drag` and `change`. The pager never starts from controls or scrolling elements: mark others `data-gos-no-drag`. A hand drag does the same with `pages.beginDrag()`, `dragTo(offset)`, `endDrag({ velocity })`.
4. Commands: `pageCommands(pages, os)` gives `pages.next`, `pages.prev`, `pages.go` (`id`); bind them in the config. In Vue: `providePages(options)` once, `usePages()` below.

## Apps (`gesture-os/apps`)

1. A thing that fills the screen or sits in a page (a game, a clock, a settings screen) is an application: `apps.register({ id, name, mount(el, ctx) { …; return { unmount } } })` on `createApps({ box: elementBox, commands: os })`; open it with `apps.open(id)`, never with your own show / hide flags. A run is `starting`, `active`, `paused` or `suspended`; what must survive a suspension goes in `instance.snapshot()` and comes back as `ctx.state`.
2. The DOM: `createAppStage(host, apps)` gives each run its own child (`data-gos-app`, `data-gos-state`, `inert` unless active) and attaches it; hide `[data-gos-state="paused"]` in your CSS. An application never reads `window.innerWidth`: its size is `ctx.box()`, the box of its element.
3. Commands: `appCommands(apps, os)` gives `app.open` (`id`), `app.close`, `app.home`, `app.next`, `app.prev`, `app.switcher`; bind them in the config. The application answers first (`ctx.command` handlers), the system is the fallback, and a trigger in the application's `claims` is not taken by the system unless it is in `always`. A screen with one base application is `resolveProfile('kiosk', { kiosk: id })`: `app.open` goes over the base, `app.home` comes back.
4. A run sent to another screen: `appView(apps, run)` is a handoff view (`app:<id>`, `{ app, state }`), with no import of the handoff module. In Vue: `provideApps(options)` once, `useApps()` below; an application with no `mount` is drawn by a component that calls `useAppRun(hooks)` under `provideAppRun(run)`.

## Layout (`gesture-os/layout`)

1. An app's menus (dock, rail, strips, launcher, floating-panel buttons) are a JSON layout read by `createLayout` / `createLayoutCore`, never hand-written visibility and key code. Validate it with `checkLayout` (errors and warnings) and render only `layout.view()`.
2. What an item does is a trigger `<item>:<gesture>`: bind it in `bindings`, or `layout.on('wire:tap', fn)` (return `false` to pass). Do not put click handlers on item elements; register them with `layout.item(el, id, zone)` / `useLayoutItem`. Tools and panel buttons toggle by themselves.
3. Conditions (`show`, `when`, `active`, `modified`, `badge`) read the app state function given as `state`; call `layout.refresh()` (or `watchLayoutState`) when it changes. Never filter items in the template.
4. An item is placed once per mode and screen size: a panel button and its window are two ids with the same `"panel"`. Item keys are `key:` strings with `Mod`; `layout.bindings()` is dynamic, read it at each dispatch.
5. Floating panels keep out of docked zones with `createPanels({ keepOut: layoutKeepOut(() => layout) })` and `layout.zone(el, id)`; do not subtract the menus' sizes by hand. Menu navigation is `layoutCommands` (`layout:next`, `layout:activate`...) with `LAYOUT_BINDINGS`.
6. A user's arrangement is `layout.moveItem` and is saved with `layout.snapshot()` / `restore()`; a keyboard activation of a native button emits `tap` with `source: 'key'` from a `click` with `detail === 0`.
7. A handle is an item with `"drag": true`: `layout.on('<item>:drag', e => ...)` or a `{ start, move, end }` command bound to `<item>:drag` follows `e.phase` / `e.dx` / `e.dy` (the taker of `start` owns the stream, `end.cancelled` on Escape); a plain tap still emits `tap`.

## Hands (`gesture-os/hands`)

1. Hand tracking is `createHands`; never hand-write pinch, fist, L or swipe detection from landmarks. Every source (camera, MJPEG stream, `createNetworkSource().push(frame)`, an iPhone's Vision message) produces a `HandFrame` and goes through `hands.push`; do not add a second path.
2. To bind a hand gesture to a command or a value, put it in the bindings config (`"explode": ["hands:spread"]`) and call `bindHands(hands, os)`; use `hands.on(trigger, ...)` only for app-specific handling (it can sit above `bindHands` by priority). Bind to `<origin>:<gesture>` through `hands.on(trigger, handler, { priority, when })`, return `true` only when taking it; `hand:` is the main hand, `offhand:` the other, `hands:` both. Never write left or right in a trigger: the event's `hand` says it, and `hands.dominant` (`right` | `left` | `auto` | `nearest`) decides who is `hand`. Sources report failures as `source.errorCode` (`denied`, `no-camera`, `busy`, `insecure`, `disconnected`, `no-video`, `detector`, `stalled`, `failed`); `hands.use('wall', { roles: ['hand'] })` reads the main hand only.
3. Thresholds come from `hands` in the layered config (`resolveHandsConfig`), never from literals. Enable only the recognizers you use (`hands.use('wall' | 'view' | 'finder')`).
4. `@mediapipe/tasks-vision` is an optional peer, loaded at the first `start()`; serve the model and the WASM from the app (`hands.mediapipe.modelUrl` / `wasmUrl`). No image leaves the page: relay points, never pictures.
5. Pointing and clicking from the hand is the viewfinder (`hands.use('finder')` with a `createVirtualPointer`), so it reaches the app's `tap` handlers; do not synthesise DOM clicks.

## Home (`gesture-os/home`)

1. A home screen (pages of icons and widgets, a page that is an application, an application behind the tiles) is one `HomeDoc` `{ v: 1, pages }` and `createHome({ doc, rules, apps })`; never keep a second list of pages, tiles or "which app is on screen" of your own. The document is the app's: `home.setDoc(raw)` replaces it (cleaned, `home.pages` follows), `home.propose(doc)` only emits `commit { doc }` for the app to apply or send to its server.
2. Clean everything that comes from outside with `sanitizeHome(raw, rules)` (it never throws); the same call validates on the server. `rules.limits` is the portrait grid; the landscape one is `landscapeLimits(limits)`. Portrait is stored; a page's `landscape` is its own layout and, absent, the portrait one transposed (`tilesInView(page, landscape)`).
3. Changes are the pure functions (`withTile`, `movedTile`, `withPage`, `movedPage`, `withOwnLandscape`...): they return a new document, or the same one when nothing could be done. Geometry of one grid is `createGrid`'s (editing gestures are not here).
4. Applications: a tile of type `app` opens `ref` with `home.activate(page, tile)`; a page `app` and a `backdrop` get an embed made by the home (`home.embedOf(page, 'page' | 'backdrop')?.attach(el)` is how the host gives it its element; read it again at the `embeds` event, never keep it), active on the current page while no application is in front. A page type of your own is declared in `rules.kinds` and makes its own embeds.
5. Commands: `homeCommands(home, os)` gives `home.next`, `home.prev`, `home.go`, `home.show` (`apps.home()`). In Vue: `provideHome(options)` once, `useHome()` below.

## Handoff (`gesture-os/handoff`)

1. Moving or copying a view to another screen is `createHandoff({ transport, os, layout, panels })` and `handoff.register(element, { kind, serialize, hydrate, close })`; never hand-write a `postMessage` / `BroadcastChannel` protocol for it. The settings, menus and windows travel through the parts given (`snapshot()` / `restore()`): do not copy them by hand into `serialize`.
2. The content is the app's JSON: `serialize` returns it, `hydrate` rebuilds it (it may be async; a throw becomes a refusal). `close` runs only on a move, after the target confirmed. Check the `{ ok, reason }` of `send` / `copy`; a failed transfer leaves the view where it was.
3. The link is a `Transport`: `broadcastTransport({ name })` for tabs, `createMemoryHub()` for tests, `gesture-os/relay` for other devices. Decide who may send with `accept`; the default accepts `own` and `bridge` peers (a bridge exists only after the person agreed). Through a bridge (`ctx.target.kind === 'bridge'`) send the content by value, never a reference to your own storage.
4. Targets come from `handoff.targets()` / `on('targets')`; draw them as chips with Move and Copy. Keys and gestures start a transfer with the commands `handoff.send`, `handoff.copy`, `handoff.cancel`.

5. To drag the view towards a screen edge, place the devices once (`createHandoffSpatial({ handoff, transport, device, size, store })`, `spatial.place(rect, device)`; `approxSizeMm` for the size) and feed `spatial.start/move/end/cancel` from the `<item>:drag` stream of a layout item with `drag: true` (host coordinates). Draw from `spatial.aim`, `on('incoming')` or `trackHandoffSpatial(el, spatial)` (`data-gos-handoff*`, `--gos-handoff-*`); the library draws nothing. Never write a second preview protocol. The plan can fill itself: `watchEdgeEntries(host, spatial)` plus `on('pairing')` (ask with `acceptPairing(id)` / `declinePairing(id)`, never place silently unless `autoAccept`), and a hand or key reaches a neighbour through the commands `handoff.throw` / `handoff.throwRight`... bound in the bindings JSON (no new mechanism).

## Presence (`gesture-os/presence`)

1. Several people on one view (avatars, remote cursors, follow, shared settings, ops) is `createPresence({ transport, session, os })`; never hand-write a second multiplayer protocol on the transport. The app's own operations go through `presence.op(type, body)` and arrive as the `op` event; a view to follow is `presence.view(state)` and the `view` event.
2. Roles are decided by owners (`presence.setRole`) and checked by sender and receiver: do not re-implement permission checks on the wire, check `op()` returning `false` and listen to `refused`. Guests over a bridge need `owner: false`, a `trust` that names the host and, on both sides, an `audience` that names the other (the default audience is the account's own screens: a bridged screen is not in the session unless both sides let it in; call `presence.refresh()` when the answer changes). `audience` is who is in at all, `trust` whose claims are believed. `comment` may only send ops whose type starts with `comment:`.
3. Test and demo with `createSimulation({ hub, participants })` on a `createMemoryHub()`, not with a hand-made second client. Drawing the cursors is the app's (or a component library's); the core only gives `participants()` and the `cursor` event.
4. Several people editing the same thing live (a board of notes, a form, a list) is `createShared({ presence, name })` on the presence of the session: keyed JSON values, last writer wins per key, late joiners and lost messages handled; never invent ordering, merging or catch-up on top of `presence.op`. The pattern for one screen: `const shared = createShared({ presence, name: 'board:42' })`, render from `shared.entries(prefix)` and `shared.on('change', ({ changes }) => ...)`, write with `shared.set(key, value)` / `shared.delete(key)` / `shared.batch(() => ...)` (one key per independently edited thing: there is no text merging inside a value, no history, no undo). `seed(saved, savedAt)` loads a stored document, `snapshot()` / `load()` keep one between sessions. Roles are the presence's (`comment` writes `comment:` keys only), `set` returns `false` when refused, listen to `refused`.

## Relay (`gesture-os/relay`, client `relayTransport`)

1. Screens of one account on different networks talk through the relay, mounted by the app in its own Node server: `createRelay({ authenticate })` and `relay.http('/api/gos')`. Never write a second channel (WebSocket, polling) beside it; protocols (handoff, presence, `app:<name>`) go through a `Transport`.
2. `authenticate(req)` runs on every request and returns `{ account }` from the app's own session, or `null`. Never trust the `device`, `name` or any id the client sends for access control; the relay itself separates accounts.
3. In the page, `relayTransport('/api/gos', { name })` gives a `Transport`; use it like the memory hub. Authentication rides on cookies, or on a token in the URL (EventSource cannot set headers). Do not read `transport.self.id` before `status === 'open'`: the id is given by the server at each new connection (a resumed one keeps it). `connecting` can come with `peers()` still listed: it is a short drop that may resume (same id, bridges kept, messages sent meanwhile delivered), so do not treat it as "everyone left"; react to `peers` and `bridge` `closed` events, not to the status. `close()` leaves at once; a lost stream is kept for `resumeMs` (10 s), which `createRelay({ resumeMs })` sets (0: off). The client sends its last peer id as `resume=<id>` so that a screen that noticed the loss before the relay still resumes (a message the relay wrote to the dead stream is lost); the id is no credential.
4. Bodies are opaque to the relay and not stored. Respect the limits (256 KiB a message, 120 per second per device); a message sent while `connecting` is queued (64), one sent while closed is refused.
5. Two screens of different accounts connect with a bridge, only after the receiving person accepts: `link.bridge.offer()` shows a code (`bridgeLink` / `readBridgeCode` for a QR or typed text) that the other screen `join`s, or `setNearby(true)` and `nearby()` / `ask()`; then `accept` / `decline`. Draw a visible mark while `bridge.open()` is not empty. "Nearby" is a hint by public address, never a proof; behind a proxy pass `createRelay({ address })`.
6. For live traffic (previews, cursors) between two screens, wrap the relay: `directTransport(relayTransport(...))` opens a WebRTC data channel per peer, carried by the relay's `signal` channel, and falls back to the relay by itself; read `link.route(peerId)` instead of guessing, and expect messages to reorder while a route changes.
7. The relay is one process in memory: do not promise cross-instance delivery. `gesture-os/relay` imports Node: never import it from code that ships to the browser.
