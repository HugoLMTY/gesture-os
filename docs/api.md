<div align="center">

<img src="media/brand/icons/api.svg" width="72" alt="" />

# API reference

**Every export of every entry point of gesture-os, each linked to the guide that explains it.**

[`gesture-os`](#gesture-os) · [`/vite`](#gesture-osvite) · [`/virtual`](#gesture-osvirtual) · [`/panels`](#gesture-ospanels) · [`/grid`](#gesture-osgrid) · [`/drag`](#gesture-osdrag) · [`/pages`](#gesture-ospages) · [`/apps`](#gesture-osapps) · [`/home`](#gesture-oshome) · [`/space`](#gesture-osspace) · [`/layout`](#gesture-oslayout) · [`/hands`](#gesture-oshands) · [`/view`](#gesture-osview) · [`/transport`](#gesture-ostransport) · [`/handoff`](#gesture-oshandoff) · [`/presence`](#gesture-ospresence) · [`/relay`](#gesture-osrelay) · [`/server`](#gesture-osserver)

</div>

---

This page is a map: one line per export or group of exports, with a link to the guide. Signatures and field comments are
in the type declarations that ship with the package (`dist/**/*.d.ts`), and
[gesture-os.com/docs](https://gesture-os.com/docs/) has one generated page per export, read from the sources.

## Conventions

- A handler returns `true` to take an event, and only one handler takes it
  ([priorities](gestures.md#taking-a-gesture-priorities-and-when)).
- `on`, `attach`, `subscribe` and `command` return their own undo function.
- `check*` functions never throw and return messages (`[]` when clean). `resolve*` functions never throw and return a
  complete object: defaults, then the app file, then the user's settings.
- Clocks, timers and frames can be injected ([Testing](testing.md#what-you-can-inject)).
- Nothing touches the DOM at import time.

## `gesture-os`

The core. Needs nothing.

### Gestures · [guide](gestures.md)

| Export | |
|---|---|
| `createGestures(options?)` → `Gestures` | One press read as a tap, a hold, a drag, a hold-drag or a double tap. [Reference](gestures.md#creategesturesoptions) |
| `attach(el, gestures, options?)` → detach | Wires an element's pointer, key and blur events. [`attach`](gestures.md#attachel-gestures-options) |
| `insideOf(el, pad?)` | An `inside` test for a press, read from the element's box. |
| `createGauge(options)` → `Gauge` | A 0..1 hold gauge shared by several holders. [Gauge](virtual-pointer.md#holding-without-a-button) |
| `DEFAULT_PRESS` · `tolerance` · `holdTolerance` | Press timings and movement tolerances. [Press settings](gestures.md#press-settings) |
| `pressDown` · `pressMove` · `pressTick` · `pressUp` · `pressCancel` · `isDouble` · `nextDeadline` | The pure press state machine, for your own adapter. |
| `isEditable(target)` | Whether a key press was typed in a field. |

Types: `Gestures`, `GesturesOptions`, `PointerInput`, `MoveInput`, `CancelReason`, `GestureType`, `GestureEvent`,
`Handler`, `HandlerOptions`, `HandlerResult`, `PressOverrides`, `PressConfig`, `PointerKind`, `Button`, `Mods`,
`AttachOptions`, `Press`, `Phase`, `Out`, `Gauge`, `GaugeOptions`.

### Virtual pointers · [guide](virtual-pointer.md)

| Export | |
|---|---|
| `createVirtualPointer(gestures, options?)` → `VirtualPointer` | A pointer driven by code: a character, a gamepad, a hand, a gaze. [Reference](virtual-pointer.md#createvirtualpointergestures-options) |
| `createAirPointer(options?)` → `AirPointer` | A second cursor that acts on the page with synthetic `PointerEvent`s. [Air pointer](virtual-pointer.md#on-the-page-the-air-pointer) |
| `airLabel(el)` | A short name of what is under the cursor. |
| `capturePointer` · `releasePointer` · `holdsPointer` | Pointer capture that air pointers understand too. [A press that outlives its element](virtual-pointer.md#a-press-that-outlives-its-element) |
| `AIR_CONTROLS` · `AIR_TAP_PX` | What can be pressed, and the travel a finger press may have and still click. |
| `createPointerField(options?)` → `PointerField<T>` | One pointer per actor, with shared handlers. [Several pointers](virtual-pointer.md#several-pointers-at-once) |

Types: `VirtualPointer`, `VirtualPointerOptions`, `AirPointer`, `AirPointerOptions`, `AirEventInit`, `AirHit`,
`AirPress`, `PointerField`, `PointerFieldOptions`, `FieldPointer`, `FieldEvent`, `FieldHandler`.

### Configuration · [guide](configuration.md)

| Export | |
|---|---|
| `resolveConfig(...layers)` · `checkConfig(layer)` | Merge config layers; report what is wrong with one. [Functions](configuration.md#functions-and-types) |
| `DEFAULT_CONFIG` · `DEFAULT_MARQUEE` | Defaults. |

Types: `GestureOSConfig`, `GestureKitConfig`, `MarqueeConfig`, `Crossing`, `DeepPartial`.

### Selection rectangle · [guide](marquee.md)

| Export | |
|---|---|
| `marquee(drag, config?)` → `Marquee` | The rectangle of a drag, window or crossing. [Functions](marquee.md#functions) |
| `marqueeTakes(m, box)` | Whether the rectangle takes a box. |
| `rectContains(outer, inner)` · `rectIntersects(a, b)` | Box tests. |

Types: `Marquee`, `Rect`, `AnyRect`, `Box` (deprecated). A rectangle is `{ x, y, width, height }`;
`left, top, right, bottom` are still accepted and deprecated.

### Commands and bindings · [guide](commands.md)

| Export | |
|---|---|
| `createCommands(options?)` → `Commands` | Named commands, triggers, values, toggles, choices, help tables, snapshot. [Methods](commands.md#methods) |
| `attachKeys(target, commands, options?)` → detach | `keydown` as `key:` triggers. [`attachKeys`](commands.md#attachkeystarget-os-options) |
| `resolveBindings(...layers)` · `checkBindings(layer)` | Layered bindings. [In JSON](commands.md#bindings-in-json) |
| `parseTrigger` · `normalizeTrigger` · `normalizeKey` · `evalWhen` | Read triggers and `when` conditions. [Helpers](commands.md#helpers) |
| `DEFAULT_BINDINGS` · `RESERVED_ORIGINS` | The default bindings; the origins the core owns. |

Types: `Commands`, `CommandsOptions`, `CommandHandler`, `CommandOptions`, `CommandEvent`, `CommandSource`,
`ContinuousCommand`, `TriggerInput`, `ValueDef`, `ToggleDef`, `ChoiceDef`, `SettingValue`, `CommandsSnapshot`,
`ValueEvent`, `ValueGrab`, `Bindings`, `BindingsLayer`, `BindingEntry`, `BindingSpec`, `ParsedTrigger`,
`AttachKeysOptions`.

## `gesture-os/vite`

| Export | |
|---|---|
| `default` (`gestureOS(options?)`) | The Vite plugin: serves `gesture-os.config.json` as `virtual:gesture-os-config` and reloads it on change. [The plugin](configuration.md#the-vite-plugin) |

Types: `GestureOSPlugin`, `GestureOSViteOptions`.

## `gesture-os/virtual`

Types only: the declaration of `virtual:gesture-os-config`. Add `"types": ["gesture-os/virtual"]` to `tsconfig.json`.
[Guide](configuration.md#the-vite-plugin)

## `gesture-os/panels`

Floating windows. [Guide](panels.md)

| Export | |
|---|---|
| `createPanels(options?)` → `Panels` | The DOM controller: mount a window; snapshot, collapse, leave the host. [API](panels.md#api-reference) |
| `createPanelsCore(options?)` → `PanelsCore` | The state machine without a DOM. [Without the DOM](panels.md#without-the-dom) |
| `localStorageStore` · `layeredStore` | Where layouts are saved. [Persistence](panels.md#persistence) |
| `panelCommands(panels, commands, options)` | `panel.pin`, `panel.collapse`, `panels.save`… [Panel commands](panels.md#panel-commands) |
| `activePanel(panels)` | The visible panel on top. |
| `resolvePanelsConfig` · `checkPanelsConfig` · `DEFAULT_PANELS` | The `panels` config key. [Config](panels.md#config) |
| `mergeLayouts` · `sanitizeLayouts` · `sanitizeLayout` · `isValidPanelId` · `isValidScope` · `PANEL_ID_PATTERN` · `SCOPE_PATTERN` · `MAX_PANELS_PER_SCOPE` | For a server that keeps layouts. [On the server](panels.md#on-the-server) |
| `arrangePanels` · `clampPosition` · `anchoredPosition` · `snapToEdges` | Placement. [Automatic placement](panels.md#automatic-placement) |
| `markObstacle` · `avoidZones` · `snapToObstacles` · `obstacleBounds` · `coveredArea` · `passThrough` · `penetration` | What no panel covers. [Obstacles](panels.md#obstacles) |
| `markOpener` · `hasOpener` · `panelZone` | The button that reopens a panel; the zone of a panel that left. [Escape](panels.md#escape-collapse-then-close), [leaving the host](panels.md#leaving-the-host) |
| `clampWidth` · `clampHeight` · `clampOpacity` · `defaultLayout` · `pickLayout` · `sameLayout` · `contentMinWidth` | Layout values. [Sizes](panels.md#sizes) |

Types: `Panels`, `Panel`, `PanelsOptions`, `PanelsSnapshot`, `PanelSnapshotEntry`, `PanelMount`, `PanelMountParts`,
`UnmountOptions`, `PanelsCore`, `PanelCore`, `PanelsCoreOptions`, `PanelDef`, `PanelState`, `PanelStatus`,
`PanelLayout`, `StoredLayouts`, `LayoutBounds`, `PanelStore`, `StoreResult`, `SaveOutcome`, `LocalStorageStoreOptions`,
`LayeredStoreOptions`, `PanelRefusal`, `PanelRefusalKind`, `PanelRefusalReason`, `PanelRefusalSource`, `PanelEdge`,
`PanelCanGrow`, `StepOptions`, `ResizeOptions`, `PanelEventType`, `PanelsEvents`, `PanelsEventType`, `PanelsConfig`,
`PanelCommandsTarget`, `PanelCommandsOptions`, `ContentMinWidthOptions`, `Box`, `Point`, `Rect`, `Anchor`,
`AnchoredDefault`, `ArrangeRequest`, `ArrangeOptions`, `PanelObstacleOptions`, `ObstacleZone`, `ObstacleSnap`,
`PassGuard`, `PassResult`, `PanelsDismissal`, `PanelDismissSource`, `DismissOptions`, `HideReopenableOptions`,
`PanelPlace`.

### `gesture-os/panels/vue`

[Guide](panels.md#vue)

| Export | |
|---|---|
| `providePanels(options?)` · `usePanels()` · `usePanel(def, parts)` | The controller, provided by an ancestor; one panel mounted while the component lives. |
| `usePanelObstacle` · `vPanelObstacle` · `usePanelOpener` · `vPanelOpener` | Mark obstacles and openers. |
| `panelsKey` | The injection key. |

Types: `UsePanels`, `UsePanel`, `PanelParts`, `PanelSnapshot`, `PanelObstacleValue`, `PanelOpenerValue`.

## `gesture-os/grid`

A grid of tiles. [Guide](grid.md)

| Export | |
|---|---|
| `createGrid(options)` → `Grid` | The headless controller: pointer, keyboard, edge scrolling, events such as `tiles`. [Members](grid.md#grid-members), [events](grid.md#events) |
| `createGridStage(host, grid, options?)` → undo | The default DOM renderer: one element per tile. [Stage](grid.md#creategridstage) |
| `resolveGridConfig` · `checkGridConfig` · `DEFAULT_GRID` | The `grid` config key. [Config](grid.md#config) |
| `resolveGrid` · `moveTile` · `resizeTile` · `placeTile` · `removeTile` · `firstFreeSpot` | Pure edits of a layout. [Pure geometry](grid.md#pure-geometry) |
| `fitSize` · `clampTile` · `tileBounds` · `maxHeightFor` · `maxWidthFor` | Allowed sizes. |
| `sanitizeGrid` | Reads an untrusted layout. [On the server](grid.md#on-the-server) |
| `gridMetrics` · `tileBox` · `cellAt` · `tileAtCell` · `snapOrigin` · `snapSize` | Cells and pixels. |
| `rowsToShow` · `usedRows` · `sameLayout` · `tilesOverlap` · `transposed` · `transposedRange` | Layout queries, portrait and landscape. |
| `positionRefusals` · `sizeRefusals` · `sizeLabel` · `edgeScrollSpeed` | Why a change is refused; labels; auto-scroll. |

Types: `Grid`, `GridOptions`, `GridMount`, `GridMountParts`, `GridEvents`, `GridEventType`, `GridTrack`, `GridCommit`,
`GridRefusal`, `GridHoldProgress`, `GridKind`, `GridSource`, `GridConfig`, `GridLimits`, `GridTile`, `CellSize`,
`SizeRange`, `TileBox`, `GridMetrics`, `RowsToShow`, `GridEdge`, `GridRefusalReason`, `PositionRefusal`, `SizeRefusal`,
`SanitizeGridOptions`, `GridStage`, `GridStageOptions`.

### `gesture-os/grid/vue`

[Guide](grid.md#vue)

| Export | |
|---|---|
| `provideGrid(options)` · `useGrid()` · `useGridTile(id, parts)` | The grid; one tile registered while it lives. |
| `gridKey` · `gridTilesKey` | Injection keys. |

Types: `ProvideGridOptions`, `UseGrid`, `UseGridTile`, `TileParts`.

## `gesture-os/drag`

Drag and drop of sources onto targets. [Guide](drag.md)

| Export | |
|---|---|
| `createDrag(root, options?)` → `Drag` | The DOM controller: ghost, refusals, edge scrolling, open on hover. [Options](drag.md#options), [object](drag.md#the-drag-object) |
| `createDragCore(options?)` → `DragCore` | The state machine without a DOM. [Testing the rule](drag.md#testing-the-rule) |
| `dragScrollDelta` · `ghostOrigin` | The numbers of scrolling and of the ghost. |

Types: `Drag`, `DragOptions`, `DragState`, `DragInfo`, `DragOverInfo`, `DragTargetInfo`, `DragAddInfo`,
`DragRemoveInfo`, `DragCancelInfo`, `DragHoldInfo`, `DragCore`, `DragCoreOptions`, `DragCoreEvent`, `DragCoreState`,
`DragPhase`, `DragCancelReason`, `Rect`, `ScrollBand` (deprecated).

## `gesture-os/pages`

A list of pages with a current one. [Guide](pages.md)

| Export | |
|---|---|
| `createPages(options?)` → `Pages` | Current page, idle return, track drag, live list. [`Pages`](pages.md#pages-1) |
| `attachPager(el, pages, options?)` → detach | Pointer drags move the track. [`attachPager`](pages.md#attachpagerel-pages-options) |
| `pageCommands(pages, commands, options?)` | `pages.next`, `pages.prev`, `pages.go`. [Commands](pages.md#commands-1) |
| `resolvePagesConfig` · `checkPagesConfig` · `DEFAULT_PAGES` | The `pages` config key. [Config](pages.md#config) |
| `PAGER_NO_DRAG` | What a pager never starts from. |

Types: `Pages`, `PagesOptions`, `PagesEvents`, `PagesEventType`, `PagesDrag`, `PagesApps`, `PageDef`, `PageWhy`,
`PagesConfig`, `PagerOptions`, `PageCommandsHost`, `PageCommandsOptions`.

### `gesture-os/pages/vue`

[Guide](pages.md#vue)

| Export | |
|---|---|
| `providePages(optionsOrPages)` · `usePages()` · `pagesKey` | The controller for a subtree, and its state as refs. |

Types: `UsePages`.

## `gesture-os/apps`

Applications on a screen. The core touches no DOM. [Guide](apps.md)

| Export | |
|---|---|
| `createApps(options?)` → `Apps` | Registry and lifecycle: open, suspend, embeds, claims, places. [`createApps`](apps.md#createappsoptions), [`Apps`](apps.md#apps-1), [events](apps.md#events) |
| `createAppStage(host, apps, options?)` → undo | One `div` per run. [The stage](apps.md#the-stage) |
| `elementBox(run, el)` | An element's box, for `createApps({ box })`. |
| `appCommands(apps, commands, options?)` | `app.open`, `app.home`, `app.switcher`… [`appCommands`](apps.md#appcommandsapps-commands-options) |
| `appView(apps, run)` | A run as a handoff view. [`appView`](apps.md#appviewapps-run) |
| `PROFILES` · `resolveProfile` · `checkProfile` | Screen profiles. [Profiles](apps.md#profiles) |
| `isAppId` · `APP_ID` · `MAX_THUMBNAIL` · `CAPTURE_TIMEOUT` | The shape of an id and two limits. |

Types: `Apps`, `AppsOptions`, `AppDefinition`, `AppInstance`, `AppContext`, `AppRun`, `AppEmbed`, `AppState`, `AppRole`,
`AppBox`, `AppSizes`, `AppsSnapshot`, `AppsEvents`, `AppsEventType`, `AppRefusal`, `ScreenProfile`, `ProfileName`,
`AppStageOptions`, `AppPlace`, `AppPlaceGrab`, `AppPlaceGrabOptions`, `AppPlacer`, `AppPatch`, `AppCommandsHost`,
`AppCommandsOptions`, `AppViewLike`, `AppLive`, `PlaceCanvasLike`, `PlaceChannelLike`.

### `gesture-os/apps/vue`

[Guide](apps.md#vue)

| Export | |
|---|---|
| `provideApps(optionsOrApps)` · `useApps()` | The controller for a subtree. |
| `provideAppRun(run)` · `useAppRun(hooks?)` · `useAppRunOrNull(hooks?)` | The run a component draws, and its lifecycle hooks. |
| `useAppPlace(zone)` | A zone that may leave the application's window. |
| `appsKey` · `appRunKey` | Injection keys. |

Types: `UseApps`, `UseAppRun`, `UseAppRunOptions`, `UseAppPlace`.

## `gesture-os/home`

A home screen as data: pages of tiles, application pages, backdrops. [Guide](home.md)

| Export | |
|---|---|
| `createHome(options)` → `Home` | The controller: document, pages, embeds, opened tile, the `change` event. [`Home`](home.md#home-1), [events](home.md#events) |
| `createHomeStage(host, home, options?)` → undo | The default DOM renderer. [The stage](home.md#the-stage) |
| `sanitizeHome(raw, rules)` · `sameHome(a, b)` | Read an untrusted document; compare two. [On the server](home.md#on-the-server) |
| `withTile` · `withoutTile` · `withPage` · `withoutPage` · `movedPage` · `movedTile` · `withOwnLandscape` · `withAutoLandscape` | Pure operations on the document. [Changing it](home.md#changing-the-document) |
| `landscapeLimits` · `landscapeOf` · `tilesInView` | [Portrait and landscape](home.md#portrait-and-landscape). |
| `homeCommands(home, commands, options?)` | `home.next`, `home.go`, `home.show`… [Commands](home.md#commands) |
| `MAX_HOME_PAGES` · `MAX_TILE_OPTIONS_BYTES` · `MAX_PAGE_DATA_BYTES` · `HOME_TILE_IDLE_MS` | Limits. |

Types: `Home`, `HomeOptions`, `HomeEvents`, `HomeEventType`, `HomeDoc`, `HomePage`, `HomeTile`, `HomeRules`,
`HomeKind`, `HomeCommandsOptions`, `HomeOpened`, `HomeOpenedWhy`, `HomeStage`, `HomeStageOptions`.

### `gesture-os/home/vue`

[Guide](home.md#vue)

| Export | |
|---|---|
| `provideHome(optionsOrHome)` · `useHome()` · `homeKey` | The controller for a subtree, and its state as refs. |

Types: `UseHome`.

## `gesture-os/space`

> **Experimental**: the API may change before 0.9.0.

Free pages: windows, zones and controls placed in pixels and anchored. [Guide](space.md)

| Export | |
|---|---|
| `createSpace(options?)` → `Space` | The controller, without a DOM: page, view, profile, grabs, holds from another screen. [Options](space.md#createspace-options), [members](space.md#members), [events](space.md#events) |
| `createSpaceStage(host, space, options?)` → undo | The default DOM renderer. [The stage](space.md#the-stage) |
| `sanitizeSpace` · `emptySpace` · `sameSpace` · `sanitizeInsets` | Read and compare a page. [The JSON](space.md#the-json-of-a-page) |
| `resolve` · `adapt` · `layoutOf` · `hasOwnLayout` · `anchorRect` · `nearestAnchor` · `separate` · `detachAt` · `magnet` · `spaceBudget` | Geometry and layouts. [Pure functions](space.md#pure-functions-and-exports) |
| `withElement` · `withoutElement` · `movedElement` · `resizedElement` · `raised` · `withMax` · `withPin` · `withOwnLayout` · `withAutoLayout` · `reordered` · `newWindow` | Pure operations on a page. |
| `sizesOf` · `clampWindowSize` · `parseAnchor` · `fallbackAnchor` · `closesLoop` | Helpers the operations use. |
| `SPACE_PROFILES` · `resolveSpaceProfile` · `checkSpaceProfile` · `spaceProfileFor` | Profiles. [Profiles](space.md#profiles) |
| `spaceKind` · `connectSpace` · `spaceTargetAt` · `connectSpaceField` | A free page in the home, and pointer fields. [Home and field](space.md#home-and-pointer-field) |
| `connectSpaceLive` | Live moves between screens. [Live channel](space.md#live-channel) |
| `spaceWindowView` · `SPACE_WINDOW_KIND` · `connectSpaceHandoff` | Send a window to another screen. [Sending a window](space.md#sending-a-window) |
| `MAX_SPACE_ELEMENTS` · `MAX_SPACE_ELEMENTS_LIMIT` · `MAX_SPACE_BYTES` · `MAX_SPACE_LAYOUTS` · `MAX_SPACE_OPTIONS_BYTES` · `MAX_SPACE_SIZE` · `MAX_SPACE_COORD` · `MIN_INSET_ZONE` | Limits. |

Types: `Space`, `SpaceOptions`, `SpaceEvents`, `SpaceEventType`, `SpacePage`, `SpaceElement`, `SpaceWindow`,
`SpaceZone`, `SpaceControl`, `SpaceWindowContent`, `SpaceAnchor`, `SpaceCorner`, `SpaceSide`, `SpaceAlign`,
`SpaceEdge`, `SpaceLayer`, `SpaceProfile`, `SpaceSizes`, `SpaceRules`, `SpaceInsets`, `SpacePlaced`, `SpaceResolved`,
`SpaceMagnet`, `SpaceBudget`, `SpaceGrab`, `SpaceGrabState`, `SpaceGrabEnd`, `SpaceHit`, `SpaceMount`,
`SpaceRefusal`, `SpaceCommitReason`, `SpaceEditOptions`, `SpaceHold`, `SpaceHoldState`, `SpaceStageOptions`,
`SpaceLiveOptions`, `SpaceFieldTarget`, `SpaceWindowViewOptions`, `SpaceWindowViewLike`, `SpaceHandoffOptions`,
`SpatialLike`.

## `gesture-os/layout`

Menus as data: docks, rails, strips, launchers, sheets. [Guide](layout.md)

| Export | |
|---|---|
| `createLayout(host, spec, options?)` → `Layout` | The core plus DOM measures, narrow flag, item gestures, zones that leave. [Creating](layout.md#creating-a-layout), [DOM members](layout.md#layout-dom-adds) |
| `createLayoutCore(spec, options?)` → `LayoutCore` | Without a DOM. [`LayoutCore`](layout.md#layoutcore) |
| `checkLayout` · `parseLayout` · `LayoutError` | Check or read a spec. [Checking](layout.md#checking-a-layout) |
| `layoutKeepOut(() => layout)` | `keepOut` for `createPanels`. [Panels](layout.md#panels-and-keepout) |
| `layoutCommands(layout, commands)` | The `layout:*` navigation commands. [Navigation](layout.md#commands-keys-navigation) |
| `layout.menu.open({ item, zone?, anchor? })` · `MenuView.item` / `zone` / `anchor` / `icon` · `MenuSpec.icon` | The menu of a `menu` item placed in a zone, and the `menubar` zone kind. [Menu bars and menu buttons](layout-menus.md) |
| `layout.item(id)` | The `ItemView` of any item, placed or not. [`LayoutCore`](layout.md#layoutcore) |
| `layout.addItem` · `removeItem` · `zoneOf` · `canPlace` · `ZoneSpec.accepts` · `ZoneView.accepts` | Pin items into zones the user fills. [Arrangement](layout-arrange.md) |
| `layout.addMark` · `moveMark` · `removeMark` · `canPlaceMark` · `SPACER` · `MAX_ZONE_MARKS` | Separators and spacers people place in a zone. [Arrangement](layout-arrange.md#separators-and-spacers) |
| `layout.items()` · `setItems` · `cleanItems` · `subscribeItems` · `label` | The user's moves alone, and a label in the layout's language. [Arrangement](layout-arrange.md) |
| `createArrangements(layout, options?)` → `Arrangements` · `LayoutSpec.arrangements` | Named arrangements, with presets written in the layout. [Named arrangements](layout-arrange.md#named-arrangements) |
| `ItemSpec.short` · `ItemView.short` · `EmitInput.anchor` | A shorter name for narrow buttons; the rectangle a menu hangs from. [Items](layout.md#items) |
| `layout.bindings()` | The keys of the shown items, and of the options of their menus. [Keys](layout.md#commands-keys-navigation) |
| `formatKey(key, options?)` · `placedIds(spec)` · `targetOfEvent(native)` · `isPlural(value)` | Shortcut labels, context-menu targets, plural labels. [Context menus](layout.md#context-menus) |
| `LAYOUT_BINDINGS` · `LAYOUT_NAV_BINDINGS` · `LAYOUT_KEY_BINDINGS` | Default navigation bindings. |
| `zoneKindOf` · `zoneItemsOf` · `idsOf` · `idProblem` · `conditionProblem` · `canonicalKey` · `isDetentLargestOf` | Spec helpers. [Helpers and constants](layout.md#spec-helpers-and-constants) |
| `ZONE_KINDS` · `SIDES` · `ITEM_TYPES` · `ITEM_TINTS` · `ZONE_FITS` · `FIT_KINDS` · `ZONE_PLACES` · `PLACE_KINDS` · `WINDOW_KINDS` · `ACCEPT_KINDS` · `DEFAULT_SIDE` · `DEFAULT_KEEP_OUT` · `DEFAULT_INSETS` · `DEFAULT_NARROW` · `DEFAULT_DETENT_MAX` · `MAX_DETENTS` · `FIT_SPARE` · `SEPARATOR` · `ZONE_TOGGLE` · `NO_INSETS` · `ID_PATTERN` · `ICON_PATTERN` · `POINTER_GESTURES` · `WINDOW_GESTURES` · `DETENT_FIELDS` | Allowed values, defaults and patterns. |

Types: `Layout`, `LayoutOptions`, `HostSize`, `LayoutCore`, `LayoutCoreOptions`, `LayoutSpec`, `ZoneSpec`, `ZoneNarrow`,
`ZoneFit`, `ZonePlace`, `LayoutPlace`, `ItemSpec`, `ItemRef`, `ItemType`, `ItemTint`, `ZoneKind`, `Side`, `LayoutText`,
`LayoutLabel`, `LayoutPlural`, `Condition`, `Detent`, `DetentLargestOf`, `LayoutView`, `ZoneView`, `ItemView`,
`EntryView`, `LayoutEvent`, `LayoutGesture`, `LayoutPhase`, `LayoutHandler`, `LayoutHandlerOptions`, `EmitInput`,
`LayoutPanels`, `LayoutSnapshot`, `Insets`, `ObstacleOptions`, `FitMetrics`, `LayoutCheck`, `CheckLayoutOptions`,
`LayoutNavigation`, `LayoutMenu`, `MenuView`, `MenuSpec`, `MenuEntry`, `MenuTarget`, `MenuOpenInput`, `MenuProvider`,
`MenuProviderEntry`, `Arrangement`, `Arrangements`, `ArrangementsState`, `ArrangementsOptions`, `ArrangementPreset`.

### `gesture-os/layout/vue`

[Guide](layout.md#vue)

| Export | |
|---|---|
| `provideLayout(layout)` · `useLayout()` · `watchLayoutState(source, layout?)` | The layout and its view; refresh when the app state changes. |
| `useLayoutMenu()` | The open context menu. |
| `useArrangements(arrangements)` | The state of named arrangements as a ref. |
| `useLayoutZone` · `useLayoutItem` · `useLayoutObstacle` · `useLayoutPlace` | Register elements while they live. |
| `layoutKey` | The injection key. |

Types: `UseLayout`, `UseLayoutPlace`.

## `gesture-os/hands`

Hand landmarks in, named gestures out. [Guide](hands.md)

| Export | |
|---|---|
| `createHands(options?)` → `Hands` | Poses, roles, recognizers, events with one taker. [`createHands`](hands.md#createhandsoptions), [events](hands.md#events) |
| `bindHands(hands, commands, options?)` · `handMeasures(event, sums)` | Hand events as command triggers. [Bindings](hands.md#bindings-hands-as-triggers) |
| `createCameraSource` · `createMjpegSource` · `createNetworkSource` | Where the frames come from. [Sources](hands.md#sources) |
| `createMediaPipeDetector` · `GOOGLE_MODELS` | MediaPipe, loaded at the first start, and Google's hosted files. |
| `resolveHandsConfig` · `checkHandsConfig` · `defaultHandsConfig` · `DEFAULT_HANDS` · `DEFAULT_POSES` · `DEFAULT_HOLDS` · `DEFAULT_VIEW` · `DEFAULT_WALL` · `DEFAULT_MEDIAPIPE` | The `hands` config key. [Config keys](hands.md#config-keys) |

The rest is for a custom source, a relay or your own recognizer ([other exports](hands.md#other-exports)).

| Export | |
|---|---|
| `classifyPose` · `fingerRatios` · `indexOut` · `poseOfCategory` | Read a pose from 21 points. |
| `summarizeHand` · `summarizeFrame` · `sampleOf` · `noHand` · `mainHand` · `parseHandSample` | Frames to samples. |
| `normalizeFrame` · `frameOf` · `MAX_HANDS` | Re-read or build a frame. |
| `createRoles` · `createHandBus` · `ANY` | The dominant and off hand; the event bus (`*` catches all). |
| `createWallReader` · `createViewReader` · `readHand` · `pinches` · `boost` · `oneEuro` | The recognizers' readers and filters. |
| `parsePhoneHands` · `frameFromPhone` · `createPhoneHandReader` · `keepsHand` · `parseHandRange` · `DEFAULT_HAND_RANGE` · `PHONE_ASPECT` · `MIN_POINT_CONFIDENCE` | Points sent by an iPhone. |
| `createMjpegParser` · `partHead` · `MJPEG_TYPE` · `BOUNDARY` · `MAX_FRAME` | MJPEG parsing and re-serving. |
| `createSourceBase` · `swapSide` | What every source shares; MediaPipe's mirrored handedness. |

Types: `Hands`, `HandsOptions`, `RecognizerName`, `ViewUse`, `WallUse`, `FinderUse`, `RolePose`, `FinderState`,
`ViewState`, `HandsConfig`, `PoseConfig`, `HoldConfig`, `ViewConfig`, `WallConfig`, `MediaPipeConfig`, `HandFrame`,
`Hand`, `Landmark`, `Handedness`, `Role`, `HandRole`, `Dominant`, `HandPose`, `HandSummary`, `HandPoint`, `HandSample`,
`HandEvent`, `HandHandler`, `HandHandlerOptions`, `HandTrigger`, `HandEventOf`, `HandEventHandler`, `HandEventMap`,
`HandGestures`, `BothHandsGestures`, `NoDetail`, `PoseDetail`, `FlickDetail`, `CountDetail`, `ViewDragDetail`,
`WallDragDetail`, `DragMoveDetail`, `DragEndDetail`, `GrabDetail`, `SpreadDetail`, `ZoomDetail`, `DialDetail`,
`HandBus`, `HandSource`, `SourceStatus`, `SourceErrorCode`, `NetworkSource`, `NetworkSourceOptions`,
`CameraSourceOptions`, `CameraEnv`, `VideoLike`, `StreamLike`, `MjpegSourceOptions`, `MjpegEnv`, `ImageLike`,
`Detector`, `DetectedHand`, `MediaPipeDetector`, `MediaPipeDetectorOptions`, `TasksVision`, `BindHandsOptions`,
`HandRange`, `PhoneHand`, `PhoneHands`, `Roles`, `RolesOptions`, `PoseRead`, `ViewReaderOptions`, `ViewHandMeta`,
`ViewActor`, `Pt`, `GestureMode`, `GestureCmd`, `HandView`, `GestureStatus`, `AimPose`, `HoldKind`, `WallGesture`,
`HandDrag`, `GestureState`, `GestureContext`.

## `gesture-os/view`

Camera navigation for 3D views and flat plans. [Guide](view.md)

| Export | |
|---|---|
| `createViewNav(el, camera, options?)` → `ViewNav` | Rotate, pan, pinch, wheel and trackpad for a 3D view. [`createViewNav`](view.md#createviewnavelement-camera-options) |
| `createPlaneNav(el, plane, options?)` → `PlaneNav` | Pan and zoom for a flat plan. [`createPlaneNav`](view.md#createplanenavelement--get-set--options) |
| `resolveViewConfig` · `checkViewConfig` · `DEFAULT_VIEW` | The `view` config key. [Config keys](view.md#config-keys) |
| `add` · `sub` · `scale` · `dot` · `cross` · `length` · `normalize` · `rotateAbout` | Vectors on `[x, y, z]`. [Geometry](view.md#geometry-functions) |
| `orbit` · `polarOf` · `zoomAbout` · `panToKeep` · `axisTarget` · `rayAtDepth` · `yawAbout` · `planeHit` · `pickPlane` · `facingPlane` · `twoFingerPose` · `similarity` · `bubbleOf` · `pivotInBubble` | Camera geometry. |
| `DEFAULT_PIN` | Tunables of the two-finger gesture. |

Types: `V3`, `ViewPose`, `Plane`, `PlaneKind`, `Bubble`, `BoxLike`, `PinOptions`, `Similarity`, `ViewConfig`,
`DragAction`, `PadScroll`, `TwoFingers`, `ViewCamera`, `ViewNav`, `ViewNavOptions`, `NavKind`, `NavAction`,
`NavStart`, `PlaneView`, `PlaneCamera`, `PlaneNav`, `PlaneNavOptions`, `PlaneNavKind`, `PlaneStart`.

## `gesture-os/transport`

The link between screens that every protocol of the library uses. [Guide](relay.md#transports)

| Export | |
|---|---|
| `createMemoryHub(options?)` → `MemoryHub` | In-process link for tests and simulations. [Two screens in one process](testing.md#two-screens-in-one-process) |
| `broadcastTransport(options)` | The tabs and windows of one browser. |
| `relayTransport(url, options?)` → `RelayTransport` | The client of a relay, with bridges. [The relay](relay.md#the-relay), [bridges](relay.md#bridges) |
| `socketTransport(url, options?)` · `createSocketHub(options?)` | A WebSocket client and the hub it connects to; no accounts. [Socket link](relay.md#socket-link) |
| `SOCKET_CLOSE` · `SOCKET_PROTOCOL` · `SOCKET_DEFAULT_ROOM` · `SOCKET_MAX_ROOM` · `SOCKET_MAX_NAME` · `SOCKET_MAX_META` · `SOCKET_WRAP` · `SOCKET_RETRY_MS` · `isSocketRoom` | The socket link's constants. |
| `directTransport(base, options?)` → `DirectTransport` | WebRTC data channels, introduced through `base`. [Direct path](relay.md#direct-path) |
| `createTransportBase(options?)` | For a transport of your own. [Your own transport](relay.md#your-own-transport) |
| `cleanRecipients` · `MAX_RECIPIENTS` | The list behind an array `to`. [Sending to several](relay.md#sending-to-several-chosen-peers) |
| `isEnvelope` · `isPeer` · `isUserLabel` · `newPeerId` | Re-read what comes from a network; ids. |
| `normalizeBridgeCode` · `BRIDGE_CODE_ALPHABET` · `BRIDGE_CODE_LENGTH` | Bridge codes. |
| `CHANNEL_HANDOFF` · `CHANNEL_PRESENCE` · `CHANNEL_SIGNAL` · `APP_CHANNEL_PREFIX` · `DEFAULT_MAX_BYTES` · `MAX_USER` | Channel names and limits. |

Types: `Transport`, `TransportStatus`, `Peer`, `PeerKind`, `Envelope`, `Outgoing`, `WireEnvelope`, `TransportBase`,
`TransportBaseOptions`, `MemoryHub`, `MemoryHubOptions`, `MemoryJoin`, `BroadcastTransportOptions`,
`BroadcastChannelLike`, `BroadcastChannelCtor`, `RelayTransport`, `RelayTransportOptions`, `RelayBridge`, `BridgeAsk`,
`BridgeIncoming`, `BridgeClientEvent`, `BridgeReason`, `EventSourceLike`, `EventSourceCtor`, `SocketTransportOptions`,
`SocketHub`, `SocketHubOptions`, `SocketLike`, `DirectTransport`, `DirectTransportOptions`, `Route`,
`RTCDataChannelLike`, `RTCPeerConnectionLike`, `RTCPeerConnectionCtor`.

## `gesture-os/handoff`

Move or copy a view to another screen. Re-exports everything of [`gesture-os/transport`](#gesture-ostransport).
[Guide](handoff.md)

| Export | |
|---|---|
| `createHandoff(options)` → `Handoff` | Register views, list targets, send or copy. [`createHandoff`](handoff.md#createhandoffoptions) |
| `createNotes(options)` → `Notes` · `NOTE_KIND` · `NOTE_LIMITS` | Notes that travel between screens. [Notes](handoff.md#notes) |
| `createHandoffSpatial(options)` → `HandoffSpatial` | The shared plan, aiming, preview, release, pairing. [Placing devices](handoff.md#placing-devices-and-dragging-to-an-edge) |
| `trackHandoffSpatial` · `watchEdgeEntries` · `pairPlacement` | Attributes for a renderer; a pointer coming in; the geometry of a pairing. [Pairing](handoff.md#pairing-by-dragging-across) |
| `windowPlacement` · `trackWindowPlacement` | [Windows of one computer](handoff.md#windows-of-one-computer). |
| `createCursorCrossing` → `CursorCrossing` · `attachCursorCrossing` · `CHANNEL_CURSOR` | Experimental: the mouse acting on the screen across an edge. [Cursor crossing](handoff.md#cursor-crossing-experimental) |
| `place` · `unplace` · `neighbours` · `neighbourAt` · `snap` · `approxSizeMm` · `readArrangement` · `isArrangement` · `emptyArrangement` · `opposite` | The pure plan in millimetres. [Helpers](handoff.md#the-plan-and-dom-helpers) |
| `bridgeLink` · `readBridgeCode` | The link of a QR code, and the reader of a scanned or typed code. |
| `MAX_SCREENS` · `MAX_SCREEN_MM` · `validMm` · `MAX_PREVIEW_IMAGE` | Limits. |

Types: `Handoff`, `HandoffOptions`, `HandoffView`, `HandoffState`, `HandoffMode`, `HandoffEvents`, `HandoffPart`,
`Part`, `Via`, `SerializeContext`, `HydrateContext`, `IncomingOffer`, `Target`, `TransferResult`, `TransferEvent`,
`TransferPhase`, `FailReason`, `Arrangement`, `PlacedScreen`, `Neighbour`, `NeighbourOptions`, `Edge`,
`HandoffSpatial`, `SpatialOptions`, `SpatialEvents`, `SpatialNeighbour`, `ArrangementStore`, `Aim`, `Incoming`,
`DropEvent`, `ScreenInfo`, `PairingProposal`, `PairingEvent`, `PairParty`, `PairSide`, `PairPlacement`,
`TrackedElement`, `EdgeWatchTarget`, `EdgeWatchOptions`, `WindowLike`, `WindowPlacementOptions`, `TrackWindowOptions`,
`Notes`, `NotesOptions`, `NotesStore`, `NotesEvents`, `Note`, `NoteStroke`, `NoteSendResult`, `NoteRefusal`,
`CursorCrossing`, `CrossingOptions`, `CrossingState`, `CrossingEvents`, `CrossingEdge`, `CrossingAway`,
`CrossingGuest`, `CrossingEnd`, `GuestLeave`, `GuestEvent`, `AttachCrossingOptions`, `CrossingBinding`.

## `gesture-os/presence`

Several people on one view. Re-exports everything of [`gesture-os/transport`](#gesture-ostransport).
[Guide](presence.md)

| Export | |
|---|---|
| `createPresence(options)` → `Presence` | Participants, cursors, roles, views, follow, operations. [`createPresence`](presence.md#createpresenceoptions) |
| `createShared(options)` → `Shared` · `SHARED_LIMITS` · `canWriteKey` | A replicated document. [Shared document](presence.md#shared-document) |
| `createCursorChat` · `CHAT_LIMITS` · `cleanChatText` | A message next to each pointer. [Cursor chat](presence.md#cursor-chat) |
| `createPings` · `PING_LIMITS` · `readPingPoint` · `readPingView` | A point marked for everyone. [Pings](presence.md#pings) |
| `createPlaces` → `Places` · `attachCanvas` · `spaceWithin` · `PLACE_LIMITS` | Who shows which page, application or canvas. [Places](presence.md#places) |
| `createSimulation(options)` → `Simulation` | Scripted participants. [Simulation](presence.md#simulation) |
| `ROLES` · `PRESENCE_LIMITS` · `canOp` · `canSetting` | Roles and what they may do. [Roles](presence.md#roles) |
| `peerColor` · `isCssColor` | A colour per peer; whether a string from the network is safe as a CSS colour. |

Types: `Presence`, `PresenceOptions`, `PresenceEvents`, `Participant`, `Cursor`, `Role`, `ExtensionMessage`,
`PresenceExtension`, `Shared`, `SharedOptions`, `SharedEvents`, `SharedChange`, `SharedSnapshot`, `Simulation`,
`SimulationOptions`, `SimParticipant`, `SimStep`, `SimAction`, `Places`, `PlacesOptions`, `Place`, `PlaceCanvas`,
`PlaceChannel`, `PlacePages`, `PlaceApps`, `CanvasLike`, `AttachCanvasOptions`, `CursorChat`, `ChatOptions`,
`ChatEvents`, `ChatMessage`, `Pings`, `PingOptions`, `PingEvents`, `Ping`, `PingPoint`.

## `gesture-os/relay`

The server side (Node), never imported by a page. [Guide](relay.md#server)

| Export | |
|---|---|
| `createRelay(options)` → `Relay` | The HTTP relay, as a middleware. [The relay](relay.md#the-relay) |
| `createRelayCore(options?)` → `RelayCore` | The same logic without HTTP. |
| `normalizeAddress(raw)` | The address that grouping of nearby screens uses. [Nearby](relay.md#nearby) |
| `cleanUser` · `isValidName` · `isValidMeta` · `MAX_NAME` · `MAX_META_BYTES` | What the relay accepts. |

Types: `Relay`, `RelayOptions`, `Who`, `RelayCore`, `RelayCoreOptions`, `RelayWho`, `RelaySink`, `Connection`,
`BridgeApi`, `BridgeEvent`, `BridgeFailure`, `BridgeOptions`, `BridgeRequest`, `SendFailure`, `SendResult`.

## `gesture-os/server`

What a server imports (Node); a page imports [`gesture-os/transport`](#gesture-ostransport). [Guide](relay.md#server)

| Export | |
|---|---|
| Everything of [`gesture-os/relay`](#gesture-osrelay) | The relay and its types. |
| `createSocketHub` · `SOCKET_CLOSE` · `SOCKET_PROTOCOL` | The socket hub. [Socket link](relay.md#socket-link) |

Types of the hub: `SocketHub`, `SocketHubOptions`, `SocketLike`.

---

<div align="center">

[← Testing](testing.md) &nbsp;·&nbsp; [Docs home](README.md)

</div>
