# Changelog

## Unreleased

- Relay (bridges): two screens that do not share an account can ask each other for a bridge, and it opens only after the receiving side accepts. By code: `bridge.offer()` gives a 6-character code (no `0 O 1 I L`, 5 minutes, single use, one per screen) and `bridge.join(code)` asks the screen that shows it. Nearby: `bridge.setNearby(true)`, `bridge.nearby()` and `bridge.ask(handle)` list and ask the screens of other accounts that leave through the same public address (a hint to propose a bridge, never to open one). `accept` / `decline` / `close`, and the events `request`, `opened`, `closed` (`closed`, `left`, `idle`), `declined`, `expired`. Both ways while open; it ends on close, on a disconnect, after 10 minutes without traffic, and it does not survive a reconnection. Core: `connection.bridge`, `connection.update({ nearby })`, `core.sweep(now?)`, `RelaySink.bridge`, `RelayCoreOptions.bridge` (every limit and delay), `stats()` gains `codes` and `requests`; `core.bridge(a, b)` still works (and now tells the sinks). HTTP: `POST <base>/bridge/{offer,join,nearby,ask,accept,decline,close}`, the `bridge` server-sent event, `nearby` in `<base>/update`, `createRelay({ address })` (default the socket's address; pass a function behind a reverse proxy) and a sweep on the heartbeat. Client: `relayTransport(...)` returns a `RelayTransport` with `bridge`. Wire protocol in SPEC.md.
- Handoff: a transfer from a `bridge` peer is now accepted by default (before, only `own` peers were). A bridge exists only after both people agreed, and while it is open the target accepts transfers without another question; pass `accept` to ask each time or to refuse bridges as before. New `bridgeLink(baseUrl, code)` and `readBridgeCode(urlOrText)` in `gesture-os/handoff` for the QR link and the tolerant reader of a typed or scanned code. The README says to send content by value through a bridge (`ctx.target.kind`).
- Transport: `gesture-os/transport`, the link between screens that every protocol of the library talks through: `Peer`, `Envelope`, `Transport` (peers, `send`, `on(channel)`, status), `createTransportBase` for writing a transport, `createMemoryHub()` (in-process link for tests and simulation, with accounts and bridges) and `broadcastTransport({ name })` for the tabs and windows of one browser over BroadcastChannel (hello, heartbeat and bye; a crashed tab disappears after the timeout).
- Handoff: `gesture-os/handoff`. `createHandoff({ transport, os?, layout?, panels?, commands?, accept?, size?, timeoutMs? })` sends a registered view (`handoff.register(el, { kind, serialize, hydrate, close? })`) to another screen: moved by default (the source closes it once the target confirmed) or copied. Settings, menus and windows travel through the parts given (`snapshot()` / `restore()`), applied after the content. `targets()`, `send()`, `copy()`, `cancel()`, `capture()`, `apply()` and the events `targets`, `transfer`, `received`, `sent`; the commands `handoff.send`, `handoff.copy`, `handoff.cancel`. A timeout, refusal, cancel or failure leaves the view where it was. Protocol in SPEC.md; example in `examples/handoff/`.
- Relay: `gesture-os/relay` (Node, never loaded by the browser entries). `createRelay({ authenticate })` links the screens of one account through the app's own server: `relay.http(basePath)` is a middleware (`<base>/events` as server-sent events, `<base>/send`, `<base>/update`) that answers 401 when `authenticate(req)` returns null. `createRelayCore()` is the same logic without HTTP (accounts, devices, bridges between accounts, limits on size, rate and devices). Only peers of the same account, or of an open bridge, see and reach each other. Wire protocol in SPEC.md; example server in `examples/relay/`.
- Transport: `relayTransport(url, { name?, device?, meta?, headers?, retryMs? })` is the client of a relay: one event stream down, POST up, reconnection with backoff and a short queue while the link is down; a handoff or any other protocol runs over it unchanged. `TransportBase.setSelfId(id)` for transports whose server names the peer.
- Commands: `os.toggle(name, def)` and `os.choice(name, def)` register on/off and one-of-a-list settings, owned like values (flip / set / cycle, `{ to }`, `{ by }`, binding `step`, one `commit` per change, `when`, watchers, `notify`).
- Commands: `watch` and `get` are generic over `SettingValue` (`number | boolean | string`); `os.watch('*', fn)` hears every setting; `describe()` reports `kind: 'toggle' | 'choice'` and a choice's `options`; `os.onSettings(fn)` tells when a setting is registered or removed.
- Commands: `snapshot()` now returns `{ values, toggles, choices }` and `restore()` takes any part, leniently (set and watchers, never commit).
- Layout: a `toggle` item follows the commands toggle of its name or `setting`: active from the setting, an untaken tap flips it, the view refreshes on outside changes and on late registration. Item fields `choice` + `option` drive mutually exclusive items from a commands choice.
- Layout: an item with `"drag": true` is a handle. Pressing it and moving emits the continuous gesture `<item>:drag` (`start` / `move` / `end`, `cancelled` on Escape or a pointer cancel) with `at`, `dx`, `dy` and `mods`; the taker of `start` (a `layout.on('<item>:drag')` handler, or a `ContinuousCommand` bound to the trigger) owns the stream, and `EmitInput.id` keeps two pointers apart. `ItemView.drag`; `LayoutEvent` and `EmitInput` gain the optional `phase`, `dx`, `dy`, `cancelled` and `id`. A plain tap on the same item still taps.
- Panels: `panels.snapshot()` / `panels.restore(snapshot)` (`PanelsSnapshot`): every panel's layout and stacking order as plain JSON, with its position as a share of the travel it has in its host, so an arrangement comes back at the same relative place in a host of another size. Lenient; a panel defined later gets its entry then; a restore never emits `refused`.
- Publishing: the package goes to npm (`npm install gesture-os`). `private` is gone; a workflow checks every pull request (typecheck, tests) and, on main, publishes a version that is not on npm yet, then tags it and makes a GitHub release (README, *Publishing*).
- Docs: the README and `ObstacleOptions` say to give `edge` whenever an obstacle is not flush against a host edge (a band floating above a bottom bar, a wrapper taller than what it draws), with an example. The default (the half of the host the box's centre is in) is unchanged: it cannot tell a floating band from a tall wrapper, so no other rule is more robust; tests pin it.

## 0.5.3 (2026-12-15)

- Layout: obstacles that are not zones. `layout.setObstacle(id, rect | null, { edge?, insets? })` (host coordinates) counts like a zone cover on the edge it covers: in `hideBelow`, `fit`, `room()` and, unless `insets: false`, `insets()` / `subscribeInsets`. `layout.room(zone)` is now public (what `hideBelow` compares with). `layout.trackObstacle(id, element, options)` (DOM) follows an element, every frame while it animates, and `useLayoutObstacle(id, elementRef, options)` (Vue).
- Layout: zone `fit: "end"` (rails, docks, strips, launchers) leaves out the last items that do not fit the room along the axis; item `keep: true` opts out. The renderer reports lengths with `layout.setItemExtents(zone, { <item>: px }, { gap, groupGap, groupPadding, separator, padding })` (the last known length of a left-out item is kept); an item comes back with `FIT_SPARE` px to spare. Separators and groups tidy up as for `show`.
- Layout: a sheet stop can be `{ share?, header?, px? }`, the larger of those measures (`DetentLargestOf`, `isDetentLargestOf`); allowed anywhere between `"header"` and `"content"`.

## 0.5.2 (2026-12-14)

- Layout: `hideBelow` compares with the room the item's zone really has along its axis: the host's length minus what the other zones (those that count in `insets`) cover of that axis where they overlap the zone's span (live covers, else measured boxes), so a rail follows the sheet that opens over it. The view is now re-read, and subscribers told, when a zone's box or cover changes.
- Layout: `createLayout(host, spec, { hostSize })` (a `{ width, height }` or a function) gives the size measured against, for a host that is not the box that matters (`HostSize`).
- Layout: item `ariaLabel` and `activeAriaLabel` (text, like `label`) and `ItemView.ariaLabel`: the spoken name when it differs from the visible label.
- Layout: zone `modified` (a condition) is OR-ed into `ZoneView.modified`.
- Layout: sheet `detents` may hold `"header"` (first) and `"content"` (last) beside shares; zone `detentMax` (default 0.92, `DEFAULT_DETENT_MAX`) caps the content stop; `ZoneView.detents` is `Detent[]` and `ZoneView.detentMax` is new.

## 0.5.1 (2026-12-14)

- Layout: a `panel` item can be placed once as a button and once as its window (a `panels` or `sheet` zone) under one id; it used to be refused as "placed twice", which forced two ids sharing `panel`. `moveItem` moves the placement of the target's kind only.
- Layout: item `activeTitle` (the tooltip follows the active or armed state, like `activeLabel` and `activeIcon`).
- Layout: item `expands` and `ItemView.expands`: "expanded" instead of "pressed" (always for a tool with a `strip`).
- Layout: item `badgeColor` (`ItemView.badgeColor`), written and read like `color`.
- Layout: item `tint: 'always'` (`ItemView.tint`, default `'active'`): `color` tints the item at rest too.
- Layout: item `hideBelow` and `layout.setHostSize(width, height)`: an item is left out while the host is shorter than that along its zone's axis; `createLayout` measures the host.
- Layout: `layout.insets()` / `subscribeInsets(fn)` (what docks, rails, strips and sheets cover of the host; zone field `insets`), `setZoneCover(zone, rect)`, and `createLayout` measures a `data-gos-cover` box every frame while it moves (transitions, animations, style or class changes).
- Layout: sheet `detents` / `detent` (zone fields), `ZoneView.detents` / `.detent`, `layout.setDetent(zone, index)`, kept in `snapshot()` (`detents`).
- Layout: `ZoneView.modified` and `ZoneView.badge` (the items' badges summed), for a zone-level indicator.
- Layout: folding a zone now drops the pending first tap of its `confirm` items.
- Fix: `useLayoutZone` / `useLayoutItem` registered again at every view change (their watch source was a getter returning a new array), clearing keep-out rectangles and covers for a frame and rebuilding item gestures mid-press; they now watch a list of sources.
- Panels: a move, resize or grow that is refused or cut short is reported: `panels.on('refused', (r: PanelRefusal) => ...)` with `kind` (`move`, `resize`, `grow`), `edge`, `reason` (`edge`, `max`, `min`), `source` (`pointer`, `key`, `api`), `requested`, `granted` and `fresh` (once per contact for a held pointer drag). What the engine allows is unchanged.
- Panels: `panel.grow(dw, dh?)` (a relative size step; the handle's arrow keys use it), options `{ source }` on `moveTo` / `moveBy` / `resizeTo` and `{ minWidth, kind }` on `resizeTo`, and `panel.state.canGrow` (`{ right, bottom }`).

## 0.5.0 (2026-12-14)

- `gesture-os/layout` (no renderer): a JSON format for an app's menus (zones `dock`, `rail`, `panels`, `strip`, `launcher`, `sheet`; items `tool`, `toggle`, `action`, `panel`, `value`; modes; narrow overrides; groups and separators) with `checkLayout` / `parseLayout` (every error and warning at once, `LayoutError`).
- `createLayoutCore`: the render model (`layout.view()`, stable until something visible changes), conditions (`show`, `when`, `active`, `modified`, `badge`), strips owned by active tools, collapsible zones, `confirm` items that arm on a first tap.
- Layout triggers `<item>:<gesture>` (`tap`, `hold`, `doubleTap`, and the window gestures of panel items) through `layout.on()` and the commands layer, in a documented order; built-in tool and panel toggles register as `fallback` commands.
- Navigation commands `layout:focus`, `next`, `prev`, `zone`, `activate`, `exit` with default hand and key bindings (`LAYOUT_BINDINGS`; the keys only while `layout.navigating`); `layout.bindings()` and `layout.layoutState()` for the app's own commands.
- Floating panels keep out of docked zones: `layout.keepOut(host)`, `layoutKeepOut`, and a coalesced `panels.relayout()`.
- `layout.snapshot()` / `restore()` (mode, collapsed zones, active tools, the user's moves via `moveItem` / `resetItems`).
- `createLayout(host, spec)` DOM layer (narrow from the host width, zone measuring, item gestures) and `gesture-os/layout/vue` (`provideLayout`, `useLayout`, `watchLayoutState`, `useLayoutZone`, `useLayoutItem`).
- Commands: `CommandOptions.fallback` registers a command that yields silently to any other of the same name, and comes back when that one is removed.
- Panels: when no free place exists, an automatic panel takes the one that covers the least of the `keepOut` zones (it used to cascade from its preferred place, even right under a docked bar).
- Hands: `maxFps` on the camera and the MJPEG source (both modes) skips pictures before the detector; `maxWidth` now also bounds the MJPEG `'fetch'` mode (the `env.scale` hook downscales a wider decoded image, the frame has the scaled size).
- Hands: sources have a machine-readable `errorCode` (`SourceErrorCode`: `denied`, `no-camera`, `busy`, `insecure`, `disconnected`, `no-video`, `detector`, `stalled`, `failed`), also the third argument of `onStatus`; the English messages are unchanged.
- Hands: `CameraSourceOptions.deviceId` asks for one camera and falls back once to the default camera when it is gone.
- Hands: the MJPEG source reports a stalled stream (`graceMs` 3000, `stallMs` 4000: `status: 'error'`, code `stalled`) and keeps retrying, going `live` again when pictures return.
- Hands: `hands.cancel()` also clears the pose tracks and the elected main hand, so `pose()` is `null` until the next frame with hands (an attached source that stops now clears the poses).
- Hands: `hands.use('wall', { roles: ['hand'] })` creates wall readers for the listed roles only.
- Hands: `dominant: 'nearest'` (config, `hands.dominant`, roles): the main hand is the one nearest to the previous main hand, else the larger; handedness is ignored.
- Panels: a panel is never wider than its host. A stored width gets `max-width: calc(100% - 2 * margin)`; when the content's min-content does not fit, the `min-width: min-content` floor is released (measured, re-checked on resize); `resizeTo` and a `minWidth` of any kind are capped by the host. (A first grip drag no longer widens a window past a phone screen.)
- Panels: a root that goes away (`v-if`, `<Transition>` leave, disposed component) keeps its inline styles and `data-gos-*` attributes, so a leave transition does not jump to (0, 0). `unmount({ keepStyles: true })` for the vanilla API; the Vue composable uses it unless the root is replaced.
- Panels: `panels.relayout()` (and `PanelsCore.relayout()`): re-measures, re-reads `keepOut` and places the automatic panels again, without moving the ones the user placed.
- Panels: orders are compact (`1..n`) and `z-index` is `zBase + order`; new config key `panels.zBase` (default 0).
- `gesture-os/hands` (no display): a common `HandFrame` format (21 points per hand, handedness after the camera mirror, depth, aspect, time) and the per-hand summary computed by GestureOS; sources (device camera, MJPEG stream, network push, iPhone Vision messages) that take the same path; MediaPipe `@mediapipe/tasks-vision` 1.4.0 as an optional peer dependency, imported at the first start, model and WASM addresses in the config (served by the app by default); no image leaves the page.
- One pose classifier from the landmarks (pinch, fist, open, L, point, thumbs-up, V); roles `hand` / `offhand` / `hands`, with `hands.dominant` `right` | `left` | `auto` (settable at runtime, sticky with a grace delay); events `<origin>:<gesture>` through `on()` (priority, single taker, `when.hand`); Teardown's view reader and HomeSku's wall reader become recognizers (`hands.use('view' | 'wall' | 'finder')`); the viewfinder drives a virtual pointer and a lowered index is a real `tap`.
- Config: a `hands` section (`dominant`, `graceMs`, `mirror`, `poses`, `holds`, `view`, `wall`, `mediapipe`) with `resolveHandsConfig` and `checkHandsConfig`; the core `checkConfig` accepts the `hands` key.
- `bindHands(hands, os)` (hands entry): hand events become command triggers (`"explode": ["explode:tap", "key:E", "hands:spread"]`), source `hand`, stream id per role, absolute measures (`x`, `y`, `distance`, `ratio`, `scale`, `turn`, `offset`, `steps`, `at`); `hands.on('*', ...)` is a catch-all with the usual priority and single-taker rules. The core imports nothing from hands.

## 0.4.0

- Commands, bindings and values in the core: `createCommands()` registers a function under a name; the new `bindings` config key says which triggers call it (`mouse:rightClick`, `touch2:tap`, `key:Mod+Z`, `hand:fist`, `undo:tap`...), layered like the rest (`resolveBindings`, `checkBindings`, `normalizeTrigger`, `parseTrigger`, `evalWhen`). One taker per trigger, ordered by modifiers, priority and registration, with `when`.
- A Gestures instance feeds the commands (tap, doubleTap with a tap fallback, hold, multiTap as `touchN:tap`, drag and holdDrag with ownership).
- Values: a continuous setting with one stream (`range`, `get`, `set`, `commit`, `snap`, `smooth`), single holder, `grab` for sliders, `run`, `watch`, `notify`, `snapshot`, `restore`.
- `attachKeys(target, os)`: keyboard adapter (Mod, exact modifiers, repeat rules, AZERTY digits).
- `gesture-os/panels`: `panelCommands(panels, os)` adds pin, collapse, open, close, toggle, reset, save, revert, rearrange and the `panel.opacity` value.
- Config: the `bindings` key is accepted and checked; `resolveConfig` ignores it.
- Panels demo: colours come from the shadcn CSS variables (`--card`, `--muted`, `--border`, `--ring`...) with the old values as fallbacks, plus a "Palette" select (Default, Teardown light, Teardown dark). README: new "Theme" section under Panels. The demo's icons are Lucide's (`lock`, `lock-open`, `x`), the only icon set for skins.

## 0.3.0 (2026-12-14)

- `gesture-os/panels`: framework-free floating panels (drag by the bar, edge snapping, resize, collapse, pin, opacity, close, automatic placement with `keepOut`, draft / save / revert through store adapters), DOM controller with `data-gos-*` attributes.
- `gesture-os/panels/vue`: `providePanels` / `usePanel` composables.
- Config: the `panels` section of `gesture-os.config.json` is read (min opacity, opacity step, margin…).
- First version shared by every app (Connect was on the `0.2.1-panels.0` prerelease, Teardown and HomeSku on 0.2.0).

## 0.2.0 (2026-12-13)

- Renamed gesture-kit to GestureOS (package `gesture-os`, `gesture-os/vite`, `gesture-os.config.json`, `virtual:gesture-os-config`).
