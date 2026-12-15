<div align="center">

<img src="media/brand/icons/api.svg" width="72" alt="" />

# API reference

**Every export of gesture-os 0.5.4, by entry point, with a link to the guide that explains it.**

[`gesture-os`](#gesture-os) · [`/vite`](#gesture-osvite) · [`/virtual`](#gesture-osvirtual) · [`/panels`](#gesture-ospanels) · [`/grid`](#gesture-osgrid) · [`/layout`](#gesture-oslayout) · [`/hands`](#gesture-oshands) · [Conventions](#conventions)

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
| `createGestures(options?)` | function → `Gestures` | One press, many readings (`tap`, `hold`, `holdDrag`, `drag`, `doubleTap`, `multiTap`, `holdProgress`…), one taker each. |
| `attach(el, gestures, options?)` | function → detach | Wires an element's pointer, key and blur events to a `Gestures`. |
| `insideOf(el, pad?)` | function | An `inside` test for a press, read live from the element's box. |
| `DEFAULT_PRESS` | const | Press timings and tolerances (`tapPx` 5, `holdMs` 300, `doubleMs` 320…). |
| `tolerance(kind, cfg)` · `holdTolerance(kind, cfg)` | function | Movement tolerances, per pointer kind. |
| `pressDown` · `pressMove` · `pressTick` · `pressUp` · `pressCancel` · `isDouble` · `nextDeadline` | function | The pure press state machine, for your own adapters. |

Types: `Gestures`, `GesturesOptions`, `PointerInput`, `MoveInput`, `CancelReason`, `GestureType`, `GestureEvent`,
`Handler`, `HandlerOptions`, `HandlerResult`, `PressOverrides`, `PressConfig`, `PointerKind`, `Button`, `Mods`,
`AttachOptions`, `Press`, `Phase`, `Out`.

### Virtual pointer · [guide](virtual-pointer.md)

| Export | Kind | |
|---|---|---|
| `createVirtualPointer(gestures, options?)` | function → `VirtualPointer` | A pointer driven by code: a character, a gamepad, a hand, gaze. |

Types: `VirtualPointer`, `VirtualPointerOptions`.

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

Types: `Marquee`, `Box`.

### Commands and bindings · [guide](commands.md)

| Export | Kind | |
|---|---|---|
| `createCommands(options?)` | function → `Commands` | Named commands, triggers from every source, values, continuous commands, help tables. |
| `attachKeys(target, commands, options?)` | function → detach | Turns `keydown` into `key:` triggers (`Mod` = ⌘ or Ctrl). |
| `resolveBindings(...layers)` | function → `Bindings` | Defaults < app file < user settings; `null` or `[]` unbinds. |
| `checkBindings(layer)` | function → `string[]` | Warnings about a bindings layer. |
| `parseTrigger(text)` · `normalizeTrigger(text)` · `normalizeKey(key)` | function | Read and spell triggers canonically (`key:Mod+Shift+Z`). |
| `evalWhen(when, state)` | function | Evaluates a `when` condition (`name`, `!name`, `name:value`, lists). |
| `DEFAULT_BINDINGS` · `RESERVED_ORIGINS` | const | The default bindings; the ten origins the core owns (`mouse`, `touch`…`touch5`, `key`, `hand`, `offhand`, `hands`). |

Types: `Commands`, `CommandsOptions`, `CommandHandler`, `CommandOptions`, `CommandEvent`, `CommandSource`,
`ContinuousCommand`, `TriggerInput`, `ValueDef`, `ValueEvent`, `ValueGrab`, `Bindings`, `BindingsLayer`, `BindingEntry`,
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
| `activePanel(panels)` | function | The visible panel on top. |
| `resolvePanelsConfig(...layers)` · `checkPanelsConfig(layer)` · `DEFAULT_PANELS` | config | Reads `layer.panels`. |
| `mergeLayouts(existing, incoming, options?)` · `sanitizeLayouts(raw, bounds?)` · `sanitizeLayout(raw, bounds?)` | function | Server side: merge panel by panel, validate strictly. |
| `isValidPanelId` · `isValidScope` · `PANEL_ID_PATTERN` · `SCOPE_PATTERN` · `MAX_PANELS_PER_SCOPE` | validation | Ids and scopes a server accepts (64 panels per scope). |
| `arrangePanels(requests, host, options?)` | function | Automatic placement with no overlap and keep-out zones. |
| `clampPosition` · `anchoredPosition` · `snapToEdges` | function | Geometry. |
| `markObstacle(el, options?)` | function → unmark | An element no panel covers, for every controller ([Obstacles](panels.md#obstacles)). Per controller: `panels.setObstacle` / `trackObstacle`. |
| `avoidZones` · `snapToObstacles` · `obstacleBounds` · `coveredArea` | function | Obstacle geometry. |
| `clampWidth` · `clampHeight` · `clampOpacity` · `defaultLayout` · `pickLayout` · `sameLayout` | function | Layout values. |
| `contentMinWidth(root, options?)` | function | The narrowest width at which nothing overflows. |

Types: `Panels`, `Panel`, `PanelsOptions`, `PanelMount`, `PanelMountParts`, `UnmountOptions`, `PanelsCore`, `PanelCore`,
`PanelsCoreOptions`, `PanelDef`, `PanelState`, `PanelStatus`, `PanelLayout`, `StoredLayouts`, `LayoutBounds`,
`PanelStore`, `StoreResult`, `SaveOutcome`, `LocalStorageStoreOptions`, `LayeredStoreOptions`, `PanelRefusal`,
`PanelRefusalKind`, `PanelRefusalReason`, `PanelRefusalSource`, `PanelEdge`, `PanelCanGrow`, `StepOptions`,
`ResizeOptions`, `PanelEventType`, `PanelsEvents`, `PanelsEventType`, `PanelsConfig`, `PanelCommandsTarget`,
`PanelCommandsOptions`, `ContentMinWidthOptions`, `Box`, `Point`, `Rect`, `Anchor`, `AnchoredDefault`, `ArrangeRequest`,
`ArrangeOptions`, `PanelObstacleOptions`, `ObstacleZone`, `ObstacleSnap`.

### `gesture-os/panels/vue`

| Export | |
|---|---|
| `providePanels(options?)` | Creates the controller for the subtree (in an **ancestor** of the panels). |
| `usePanels()` · `usePanel(def, parts)` | The controller (in a child); one panel mounted while the component lives. |
| `usePanelObstacle(elRef, options?)` · `vPanelObstacle` | Marks an element as an obstacle (`markObstacle`) while it lives; `false` turns it off. |
| `panelsKey` | The injection key. |

[Guide](panels.md#vue)

## `gesture-os/grid`

A grid of tiles: move, resize, push the others down, drop from a tray. [Guide](grid.md)

| Export | Kind | |
|---|---|---|
| `createGrid(options)` | function → `Grid` | The headless controller: pointer, keyboard, edge scrolling, events. |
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
`SanitizeGridOptions`.

### `gesture-os/grid/vue`

| Export | |
|---|---|
| `provideGrid(options)` | Creates the grid for the subtree. |
| `useGrid()` · `useGridTile(id, parts)` | The grid; one tile registered while it lives. |
| `gridKey` · `gridTilesKey` | Injection keys. |

[Guide](grid.md#vue)

## `gesture-os/layout`

Docks, rails, strips, launchers, sheets, described in JSON. [Guide](layout.md)

| Export | Kind | |
|---|---|---|
| `createLayout(host, spec, options?)` | function → `Layout` | The core plus DOM measures, the narrow flag and item gestures. |
| `createLayoutCore(spec, options?)` | function → `LayoutCore` | No DOM: what to show, emit order, navigation, room, insets. |
| `checkLayout(json, { bindings })` · `parseLayout(json)` · `LayoutError` | spec | Check without throwing; normalize or throw every error. |
| `layoutKeepOut(() => layout)` | function | `keepOut` for `createPanels`, whatever is created first. |
| `layoutCommands(layout, commands)` | function → unregister | The six `layout:*` navigation commands. |
| `LAYOUT_BINDINGS` · `LAYOUT_NAV_BINDINGS` · `LAYOUT_KEY_BINDINGS` | const | Default navigation bindings (hands, keys, both). |
| `zoneKindOf` · `zoneItemsOf` · `idsOf` · `idProblem` · `conditionProblem` · `canonicalKey` · `isDetentLargestOf` | function | Spec helpers. |
| `ZONE_KINDS` · `SIDES` · `ITEM_TYPES` · `ITEM_TINTS` · `ZONE_FITS` · `FIT_KINDS` · `WINDOW_KINDS` | const | Allowed values. |
| `DEFAULT_SIDE` · `DEFAULT_KEEP_OUT` · `DEFAULT_INSETS` · `DEFAULT_NARROW` · `DEFAULT_DETENT_MAX` · `MAX_DETENTS` · `FIT_SPARE` | const | Defaults. |
| `SEPARATOR` · `ZONE_TOGGLE` · `NO_INSETS` · `ID_PATTERN` · `ICON_PATTERN` · `POINTER_GESTURES` · `WINDOW_GESTURES` · `DETENT_FIELDS` | const | Markers and patterns. |

Types: `Layout`, `LayoutOptions`, `HostSize`, `LayoutCore`, `LayoutCoreOptions`, `LayoutSpec`, `ZoneSpec`, `ZoneNarrow`,
`ZoneFit`, `ItemSpec`, `ItemRef`, `ItemType`, `ItemTint`, `ZoneKind`, `Side`, `LayoutText`, `Condition`, `Detent`,
`DetentLargestOf`, `LayoutView`, `ZoneView`, `ItemView`, `EntryView`, `LayoutEvent`, `LayoutGesture`, `LayoutHandler`,
`LayoutHandlerOptions`, `EmitInput`, `LayoutPanels`, `LayoutSnapshot`, `Insets`, `ObstacleOptions`, `FitMetrics`,
`LayoutCheck`, `CheckLayoutOptions`, `LayoutNavigation`.

### `gesture-os/layout/vue`

| Export | |
|---|---|
| `provideLayout(layout)` · `useLayout()` | Provide a layout; read it and its view (a shallow ref). |
| `watchLayoutState(source, layout?)` | Calls `refresh()` when the app state changes. |
| `useLayoutZone(zone, elRef)` · `useLayoutItem(item, elRef, zone?)` · `useLayoutObstacle(id, elRef, options?)` | Register elements while they live. |
| `layoutKey` | The injection key. |

[Guide](layout.md#vue)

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
`HandEvent`, `HandHandler`, `HandHandlerOptions`, `HandBus`, `HandSource`, `SourceStatus`, `SourceErrorCode`,
`NetworkSource`, `NetworkSourceOptions`, `CameraSourceOptions`, `CameraEnv`, `VideoLike`, `StreamLike`,
`MjpegSourceOptions`, `MjpegEnv`, `ImageLike`, `Detector`, `DetectedHand`, `MediaPipeDetector`,
`MediaPipeDetectorOptions`, `TasksVision`, `BindHandsOptions`, `HandRange`, `PhoneHand`, `PhoneHands`, `Roles`,
`RolesOptions`, `PoseRead`, `ViewReaderOptions`, `ViewHandMeta`, `ViewActor`, `Pt`, `GestureMode`, `GestureCmd`,
`HandView`, `GestureStatus`, `AimPose`, `HoldKind`, `WallGesture`, `HandDrag`, `GestureState`, `GestureContext`.

---

<div align="center">

[← Testing](testing.md) &nbsp;·&nbsp; [Docs home](README.md)

</div>
