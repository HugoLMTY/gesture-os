<div align="center">

<img src="media/brand/icons/api.svg" width="72" alt="" />

# API reference

**Every export of gesture-os 0.9.0-rc.4, by entry point, with a link to the guide that explains it.**

[`gesture-os`](#gesture-os) · [`/vite`](#gesture-osvite) · [`/virtual`](#gesture-osvirtual) · [`/panels`](#gesture-ospanels) · [`/grid`](#gesture-osgrid) · [`/drag`](#gesture-osdrag) · [`/pages`](#gesture-ospages) · [`/apps`](#gesture-osapps) · [`/home`](#gesture-oshome) · [`/space`](#gesture-osspace) · [`/layout`](#gesture-oslayout) · [`/hands`](#gesture-oshands) · [`/transport`](#gesture-ostransport) · [`/handoff`](#gesture-oshandoff) · [`/presence`](#gesture-ospresence) · [`/relay`](#gesture-osrelay) · [`/server`](#gesture-osserver) · [Conventions](#conventions)

</div>

---

> [!TIP]
> The type declarations ship with the package (`dist/**/*.d.ts`) and carry a comment on almost every field: hover a
> name in your editor for the details. This page is the map; the guides are the explanations.

## Conventions

These hold across the whole library, so they are not repeated below:

- **Handlers return `true` to take an event**, `false` (or nothing, where noted) to pass it on; the most specific, then
  the highest `priority`, is asked first, and **one** handler takes it. See [taking a gesture](gestures.md#taking-a-gesture-priorities-and-when).
- **`on(…)`, `attach(…)`, `subscribe(…)`, `command(…)` return their own undo function** (unsubscribe, detach, unregister).
- **`check*` functions never throw** and return readable messages (`[]` when clean); **`resolve*` functions never throw**
  and return a complete, fresh object: defaults < app file < user settings.
- **Clocks, timers and frames are injectable** (`now`, `setTimer`, `ticker`, `frame`…): see [Testing](testing.md).
- **Nothing touches the DOM at import time**; the DOM layers are optional adapters over framework-free cores.

## `gesture-os`

The core: press machine, gestures, DOM adapter, config, selection rectangle, virtual pointer, commands and bindings.

### Gestures · [guide](gestures.md)

| Export | Kind | |
|---|---|---|
| `createGestures(options?)` | function → `Gestures` | One press, many readings (`tap`, `hold`, `holdDrag`, `drag`, `doubleTap`, `multiTap`, `multiDrag`, `holdProgress`…), one taker each. |
| `attach(el, gestures, options?)` | function → detach | Wires an element's pointer, key and blur events to a `Gestures`; `options.canvas` also shows a presence canvas while the element is on screen and publishes the pointer as my cursor ([Places](presence.md#places)). |
| `insideOf(el, pad?)` | function | An `inside` test for a press, read live from the element's box. |
| `createGauge(opts)` | function | A pure 0..1 hold gauge shared by several holders (`hold`, `release`, `read`, `on('full' \| 'empty')`), no timer. |
| `DEFAULT_PRESS` | const | Press timings and tolerances (`tapPx` 5, `holdMs` 300, `doubleMs` 320…). |
| `tolerance(kind, cfg)` · `holdTolerance(kind, cfg)` | function | Movement tolerances, per pointer kind. |
| `pressDown` · `pressMove` · `pressTick` · `pressUp` · `pressCancel` · `isDouble` · `nextDeadline` | function | The pure press state machine, for your own adapters. |

Types: `Gestures`, `GesturesOptions`, `PointerInput`, `MoveInput`, `CancelReason`, `GestureType`, `GestureEvent`,
`Handler`, `HandlerOptions`, `HandlerResult`, `PressOverrides`, `PressConfig`, `PointerKind`, `Button`, `Mods`,
`AttachOptions`, `Press`, `Phase`, `Out`.

### Virtual pointer · [guide](virtual-pointer.md)

| Export | Kind | |
|---|---|---|
| `createVirtualPointer(gestures, options?)` | function → `VirtualPointer` | A pointer driven by code: a character, a gamepad, a hand, a [gaze](gaze.md) (experimental). |

Types: `VirtualPointer`, `VirtualPointerOptions`.

### Air pointer · [guide](virtual-pointer.md#on-the-page-the-air-pointer)

| Export | Kind | |
|---|---|---|
| `createAirPointer(options?)` | function → `AirPointer` | A cursor that is not the mouse, acting on the page with synthetic `PointerEvent`s: hover, press, capture, click, range inputs. A `VirtualPointer` with `leave()`. |
| `airLabel(el)` | function → `string` | A short name of what is under the cursor. |
| `capturePointer(el, pointerId)` | function → `boolean` | `el.setPointerCapture` that air pointers understand too. |
| `releasePointer(el, pointerId)` | function | `el.releasePointerCapture`, air pointers included. |
| `holdsPointer(el, pointerId)` | function → `boolean` | Whether `el` holds the pointer. |
| `AIR_CONTROLS` | const | The default selector of what can be pressed. |
| `AIR_TAP_PX` | const | 15: the travel a `touch` or `pen` press may have and still click. |

Types: `AirPointer`, `AirPointerOptions`, `AirEventInit`, `AirHit`, `AirPress`.

### Pointer field · [guide](virtual-pointer.md#several-pointers-at-once)

| Export | Kind | |
|---|---|---|
| `createPointerField(options?)` | function → `PointerField<T>` | One `Gestures` and one virtual pointer per actor, shared handlers (`on`), `move` / `down` / `up` / `cancel` / `sync` / `remove`, `pointers()`, `pressed()`, a `map` hook for a calibrated surface. |

Types: `PointerField`, `PointerFieldOptions`, `FieldPointer`, `FieldEvent<T>` (a `GestureEvent` with `actor: string` and `target: T | null`), `FieldHandler<T>`. `GesturesOptions.actor` stamps `GestureEvent.actor`; the command layer copies it into `CommandEvent.actor`.

### Configuration · [guide](configuration.md)

| Export | Kind | |
|---|---|---|
| `resolveConfig(...layers)` | function → `GestureOSConfig` | Merges config layers (`press`, `marquee`). |
| `checkConfig(layer)` | function → `string[]` | Warnings about a layer; also runs `checkBindings` on its `bindings`. |
| `DEFAULT_CONFIG` · `DEFAULT_MARQUEE` | const | Defaults. |

Types: `GestureOSConfig`, `GestureKitConfig`, `MarqueeConfig`, `Crossing`, `DeepPartial`.

### Selection rectangle · [guide](marquee.md)

| Export | Kind | |
|---|---|---|
| `marquee(drag, cfg?)` | function → `Marquee` | The rectangle of a drag, window or crossing, recomputed at each move. |
| `marqueeTakes(m, box)` | function | Does the rectangle take this box? |
| `rectContains(outer, inner)` · `rectIntersects(a, b)` | function | Box tests (edges inclusive). |

A rectangle is `{ x, y, width, height }`; `left, top, right, bottom` still work and are deprecated.

Types: `Marquee`, `Rect`, `AnyRect`, `Box` (deprecated).

### Commands and bindings · [guide](commands.md)

| Export | Kind | |
|---|---|---|
| `createCommands(options?)` | function → `Commands` | Named commands, triggers from every source, values, continuous commands, help tables. |
| `attachKeys(target, commands, options?)` | function → detach | Turns `keydown` into `key:` triggers (`Mod` = ⌘ or Ctrl). |
| `resolveBindings(...layers)` | function → `Bindings` | Defaults < app file < user settings; `null` or `[]` unbinds. |
| `checkBindings(layer)` | function → `string[]` | Warnings about a bindings layer. |
| `parseTrigger(text)` · `normalizeTrigger(text)` · `normalizeKey(key)` | function | Read and spell triggers canonically (`key:Mod+Shift+Z`). |
| `evalWhen(when, state)` | function | Evaluates a `when` condition (`name`, `!name`, `name:value`, lists). |
| `commands.toggle(name, def)` · `commands.choice(name, def)` | method | An on/off setting and a one-of-a-list setting, owned like a value. See [Toggles and choices](commands.md#toggles-and-choices). |
| `commands.onSettings(fn)` | method | Told when a value, toggle or choice is registered or removed. |
| `commands.snapshot()` · `commands.restore(s)` | method | `CommandsSnapshot` (`{ values, toggles, choices }`) as plain JSON, and back (any part, leniently, no commit). |
| `DEFAULT_BINDINGS` · `RESERVED_ORIGINS` | const | The default bindings; the ten origins the core owns (`mouse`, `touch`…`touch5`, `key`, `hand`, `offhand`, `hands`). |

Types: `Commands`, `CommandsOptions`, `CommandHandler`, `CommandOptions`, `CommandEvent`, `CommandSource`,
`ContinuousCommand`, `TriggerInput`, `ValueDef`, `ToggleDef`, `ChoiceDef`, `SettingValue`, `CommandsSnapshot`, `ValueEvent`, `ValueGrab`, `Bindings`, `BindingsLayer`, `BindingEntry`,
`BindingSpec`, `ParsedTrigger`, `AttachKeysOptions`.

## `gesture-os/vite`

| Export | Kind | |
|---|---|---|
| `default` (`gestureOS(options?)`) | Vite plugin | Serves `gesture-os.config.json` as `virtual:gesture-os-config`, prints its warnings, reloads on change. [Guide](configuration.md#the-vite-plugin) |

Types: `GestureOSPlugin`.

## `gesture-os/virtual`

Types only: the declaration of `virtual:gesture-os-config`. Add `"types": ["gesture-os/virtual"]` to `tsconfig.json`.
[Guide](configuration.md#the-vite-plugin)

## `gesture-os/panels`

Floating windows: drag, collapse, resize, pin, snap, opacity, saved layouts. [Guide](panels.md)

| Export | Kind | |
|---|---|---|
| `createPanels(options?)` | function → `Panels` | The DOM controller: mount a window, everything else is handled. |
| `createPanelsCore(options?)` | function → `PanelsCore` | The state machine alone (no DOM): placement, drafts, saving. |
| `localStorageStore(key, …)` · `layeredStore(cache, remote, options?)` | function → `PanelStore` | Stores: one localStorage key; a local cache in front of a server. |
| `panelCommands(panels, commands, { prefix })` | function → unregister | `panel.pin`, `panel.collapse`, `panels.save`… and the `panel.opacity` value. |
| `panels.snapshot()` · `panels.restore(snapshot)` | method | The whole arrangement as plain JSON (`PanelsSnapshot`: layouts, stacking order, positions as shares of the host's travel), and back. [Snapshot](panels.md#snapshot) |
| `activePanel(panels)` | function | The visible panel on top. |
| `resolvePanelsConfig(...layers)` · `checkPanelsConfig(layer)` · `DEFAULT_PANELS` | config | Reads `layer.panels`. |
| `mergeLayouts(existing, incoming, options?)` · `sanitizeLayouts(raw, bounds?)` · `sanitizeLayout(raw, bounds?)` | function | Server side: merge panel by panel, validate strictly. |
| `isValidPanelId` · `isValidScope` · `PANEL_ID_PATTERN` · `SCOPE_PATTERN` · `MAX_PANELS_PER_SCOPE` | validation | Ids and scopes a server accepts (64 panels per scope). |
| `arrangePanels(requests, host, options?)` | function | Automatic placement with no overlap and keep-out zones. |
| `clampPosition` · `anchoredPosition` · `snapToEdges` | function | Geometry. |
| `markObstacle(el, options?)` | function → unmark | An element no panel covers, for every controller ([Obstacles](panels.md#obstacles)). Per controller: `panels.setObstacle` / `trackObstacle`. |
| `markOpener(el, id)` · `hasOpener(id)` | function → unmark | The button that opens panel `id` again: a third quick Escape closes it ([Escape](panels.md#escape-collapse-then-close)). |
| `panels.collapseAll(options?)` · `panels.hideReopenable(options?)` · `panels.reopenable(id)` | method | What two and three quick presses of Escape do (config `escapeMs`, option `escape`); the `dismissed` event. |
| `avoidZones` · `snapToObstacles` · `obstacleBounds` · `coveredArea` · `passThrough` · `penetration` | function | Obstacle geometry. |
| `clampWidth` · `clampHeight` · `clampOpacity` · `defaultLayout` · `pickLayout` · `sameLayout` | function | Layout values. |
| `contentMinWidth(root, options?)` | function | The narrowest width at which nothing overflows. |
| `createPanels({ place })` · `PanelDef.place` · `panelZone(id)` · `panel.home()` · `panel.outEl` · `mount({ reparent })` | option, key, function, members | A panel may leave its host and become a zone of a page (`ctx.place` of `gesture-os/apps`): `state.out`, `data-gos-out`. [Guide](panels.md#leaving-the-host) |

Types: `Panels`, `Panel`, `PanelsOptions`, `PanelsSnapshot`, `PanelMount`, `PanelMountParts`, `UnmountOptions`, `PanelsCore`, `PanelCore`,
`PanelsCoreOptions`, `PanelDef`, `PanelState`, `PanelStatus`, `PanelLayout`, `StoredLayouts`, `LayoutBounds`,
`PanelStore`, `StoreResult`, `SaveOutcome`, `LocalStorageStoreOptions`, `LayeredStoreOptions`, `PanelRefusal`,
`PanelRefusalKind`, `PanelRefusalReason`, `PanelRefusalSource`, `PanelEdge`, `PanelCanGrow`, `StepOptions`,
`ResizeOptions`, `PanelEventType`, `PanelsEvents`, `PanelsEventType`, `PanelsConfig`, `PanelCommandsTarget`,
`PanelCommandsOptions`, `ContentMinWidthOptions`, `Box`, `Point`, `Rect`, `Anchor`, `AnchoredDefault`, `ArrangeRequest`,
`ArrangeOptions`, `PanelObstacleOptions`, `ObstacleZone`, `ObstacleSnap`, `PanelsDismissal`, `PanelDismissSource`,
`DismissOptions`, `HideReopenableOptions`, `PanelPlace`.

### `gesture-os/panels/vue`

| Export | |
|---|---|
| `providePanels(options?)` | Creates the controller for the subtree (in an **ancestor** of the panels). |
| `usePanels()` · `usePanel(def, parts)` | The controller (in a child); one panel mounted while the component lives. `usePanel` also gives `outEl` (the element of the page while the panel is out: a `<Teleport>`). |
| `usePanelObstacle(elRef, options?)` · `vPanelObstacle` | Marks an element as an obstacle (`markObstacle`) while it lives; `false` turns it off. |
| `usePanelOpener(elRef, id)` · `vPanelOpener` | Marks the button that opens a panel (`markOpener`) while it lives; a third quick Escape then closes that panel. |
| `panelsKey` | The injection key. |

[Guide](panels.md#vue)

## `gesture-os/grid`

A grid of tiles: move, resize, push the others down, drop from a tray. [Guide](grid.md)

| Export | Kind | |
|---|---|---|
| `createGrid(options)` | function → `Grid` | The headless controller: pointer, keyboard, edge scrolling, events. |
| `createGridStage(host, grid, o?)` | function → undo | The default renderer: one element per tile, mounted and placed, commits applied. Options `tile`, `resize`, `apply`, `window`. [Guide](grid.md#the-default-renderer) |
| `resolveGridConfig(...layers)` · `checkGridConfig(layer)` · `DEFAULT_GRID` | config | Reads `layer.grid`. |
| `resolveGrid(tiles, pinnedId, limits)` | function | No overlap: everything but the pinned tile goes down. |
| `moveTile` · `resizeTile` · `placeTile` · `removeTile` | function | Edit a layout (a new array, or `null` when refused). |
| `fitSize` · `clampTile` · `tileBounds` · `maxHeightFor` · `maxWidthFor` | function | Allowed sizes. |
| `sanitizeGrid(input, limits, options?)` | function | Read an untrusted layout (server side). |
| `firstFreeSpot(tiles, size, limits)` | function | Where a new tile fits without pushing. |
| `gridMetrics` · `tileBox` · `cellAt` · `tileAtCell` · `snapOrigin` · `snapSize` | function | Cells and pixels. |
| `rowsToShow` · `usedRows` · `sameLayout` · `tilesOverlap` | function | Layout queries. |
| `transposed` · `transposedRange` | function | Portrait ↔ landscape. |
| `positionRefusals` · `sizeRefusals` · `sizeLabel` · `edgeScrollSpeed` | function | Why a change is refused; labels; auto-scroll. |

Types: `Grid`, `GridOptions`, `GridMount`, `GridMountParts`, `GridEvents`, `GridEventType`, `GridTrack`, `GridCommit`,
`GridRefusal`, `GridHoldProgress`, `GridKind`, `GridSource`, `GridConfig`, `GridLimits`, `GridTile`, `CellSize`,
`SizeRange`, `TileBox`, `GridMetrics`, `RowsToShow`, `GridEdge`, `GridRefusalReason`, `PositionRefusal`, `SizeRefusal`,
`SanitizeGridOptions`, `GridStage`, `GridStageOptions`.

### `gesture-os/grid/vue`

| Export | |
|---|---|
| `provideGrid(options)` | Creates the grid for the subtree. |
| `useGrid()` · `useGridTile(id, parts)` | The grid; one tile registered while it lives. |
| `gridKey` · `gridTilesKey` | Injection keys. |

[Guide](grid.md#vue)

## `gesture-os/drag`

Drag and drop of sources onto targets (lists, trees, libraries), on the press machine. [Guide](drag.md)

| Export | Kind | |
|---|---|---|
| `createDrag(root, options?)` | function → `Drag` | The DOM controller: `cancel()`, `recentlyDragged()`, `state`, `destroy()`. Sources `[data-gos-drag]`, targets `[data-gos-drop]`; `accept`, ghost, edge scrolling, open on hover, several items with `multiple`. |
| `createDragCore(options?)` | function → `DragCore` | The pure state machine (idle, pending, dragging), validation of every target, the open timer. |
| `dragScrollDelta(x, y, band, zone?, speed?)` · `ghostOrigin(pointer, grab, scale)` | function | The numbers of scrolling and of the ghost. `band` is a `Rect` (`{ x, y, width, height }`). |

Types: `Drag`, `DragOptions`, `DragState`, `DragInfo`, `DragOverInfo`, `DragTargetInfo`, `DragAddInfo`, `DragRemoveInfo`, `DragCancelInfo`, `DragHoldInfo`,
`DragCore`, `DragCoreOptions`, `DragCoreEvent`, `DragCoreState`, `DragPhase`, `DragCancelReason`, `Rect`, `ScrollBand` (deprecated).

## `gesture-os/pages`

A list of pages with a current one: next, previous, idle return, a live list, a track dragged by a pointer. [Guide](pages.md)

| Export | Kind | |
|---|---|---|
| `createPages(options?)` | function → `Pages` | The headless controller: list, current page, idle timer, track drag, live `configure` / `setApps`, events. |
| `attachPager(el, pages, options?)` | function → detach | Pointer drags on an element move the track. |
| `pageCommands(pages, commands, options?)` | function → unregister | `pages.next`, `pages.prev`, `pages.go` (and the choice `pages.page`). |
| `resolvePagesConfig(...layers)` · `checkPagesConfig(layer)` · `DEFAULT_PAGES` | config | Reads `layer.pages`. |
| `PAGER_NO_DRAG` | const | The selector of what a pager never starts from. |

Types: `Pages`, `PagesOptions`, `PagesEvents`, `PagesEventType`, `PagesDrag`, `PagesApps`, `PageDef`, `PageWhy`, `PagesConfig`,
`PagerOptions`, `PageCommandsHost`, `PageCommandsOptions`.

### `gesture-os/pages/vue`

| Export | |
|---|---|
| `providePages(optionsOrPages)` | Creates the controller for the subtree (destroyed with the scope), or provides yours. |
| `usePages()` | `{ pages, list, current, index, drag }`, the last four as refs. |
| `pagesKey` | The injection key. |

[Guide](pages.md#vue)

## `gesture-os/apps`

Applications on a screen: contract, registry, lifecycle, embeds, claims, screen profiles, the DOM stage, the system commands and a handoff view. The core touches no DOM. [Guide](apps.md)

| Export | Kind | |
|---|---|---|
| `createApps(options?)` | function → `Apps` | The registry and the lifecycle: `register`, `open`, `home`, `close`, `suspend`, `embed` (`{ role, state }`; the handle has `snapshot`, `thumbnail`, `capture` (a thumbnail asked now; resolves with the kept one after `CAPTURE_TIMEOUT`, never rejects), `suspend`, `wake`, `place(zone, el)`, `setPlacer(placer)`), `attach`, `bind`, `context` (`AppContext.place(zone)` → `AppPlace`: `el`, `out`, `can()`, `grab(o)`, `home()`, `on(fn)`), `resize`, `claimed`, `claims`, `update`, `setSwitcher`, `setProfile`, `snapshot`, `restore`, `on`, `destroy`. |
| `PROFILES` · `resolveProfile(base, ...layers)` · `checkProfile(layer)` | const, functions | The `wall`, `tablet`, `phone` and `kiosk` screen profiles; a complete fresh profile; readable problems (never throws). |
| `isAppId(v)` · `APP_ID` · `MAX_THUMBNAIL` · `CAPTURE_TIMEOUT` | function, consts | The shape of an application id; the thumbnail size limit (64 KB); how long `capture()` waits (400 ms). |
| `createAppStage(host, apps, options?)` | function → undo | A `div` per run of the role (`data-gos-app`, `data-gos-state`, `inert` unless active), attached to the core and observed for its size. |
| `elementBox(run, el)` | function → `AppBox` | The box of an element, for `createApps({ box: elementBox })`. |
| `appCommands(apps, commands, options?)` | function → unregister | `app.open`, `app.close`, `app.home`, `app.next`, `app.prev`, `app.switcher` (and the choice `app.front`); the application first, claims respected. |
| `appView(apps, run)` | function → `AppViewLike \| null` | A run, or a registered application that is not running, as a handoff view (`kind` `app:<id>`). |

Types: `Apps`, `AppsOptions`, `AppDefinition`, `AppInstance`, `AppContext`, `AppRun`, `AppEmbed`, `AppState`, `AppRole`,
`AppBox`, `AppsSnapshot`, `AppsEvents`, `AppsEventType`, `AppRefusal`, `ScreenProfile`, `ProfileName`, `AppStageOptions`,
`AppPlace`, `AppPlaceGrab`, `AppPlaceGrabOptions`, `AppPlacer`, `AppPatch`, `AppCommandsHost`, `AppCommandsOptions`, `AppViewLike`, `AppLive`, `PlaceCanvasLike`, `PlaceChannelLike`.

### `gesture-os/apps/vue`

| Export | |
|---|---|
| `provideApps(optionsOrApps)` | Creates the controller for the subtree (destroyed with the scope), or provides yours. |
| `useApps()` | `{ apps, list, runs, embeds, front, switcher, profile }`, all but `apps` as refs. |
| `provideAppRun(run)` | Says which run the components below draw. |
| `useAppRun(hooks?, { el? })` | Binds `hooks` as the run's instance at mount; `{ run, state, active, context }`. Throws outside an application. |
| `useAppRunOrNull(hooks?, { el? })` | The same, `null` (nothing bound) when there is no application above. |
| `useAppPlace(zone)` | `{ el, out, can, grab, home }` for a zone of the application's layout that may leave its window; inert outside an application. |
| `appsKey` · `appRunKey` | The injection keys. |

[Guide](apps.md#vue)

[Guide](apps.md)

## `gesture-os/home`

A home screen as data and a controller: pages of tiles (an application icon or a widget), pages that are an application, a backdrop behind the tiles, one document for portrait and landscape. Composes pages, apps and grid. The controller draws nothing; `createHomeStage` is a small renderer. [Guide](home.md)

| Export | Kind | |
|---|---|---|
| `createHome(options)` | function → `Home` | The controller: the document, its `Pages`, the tiles of a view, the application embeds, the [opened tile](home.md#opening-a-tile) (`opened`, `openTile`, `closeTile`, `touchTile`), [events](home.md#events) (`change` after every `doc`, `view`, `embeds`, `opened`). |
| `createHomeStage(host, home, o?)` | function → undo | The default renderer: the pages, their tiles, the embeds. Options `tile`, `page`, `gap`, `orientation`, `window`. [Guide](home.md#the-default-renderer) |
| `sanitizeHome(raw, rules)` | function → `HomeDoc` | A lenient reader; never throws. |
| `landscapeLimits(limits)` · `landscapeOf(rules)` · `tilesInView(page, landscape, rules?)` | functions | The grid seen sideways; the landscape grid of the rules (`rules.landscape`, else the first); the tiles a screen shows. |
| `withTile` · `withoutTile` · `withPage` · `withoutPage` · `movedPage` · `movedTile` · `withOwnLandscape` · `withAutoLandscape` | functions → `HomeDoc` | Pure operations; a new document, or the same one when nothing can be done. |
| `sameHome(a, b)` | function → boolean | Same content. |
| `homeCommands(home, commands, options?)` | function → unregister | `home.next`, `home.prev`, `home.go`, `home.show`, `home.tile.close` (and the choice `home.page`). |
| `MAX_HOME_PAGES` · `MAX_TILE_OPTIONS_BYTES` · `MAX_PAGE_DATA_BYTES` · `HOME_TILE_IDLE_MS` | consts | 24, 4096, 16384, 45 000. |

Types: `Home`, `HomeOptions`, `HomeEvents`, `HomeEventType`, `HomeDoc`, `HomePage`, `HomeTile`, `HomeRules`, `HomeKind`, `HomeCommandsOptions`, `HomeOpened`, `HomeOpenedWhy`, `HomeStage`, `HomeStageOptions`.

### `gesture-os/home/vue`

| Export | |
|---|---|
| `provideHome(optionsOrHome)` | Creates the controller for the subtree (destroyed with the scope), or provides yours. |
| `useHome()` | `{ home, doc, list, current, landscape, limits, apps, opened, tiles, embedOf }`: the first is the controller, `tiles(page?)` and `embedOf(page, role)` functions, the rest refs. |
| `homeKey` | The injection key. |

[Guide](home.md#vue)

## `gesture-os/space`

> **Experimental**: the API may change before 0.9.0.

Free pages as data: windows of applications, zones of layout and controls of the page placed in pixels and anchored to the page, the view or another element. The model is pure; `createSpace` is the controller (no DOM, no timer); `createSpaceStage` draws it. [Guide](space.md)

| Export | Kind | |
|---|---|---|
| `sanitizeSpace(raw, rules?)` · `emptySpace()` · `sameSpace(a, b)` | functions → `SpacePage` / boolean | A lenient reader (never throws, idempotent); an empty page; deep equality. |
| `sanitizeInsets(raw?, view?)` · `SpaceInsets` | function → `SpaceInsets` | Reserved margins made valid (four whole sides ≥ 0; with a view, never under 64 px of zone). `resolve` / `adapt` / `createSpace` take them as `insets`. |
| `layoutOf(page, profileId)` · `hasOwnLayout(page, profileId)` | functions | The list of a screen profile (its own, else `elements`). |
| `SPACE_PROFILES` · `resolveSpaceProfile(base?, ...layers)` · `checkSpaceProfile(layer)` · `spaceProfileFor(screenProfileId)` | const, functions | `desktop`, `tablet`, `phone`, `wall` (no `kiosk`); a fresh profile; messages; the profile of a screen profile. |
| `resolve(page, view, profile, o?)` · `adapt(elements, view, profile)` | functions → `SpaceResolved` / elements | Rectangles on a view (`shown`, `hidden`, `layer`, `unsized`); the automatic layout of a profile. |
| `anchorRect(at, size, view, rectOf)` · `nearestAnchor(rect, view, layer)` | functions | An anchor to a rectangle and back. |
| `separate(rect, others, view, o?)` · `detachAt(rect, home, pass)` · `magnet(rect, targets, view, o)` | functions | Dragging: no overlap, the stop before a zone leaves its window, the magnet. |
| `withElement` · `withoutElement` · `movedElement` · `resizedElement` · `raised` · `withMax` · `withPin` · `withOwnLayout` · `withAutoLayout` | functions → `SpacePage` | Pure operations; a new page, or the same one when nothing changes. |
| `spaceBudget(resolved, profile, { gl? })` | function → `{ animated, frozen, unmounted }` | What may run, from the front window to the back; `profile.contexts` bounds the GL windows. |
| `reordered(page, id, index)` · `newWindow(page, app, o?)` | functions | Another place among its kind; a new window in front. |
| `createSpace(options?)` | function → `Space` | The controller: the page (controlled: `setPage` / `commit`), view, reserved margins (`insets`, `setInsets`), profile, rectangles, window embeds, `mountOf`, `embedOf`, `thumbnailOf`, `captureThumbnail`, `hit`, grabs, `can` (a silent query: what a press may do now), intentions (`raise`, `max`, `pin`, `moveTo`, `resizeTo`, `open`, `close`, `detach`, `attach`, `grabZone(owner, zone, { at, rect, pointer?, layer? })` (a zone out of its window with the pointer; `can('detach', id)`), `ownLayout`, `autoLayout`), `snapshot`, `on`, `destroy`. |
| `connectSpaceLive(space, canvas, { me, name? })` | function → undo | Shares the grabs of a page between screens through a presence canvas channel: sends mine, applies the others' with `space.hold`. [Guide](space.md#several-screens) |
| `spaceWindowView(space, { id?, at?, accept? })` · `SPACE_WINDOW_KIND` | function → view | A handoff view (kind `space:window`, structural types) for one window of a free page: `serialize` (app, state, size, options), `hydrate` (`space.open`; rejects when it cannot), `preview`, `close`, `aim(id)`. [Guide](space.md#sending-a-window-to-another-screen) |
| `connectSpaceHandoff(space, spatial, { view, windows?, toSpatial? })` | function → undo | Drag a window to the edge of the screen and it goes to the neighbour: the `move` grabs drive `spatial.start` / `move` / `end` / `cancel`. |
| `space.open(app, { …, state? })` · `SpaceGrabState.point` | option, field | The state the new window mounts with; the last point given to a grab. |
| `space.hold(id, hold \| null, { keep? })` · `space.holds()` | methods | An element held from another screen: drawn at the held anchor (and size), refuses local gestures (`busy`); `hold` event; `data-gos-held` on the stage. |
| `connectSpace(space, home, pageId)` | function → undo | Keeps a space and a home page of kind `space` in step. |
| `spaceTargetAt(space, o?)` · `connectSpaceField(space, field)` | functions | A pointer field moves, resizes, raises and maximises the windows. |
| `createSpaceStage(host, space, o?)` | function → undo | Draws the resolved elements as `div`s of `host`, attaches the window embeds, observes sizes, drives the grabs from the pointers. Options `frame`, `update`, `bar`, `edge`, `pointers`, `observe`, `window`. [Guide](space.md#drawing-it-createspacestage) |
| `spaceKind({ rules?, cell? })` | function → `HomeKind` | The hooks for `rules.kinds.space` of `gesture-os/home`. |
| `sizesOf(app, rules?)` · `clampWindowSize` · `parseAnchor` · `fallbackAnchor` · `closesLoop` | functions | Helpers the operations use. |
| `MAX_SPACE_ELEMENTS` (64) · `MAX_SPACE_ELEMENTS_LIMIT` (256) · `MAX_SPACE_BYTES` (16384) · `MAX_SPACE_LAYOUTS` (8) · `MAX_SPACE_OPTIONS_BYTES` (4096) · `MAX_SPACE_SIZE` (10000) · `MAX_SPACE_COORD` (100000) | consts | Limits. |

Types: `SpaceStageOptions`, `SpacePage`, `SpaceElement`, `SpaceWindow`, `SpaceZone`, `SpaceControl`, `SpaceAnchor`, `SpaceCorner`, `SpaceSide`, `SpaceAlign`, `SpaceLayer`, `SpaceProfile`, `SpaceSizes`, `SpaceRules`, `SpacePlaced`, `SpaceResolved`, `SpaceMagnet`, `SpaceBudget`, `SpaceGrabState` (now with `anchor` and `size`), `SpaceGrabEnd`, `SpaceHold`, `SpaceHoldState`, `SpaceLiveOptions`, `SpaceGrab`, `SpaceEditOptions`.

## `gesture-os/layout`

Docks, rails, strips, launchers, sheets, described in JSON. [Guide](layout.md)

| Export | Kind | |
|---|---|---|
| `createLayout(host, spec, options?)` | function → `Layout` | The core plus DOM measures, the narrow flag and item gestures. |
| `createLayoutCore(spec, options?)` | function → `LayoutCore` | No DOM: what to show, emit order, navigation, room, insets. |
| `checkLayout(json, { bindings })` · `parseLayout(json)` · `LayoutError` | spec | Check without throwing; normalize or throw every error. |
| `layout.emit(item, 'drag', input)` | method | The continuous `drag` gesture of an item with `drag: true` (`phase`, `dx`, `dy`, `cancelled`, `id`). [The drag stream](layout.md#the-drag-stream) |
| `layout.placeOf(zone)` · `layout.grabZone(zone, e)` · `layout.homeZone(zone)` · `core.setZoneOut(zone, out)` | methods | Zones that leave the application (key `place`, option `createLayout({ place })`). [Guide](layout.md#zones-that-leave-the-application) |
| `layoutKeepOut(() => layout)` | function | `keepOut` for `createPanels`, whatever is created first. |
| `layout.menu` · `createLayout({ target, providers })` · `formatKey(key, { mac? })` | object · options · function | Context menus declared in the spec's `menus` (`open`, `close`, `view`, `subscribe`, `activate`, `openSubmenu`, `key`), the `menu` command as a fallback, and the shortcut labels (`ItemView.keyLabel`); item `type: "header"`, `inline`, `swatch`, `keepOpen`, `input`, plural labels (`LayoutPlural`, `LayoutLabel`), `MenuView.swatch`, `activate(id, { value })`, `placedIds(spec)`. [Guide](layout.md#context-menus) |
| `layoutCommands(layout, commands)` | function → unregister | The six `layout:*` navigation commands. |
| `LAYOUT_BINDINGS` · `LAYOUT_NAV_BINDINGS` · `LAYOUT_KEY_BINDINGS` | const | Default navigation bindings (hands, keys, both). |
| `zoneKindOf` · `zoneItemsOf` · `idsOf` · `idProblem` · `conditionProblem` · `canonicalKey` · `isDetentLargestOf` | function | Spec helpers. |
| `ZONE_KINDS` · `SIDES` · `ITEM_TYPES` · `ITEM_TINTS` · `ZONE_FITS` · `FIT_KINDS` · `ZONE_PLACES` · `PLACE_KINDS` · `WINDOW_KINDS` | const | Allowed values. |
| `DEFAULT_SIDE` · `DEFAULT_KEEP_OUT` · `DEFAULT_INSETS` · `DEFAULT_NARROW` · `DEFAULT_DETENT_MAX` · `MAX_DETENTS` · `FIT_SPARE` | const | Defaults. |
| `SEPARATOR` · `ZONE_TOGGLE` · `NO_INSETS` · `ID_PATTERN` · `ICON_PATTERN` · `POINTER_GESTURES` · `WINDOW_GESTURES` · `DETENT_FIELDS` | const | Markers and patterns. |

Types: `Layout`, `LayoutOptions`, `HostSize`, `LayoutCore`, `LayoutCoreOptions`, `LayoutSpec`, `ZoneSpec`, `ZoneNarrow`,
`ZoneFit`, `ZonePlace`, `LayoutPlace`, `ItemSpec`, `ItemRef`, `ItemType`, `ItemTint`, `ZoneKind`, `Side`, `LayoutText`, `Condition`, `Detent`,
`DetentLargestOf`, `LayoutView`, `ZoneView`, `ItemView`, `EntryView`, `LayoutEvent`, `LayoutGesture`, `LayoutHandler`,
`LayoutHandlerOptions`, `EmitInput`, `LayoutPanels`, `LayoutSnapshot`, `Insets`, `ObstacleOptions`, `FitMetrics`,
`LayoutCheck`, `CheckLayoutOptions`, `LayoutNavigation`.

### `gesture-os/layout/vue`

| Export | |
|---|---|
| `provideLayout(layout)` · `useLayout()` | Provide a layout; read it and its view (a shallow ref). |
| `watchLayoutState(source, layout?)` | Calls `refresh()` when the app state changes. |
| `useLayoutMenu()` | `{ layout, menu }`: the open context menu as a shallow ref (null when closed). |
| `useLayoutZone(zone, elRef)` · `useLayoutItem(item, elRef, zone?)` · `useLayoutObstacle(id, elRef, options?)` | Register elements while they live. |
| `useLayoutPlace(zone)` | `{ el, out, can, grab(e), home() }` for a zone that may leave its window; inert without a DOM layout with `place`. |
| `layoutKey` | The injection key. |

[Guide](layout.md#vue)

The item fields `setting`, `choice` + `option` (a `toggle` item that follows a commands toggle or choice) and `drag` are in the [item table](layout.md#items).

## `gesture-os/hands`

Hand landmarks in, named gestures out. [Guide](hands.md)

### Main

| Export | Kind | |
|---|---|---|
| `createHands(options?)` | function → `Hands` | Poses, roles, recognizers (`view`, `wall`, `finder`), events with one taker. |
| `bindHands(hands, commands, options?)` · `handMeasures(e, sums)` | function | Offers every hand event to `commands.trigger`; the measures a binding can map. |
| `createCameraSource(options)` | function → `HandSource` | A webcam through `getUserMedia` and a detector. |
| `createMjpegSource(options)` | function → `HandSource` | An MJPEG stream (an ESP32, a Pi) through a detector. |
| `createNetworkSource(options?)` | function → `NetworkSource` | Points received from elsewhere (`push`, `pushPhone`). |
| `createMediaPipeDetector(options?)` | function → `MediaPipeDetector` | MediaPipe HandLandmarker, loaded at the first start. |
| `resolveHandsConfig(...layers)` · `checkHandsConfig(layer)` · `defaultHandsConfig()` | config | Reads `layer.hands`. |
| `DEFAULT_HANDS` · `DEFAULT_POSES` · `DEFAULT_HOLDS` · `DEFAULT_VIEW` · `DEFAULT_WALL` · `DEFAULT_MEDIAPIPE` | const | Defaults per section. |
| `GOOGLE_MODELS` | const | Google's hosted model and WASM addresses, if you accept that request. |

### Building blocks

For a custom source, a relay or your own recognizer.

| Export | |
|---|---|
| `classifyPose(points, aspect, cfg?)` · `fingerRatios` · `indexOut` · `poseOfCategory` | Read a pose from 21 points. |
| `summarizeHand` · `summarizeFrame` · `sampleOf` · `noHand` · `mainHand` · `parseHandSample` | Frames to samples (the wall's input). |
| `normalizeFrame(value)` · `frameOf(detected, t, aspect, options?)` · `MAX_HANDS` | Frames: re-read an untrusted one; build one from a detector's hands. |
| `createRoles(options?)` | The dominant / off hand, stable over frames. |
| `createHandBus()` · `ANY` | The event bus `createHands` uses (`*` = catch-all). |
| `createWallReader(config?)` · `createViewReader(options?)` · `readHand` · `pinches` · `boost` · `oneEuro` | The recognizers' readers and filters. |
| `parsePhoneHands` · `frameFromPhone` · `createPhoneHandReader` · `keepsHand` · `parseHandRange` · `DEFAULT_HAND_RANGE` · `PHONE_ASPECT` · `MIN_POINT_CONFIDENCE` | The iPhone relay (Vision + LiDAR depth). |
| `createMjpegParser()` · `partHead(size)` · `MJPEG_TYPE` · `BOUNDARY` · `MAX_FRAME` | MJPEG parsing and re-serving. |
| `createSourceBase(kind)` · `swapSide(side)` | What every source shares; MediaPipe's mirrored handedness. |

Types: `Hands`, `HandsOptions`, `RecognizerName`, `ViewUse`, `WallUse`, `FinderUse`, `RolePose`, `FinderState`,
`ViewState`, `HandsConfig`, `PoseConfig`, `HoldConfig`, `ViewConfig`, `WallConfig`, `MediaPipeConfig`, `HandFrame`,
`Hand`, `Landmark`, `Handedness`, `Role`, `HandRole`, `Dominant`, `HandPose`, `HandSummary`, `HandPoint`, `HandSample`,
`HandEvent`, `HandHandler`, `HandHandlerOptions`, `HandTrigger`, `HandEventOf`, `HandEventHandler`, `HandEventMap`,
`HandGestures`, `BothHandsGestures`, `NoDetail`, `PoseDetail`, `FlickDetail`, `CountDetail`, `ViewDragDetail`,
`WallDragDetail`, `DragMoveDetail`, `DragEndDetail`, `GrabDetail`, `SpreadDetail`, `ZoomDetail`, `DialDetail`, `HandBus`, `HandSource`, `SourceStatus`, `SourceErrorCode`,
`NetworkSource`, `NetworkSourceOptions`, `CameraSourceOptions`, `CameraEnv`, `VideoLike`, `StreamLike`,
`MjpegSourceOptions`, `MjpegEnv`, `ImageLike`, `Detector`, `DetectedHand`, `MediaPipeDetector`,
`MediaPipeDetectorOptions`, `TasksVision`, `BindHandsOptions`, `HandRange`, `PhoneHand`, `PhoneHands`, `Roles`,
`RolesOptions`, `PoseRead`, `ViewReaderOptions`, `ViewHandMeta`, `ViewActor`, `Pt`, `GestureMode`, `GestureCmd`,
`HandView`, `GestureStatus`, `AimPose`, `HoldKind`, `WallGesture`, `HandDrag`, `GestureState`, `GestureContext`.

## `gesture-os/view`

Pointer navigation for 3D views and flat plans, one feel for all. [Guide](view.md)

| Export | Kind | |
|---|---|---|
| `createViewNav(el, camera, options?)` | function → `ViewNav` | Rotate, pan, two/three fingers, wheel, trackpad and Safari rotation for a 3D view (renderer-free camera adapter). |
| `createPlaneNav(el, plane, options?)` | function → `PlaneNav` | Pan, pinch and wheel zoom for a 2D plan (`{ x, y, k }`). |
| `resolveViewConfig(...layers)` · `checkViewConfig(v)` · `DEFAULT_VIEW` | function, value | The `view` config key. |
| `orbit`, `polarOf`, `zoomAbout`, `panToKeep`, `axisTarget`, `rayAtDepth`, `yawAbout`, `planeHit`, `pickPlane`, `facingPlane`, `twoFingerPose`, `similarity`, `bubbleOf`, `pivotInBubble`, `rotateAbout` | function | Pure geometry on `[x, y, z]`. |

## `gesture-os/transport`

The link between screens that every protocol of the library talks through. No DOM at import time, no network of its own. [Guide](relay.md#transports)

| Export | Kind | |
|---|---|---|
| `createMemoryHub(options?)` | function → `MemoryHub` | In-process link for tests and simulation, with accounts and bridges (`join`, `bridge`, `flush`). |
| `broadcastTransport({ name, … })` | function → `Transport` | The tabs and windows of one browser, over BroadcastChannel (hello, heartbeat, bye). |
| `relayTransport(url, options?)` | function → `RelayTransport` | The client of a [relay](relay.md#the-relay): one event stream down, POST up, reconnection, resume, `bridge`. |
| `socketTransport(url, options?)` | function → `Transport` | A WebSocket client for a [local socket hub](relay.md#socket-link): `room`, `socket`, `retryMs`, reconnection with a new id. No accounts. |
| `createSocketHub(options?)` | function → `SocketHub` | The pure server side: `accept(socket, { room? })` → remove, `rooms()`, `close()`; `maxPeers`, `maxBytes`, `rate`, `maxBuffered`. Opens no port, trusts whoever connects. `SocketLike`, `SOCKET_CLOSE`, `SOCKET_PROTOCOL`. |
| `directTransport(base, options?)` | function → `DirectTransport` | A WebRTC data channel to each peer, introduced through `base`; `route`, `routes`, `onRoute`. [Direct path](relay.md#direct-path) |
| `createTransportBase(options?)` | function → `TransportBase` | What a transport of your own is built on. |
| `cleanRecipients(to, selfId?)` · `MAX_RECIPIENTS` | function · const | The clean list behind an array `to` (at most 64), or `null`. [Sending to several](relay.md#sending-to-several-chosen-peers) |
| `isEnvelope(v)` · `isPeer(v)` · `isUserLabel` · `newPeerId()` | function | Re-read what comes from a network; ids. |
| `normalizeBridgeCode(text)` · `BRIDGE_CODE_ALPHABET` · `BRIDGE_CODE_LENGTH` | function · const | Bridge codes. |
| `CHANNEL_HANDOFF` · `CHANNEL_PRESENCE` · `CHANNEL_SIGNAL` · `APP_CHANNEL_PREFIX` · `DEFAULT_MAX_BYTES` · `MAX_USER` | const | Channel names, the default size limit (256 KiB), the longest `user`. |

Types: `Transport`, `TransportStatus`, `Peer`, `PeerKind`, `Envelope`, `Outgoing`, `WireEnvelope`, `TransportBase`,
`TransportBaseOptions`, `MemoryHub`, `MemoryHubOptions`, `MemoryJoin`, `BroadcastTransportOptions`, `BroadcastChannelLike`,
`BroadcastChannelCtor`, `RelayTransport`, `RelayTransportOptions`, `RelayBridge`, `BridgeAsk`, `BridgeIncoming`,
`BridgeClientEvent`, `BridgeReason`, `EventSourceLike`, `EventSourceCtor`, `DirectTransport`, `DirectTransportOptions`,
`Route`, `RTCDataChannelLike`, `RTCPeerConnectionLike`, `RTCPeerConnectionCtor`.

## `gesture-os/handoff`

Move or copy a view to another screen; place devices and drag it across an edge. Re-exports everything of `gesture-os/transport`. [Guide](handoff.md)

| Export | Kind | |
|---|---|---|
| `createHandoff(options)` | function → `Handoff` | `register`, `targets`, `send`, `copy`, `cancel`, `capture`, `apply`, `view`, `on`. Also the commands `handoff.send`, `handoff.copy`, `handoff.cancel`. |
| `createNotes({ handoff, name?, store?, canReceive?, preview? })` | function → `Notes` | The notes of a screen (text and strokes), sent as a light view: `create`, `edit`, `stroke`, `pin`, `move`, `send`, `reply`, `aim`, `targets`, events `change`, `received`, `sent`, `refused`; a send the other screen refused has `code` (`NoteRefusal`). [Notes](handoff.md#notes) |
| `NOTE_KIND` · `NOTE_LIMITS` | const | The kind of the notes' view, and what is held and accepted. |
| `createHandoffSpatial(options)` | function → `HandoffSpatial` | The shared plan, aiming, live preview, release or throw, pairing. [Placing devices](handoff.md#placing-devices-and-dragging-to-an-edge) |
| `trackHandoffSpatial(el, spatial)` | function → cleanup | Writes `data-gos-handoff*` and `--gos-handoff-*` for a renderer. |
| `watchEdgeEntries(el, spatial, options?)` | function → cleanup | Reports a pointer coming in through an edge: the other half of a pairing. |
| `pairPlacement(arrangement, { from, to })` | function | The pure geometry of a pairing: `{ rects, moves }`. [Pairing](handoff.md#pairing-by-dragging-across) |
| `windowPlacement(win?, options?)` · `trackWindowPlacement(spatial, options?)` | function | Where this window is on the desktop, and following it. [Windows of one computer](handoff.md#windows-of-one-computer) |
| `createCursorCrossing({ transport, spatial, size, … })` | function → `CursorCrossing` | Experimental: my mouse cursor acting on the screen across an edge, and theirs here (`hover`, `start`, `block`, `move`, `down`, `up`, `wheel`, `back`, `dismiss`, `guests`, `enable`, `on`). In an `edge` event, `against`: the cursor is within `trigger` px of the edge; `dwelling`: the dwell is running or over. [Cursor crossing](handoff.md#cursor-crossing-experimental) |
| `attachCursorCrossing(crossing, options?)` | function → `CrossingBinding` | The DOM side: the mouse and Pointer Lock, an air pointer per guest. |
| `CHANNEL_CURSOR` | const | Its transport channel, `'cursor'`. |
| `place` · `unplace` · `neighbours` · `neighbourAt` · `snap` · `approxSizeMm` · `readArrangement` · `isArrangement` · `emptyArrangement` · `opposite` | function | The pure plan (millimetres), usable on a server. |
| `bridgeLink(baseUrl, code)` · `readBridgeCode(urlOrText)` | function | The link a QR code carries, and the tolerant reader of a typed or scanned code. |
| `MAX_SCREENS` · `MAX_SCREEN_MM` · `validMm` · `MAX_PREVIEW_IMAGE` | const · function | Limits. |

Types: `Handoff`, `HandoffOptions`, `HandoffView`, `HandoffState`, `HandoffMode`, `HandoffEvents`, `Part`, `Via`,
`SerializeContext`, `HydrateContext`, `IncomingOffer`, `Target`, `TransferResult`, `TransferEvent`, `TransferPhase`,
`FailReason`, `HandoffPart`, `Arrangement`, `PlacedScreen`, `Neighbour`, `NeighbourOptions`, `Edge`, `HandoffSpatial`, `SpatialOptions`,
`SpatialEvents`, `SpatialNeighbour`, `ArrangementStore`, `Aim`, `Incoming`, `DropEvent`, `ScreenInfo`, `PairingProposal`,
`PairingEvent`, `PairParty`, `PairSide`, `PairPlacement`, `TrackedElement`, `EdgeWatchTarget`, `EdgeWatchOptions`,
`WindowLike`, `WindowPlacementOptions`, `TrackWindowOptions`, `Notes`, `NotesOptions`, `NotesStore`, `NotesEvents`, `Note`,
`NoteStroke`, `NoteSendResult`, `NoteRefusal`, `CursorCrossing`, `CrossingOptions`, `CrossingState`, `CrossingEvents`, `CrossingEdge`,
`CrossingAway`, `CrossingGuest`, `CrossingEnd`, `GuestLeave`, `GuestEvent`, `AttachCrossingOptions`, `CrossingBinding`.

## `gesture-os/presence`

Several people on one view: participants, roles, cursors, follow, shared settings, a shared document, a cursor chat and pings. Re-exports everything of `gesture-os/transport`. [Guide](presence.md)

| Export | Kind | |
|---|---|---|
| `createPresence(options)` | function → `Presence` | `participants`, `cursor`, `view`, `follow`, `op`, `setRole`, `update`, `refresh`, `audience`, `extend`, `on`. |
| `createShared(options)` | function → `Shared` | A replicated key/value document of JSON values (last writer wins per key, state transfer, repair). [Shared document](presence.md#shared-document) |
| `createCursorChat({ presence, … })` | function → `CursorChat` | A short message next to each pointer, live while typed, held a few seconds once sent (`type`, `send`, `clear`, `messages`). [Cursor chat](presence.md#cursor-chat) |
| `createPings({ presence, … })` | function → `Pings` | A point of the view marked for a few seconds, seen by everyone (`ping`, `remove`, `list`, events `ping`, `gone`). [Pings](presence.md#pings) |
| `createPlaces({ presence, pages?, apps?, follow?, hz? })` | function → `Places` | Who shows which page, application or canvas the app declares (`canvas`, `page`, `app`, `place`, `placeOf`, `together`, `here`, `space`, `cursor`, `channel`; a canvas: `cursor(c, { sub })`, `owns`), the follow that brings the place, ephemeral channels per canvas. [Places](presence.md#places) |
| `spaceWithin(space, root)` | function → boolean | True for `root` and any `root + '/…'`: what a canvas owns (`canvas.owns`). |
| `attachCanvas(el, canvas, options?)` | function → detach | Shows a canvas while the element is on screen and publishes the pointer over it as my cursor (`attach(el, g, { canvas })` is the shortcut). |
| `createSimulation({ hub, participants })` | function → `Simulation` | Scripted participants on a memory hub, for demos and tests. [Simulation](presence.md#simulation) |
| `ROLES` · `PRESENCE_LIMITS` · `canOp` · `canSetting` | const · function | The roles and what they may do. |
| `peerColor(id)` · `isCssColor(value)` | function | The colour a screen gets when it names none (one per peer id), and whether a string from the network is safe as a CSS colour. |
| `SHARED_LIMITS` · `canWriteKey` | const · function | The document's limits and its default write rule. |
| `CHAT_LIMITS` · `cleanChatText` | const · function | The cursor chat's limits and how a message is made one clean line. |
| `PING_LIMITS` · `readPingPoint` · `readPingView` | const · function | The pings' limits, how a point and an author's view are read. |
| `PLACE_LIMITS` | const | The places' limits (16 canvases a screen, 64 keys a state). |

Types: `Presence`, `PresenceOptions`, `PresenceEvents`, `Participant`, `Cursor`, `Role`, `ExtensionMessage`,
`PresenceExtension`, `Shared`, `SharedOptions`, `SharedEvents`, `SharedChange`, `SharedSnapshot`, `Simulation`,
`SimulationOptions`, `SimParticipant`, `SimStep`, `SimAction`, `Places`, `PlacesOptions`, `Place`, `PlaceCanvas`, `PlaceChannel`, `PlacePages`, `PlaceApps`, `CanvasLike`, `AttachCanvasOptions`, `CursorChat`, `ChatOptions`, `ChatEvents`, `ChatMessage`, `Pings`,
`PingOptions`, `PingEvents`, `Ping`, `PingPoint`.

## `gesture-os/relay`

The server side (Node), never imported by the browser entries. Server code can import it all from [`gesture-os/server`](#gesture-osserver). [Guide](relay.md)

| Export | Kind | |
|---|---|---|
| `createRelay({ authenticate, … })` | function → `Relay` | The HTTP relay: `relay.http(basePath)` is a middleware (server-sent events down, POST up); `relay.core`, `relay.close()`. |
| `createRelayCore(options?)` | function → `RelayCore` | The same logic without HTTP: accounts, devices, bridges, limits, resume (`connect`, `bridge`, `sweep`, `stats`). |
| `normalizeAddress(raw)` | function | The address nearby grouping uses (IPv4-mapped IPv6 to IPv4, IPv6 to its /64). |
| `cleanUser(v)` · `isValidName(v)` · `isValidMeta(v)` · `MAX_NAME` · `MAX_META_BYTES` | function · const | What the relay accepts and stamps. |

Types: `Relay`, `RelayOptions`, `Who`, `RelayCore`, `RelayCoreOptions`, `RelayWho`, `RelaySink`, `Connection`,
`BridgeApi`, `BridgeEvent`, `BridgeFailure`, `BridgeOptions`, `BridgeRequest`, `SendFailure`, `SendResult`.

## `gesture-os/server`

What a server imports (Node); the page imports [`gesture-os/transport`](#gesture-ostransport). The former paths still work. [Guide](relay.md)

| Export | Kind | |
|---|---|---|
| Everything of [`gesture-os/relay`](#gesture-osrelay) | | `createRelay`, `createRelayCore`, … and their types. |
| `createSocketHub(options?)` · `SOCKET_CLOSE` · `SOCKET_PROTOCOL` | function · const | The socket hub, as in [`gesture-os/transport`](#gesture-ostransport). |

Types of the hub: `SocketHub`, `SocketHubOptions`, `SocketLike`.

---

<div align="center">

[← Testing](testing.md) &nbsp;·&nbsp; [Docs home](README.md)

</div>
