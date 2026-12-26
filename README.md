<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/brand/banner-dark.svg" />
  <source media="(prefers-color-scheme: light)" srcset="docs/media/brand/banner-light.svg" />
  <img src="docs/media/brand/banner-dark.svg" width="100%" alt="GestureOS: one press, three actions" />
</picture>

**Tap, long press and hold-and-drag from a single pointer, with one clear owner per gesture.**<br/>
Mouse, touch, pen, a gamepad, a game character or bare hands: the same handlers.

<!-- Ko-fi: replace YOUR_KOFI_ID with your Ko-fi page name here, in the Support section below and in .github/FUNDING.yml. -->

[![npm](https://img.shields.io/npm/v/gesture-os?color=A78BFA&label=npm)](https://www.npmjs.com/package/gesture-os)
[![MIT](https://img.shields.io/badge/license-MIT-60A5FA.svg)](LICENSE)
![zero dependencies](https://img.shields.io/badge/dependencies-0-2DD4BF.svg)
![TypeScript](https://img.shields.io/badge/TypeScript-ESM-3178C6.svg)
![framework free](https://img.shields.io/badge/framework-none-94A3B8.svg)
[![Ko-fi](https://img.shields.io/badge/Ko--fi-support-FF5E5B.svg)](https://ko-fi.com/YOUR_KOFI_ID)

[**Documentation**](docs/README.md) · [Getting started](docs/getting-started.md) · [API reference](docs/api.md) · [Examples](#used-in) · [Support](#support)

[![GestureOS demo](docs/media/demo.gif)](docs/media/demo.mp4)

<sub>Real apps, real gestures. [Watch the full video](docs/media/demo.mp4).</sub>

</div>

---

Every interactive canvas ends up re-implementing the same fragile code: a `pointerdown` listener, a long-press timer,
a "did it move too far?" check, a different tolerance for fingers, a right-click menu that also has to work on a
tablet, and three features fighting over the same drag. **GestureOS** turns raw input into a small set of
well-defined gestures and lets your handlers decide, in priority order, who takes each one.

```ts
gestures.on('hold', (e) => openMenu(e.x, e.y) || true, { id: 'menu', label: 'Context menu' })
```

## Why

- **One press, three actions.** A press becomes a `tap`, a `hold` or a `holdDrag` (plus a plain `drag`), with the same
  thresholds everywhere in your app.
- **A single taker.** Handlers are asked by priority; the first one that returns `true` owns the gesture. No more
  `stopPropagation` wars between selection, camera and tools.
- **Mouse, touch and pen alike.** Larger tolerance for fingers, two-finger tap as right click, Ctrl+click on macOS,
  Escape and window blur cancel cleanly (drags get `cancelled: true` so you can undo).
- **Progress ring for free.** `holdProgress` streams `0..1` while a hold is pending, no local timer.
- **Not only a mouse.** A virtual pointer feeds the same events from a game character, a gamepad, a hand or the eyes.
- **Bindings as data.** Name an action once, then bind it to a mouse gesture, a finger, a key or a hand pose in JSON,
  and let users rebind it.
- **Self-documenting.** Handlers carry an `id` and a `label`; `describe()` builds your shortcut help so it never
  drifts from the code.
- **Tiny and testable.** Zero runtime dependencies, no framework, no DOM in the core. The press logic is a pure state
  machine with injected clock and timers, tested with plain `node --test`.

## What's inside

<table>
<tr>
<td width="33%" valign="top">
<img src="docs/media/brand/icons/gestures.svg" width="40" alt="" /><br/>
<b><a href="docs/gestures.md">Gestures</a></b><br/>
The press model: tap, hold, drag, hold + drag, double and multi-finger taps, priorities, progress rings, cancellation.
</td>
<td width="33%" valign="top">
<img src="docs/media/brand/icons/virtual-pointer.svg" width="40" alt="" /><br/>
<b><a href="docs/virtual-pointer.md">Virtual pointer</a></b><br/>
Drive the same gestures from a gamepad, a game character, a hand or the eyes.
</td>
<td width="33%" valign="top">
<img src="docs/media/brand/icons/configuration.svg" width="40" alt="" /><br/>
<b><a href="docs/configuration.md">Configuration</a></b><br/>
Defaults, then <code>gesture-os.config.json</code> (hot reloaded by the Vite plugin), then user settings.
</td>
</tr>
<tr>
<td valign="top">
<img src="docs/media/brand/icons/commands.svg" width="40" alt="" /><br/>
<b><a href="docs/commands.md">Commands &amp; bindings</a></b><br/>
Name an action once, bind it to mouse, touch, keys and hands. Continuous values with undo.
</td>
<td valign="top">
<img src="docs/media/brand/icons/marquee.svg" width="40" alt="" /><br/>
<b><a href="docs/marquee.md">Selection rectangle</a></b><br/>
Pure marquee maths: take what is inside or what it touches, switching live.
</td>
<td valign="top">
<img src="docs/media/brand/icons/panels.svg" width="40" alt="" /><br/>
<b><a href="docs/panels.md">Panels</a></b><br/>
Headless floating windows: drag, collapse, resize, pin, snap, save and revert.
</td>
</tr>
<tr>
<td valign="top">
<img src="docs/media/brand/icons/grid.svg" width="40" alt="" /><br/>
<b><a href="docs/grid.md">Grid</a></b><br/>
A controlled grid of tiles: move, resize, push-down, size ranges, tray drops, server checks.
</td>
<td valign="top">
<img src="docs/media/brand/icons/hands.svg" width="40" alt="" /><br/>
<b><a href="docs/hands.md">Hands</a></b><br/>
A webcam, a camera stream or an iPhone: hand poses become named gestures and bindings.
</td>
<td valign="top">
<img src="docs/media/brand/icons/layout.svg" width="40" alt="" /><br/>
<b><a href="docs/layout.md">Layout</a></b><br/>
Your menus as data: docks, rails, strips, sheets and a launcher, for desktop, tablet and phone.
</td>
</tr>
<tr>
<td valign="top">
<img src="docs/media/brand/icons/handoff.svg" width="40" alt="" /><br/>
<b><a href="docs/handoff.md">Handoff</a></b><br/>
Send or copy a view to another screen, or drag it across a screen edge onto its neighbour.
</td>
<td valign="top">
<img src="docs/media/brand/icons/presence.svg" width="40" alt="" /><br/>
<b><a href="docs/presence.md">Presence</a></b><br/>
Several people on one view: roles, cursors, follow, shared settings, a shared document, a cursor chat and pings.
</td>
<td valign="top">
<img src="docs/media/brand/icons/relay.svg" width="40" alt="" /><br/>
<b><a href="docs/relay.md">Relay</a></b><br/>
Link the screens of one account through your own server, with bridges between accounts.
</td>
</tr>
<tr>
<td valign="top">
<img src="docs/media/brand/icons/apps.svg" width="40" alt="" /><br/>
<b><a href="docs/apps.md">Apps</a></b><br/>
Applications on a screen: a contract, open and pause, suspend, embeds, a kiosk base, screen profiles, a DOM stage, system commands.
</td>
<td valign="top">
<img src="docs/media/brand/icons/home.svg" width="40" alt="" /><br/>
<b><a href="docs/home.md">Home</a></b><br/>
A home screen as data: pages of tiles (an app icon or a widget), pages that are an app, backdrops, portrait and landscape from one document.
</td>
<td valign="top">
<img src="docs/media/brand/icons/drag.svg" width="40" alt="" /><br/>
<b><a href="docs/drag.md">Drag and drop</a></b><br/>
Drag a card or a folder into a folder: refusals, ghost, hover to open, edge scrolling.
</td>
</tr>
<tr>
<td valign="top">
<img src="docs/media/brand/icons/getting-started.svg" width="40" alt="" /><br/>
<b><a href="docs/getting-started.md">Getting started</a></b><br/>
Install, wire a canvas, read your first tap and drag in five minutes.
</td>
<td valign="top">
<img src="docs/media/brand/icons/testing.svg" width="40" alt="" /><br/>
<b><a href="docs/testing.md">Testing</a></b><br/>
Test gestures without a browser: injected clocks, scripted pointers, drawn hands.
</td>
<td valign="top">
<img src="docs/media/brand/icons/api.svg" width="40" alt="" /><br/>
<b><a href="docs/api.md">API reference</a></b><br/>
Every export of every entry point, with its signature and a link to its guide.
</td>
</tr>
<tr>
<td valign="top">
<img src="docs/media/brand/icons/pages.svg" width="40" alt="" /><br/>
<b><a href="docs/pages.md">Pages</a></b><br/>
A list of pages with a current one: next, previous, idle return, a live list, a track you drag.
</td>
</tr>
</table>

## Install

```sh
npm install gesture-os
```

Any modern browser at runtime; Node >= 22 to run the tests. Two optional peers, only for the entry points that use them:

| Peer | Needed by |
| --- | --- |
| `vue` ^3.5 | `gesture-os/panels/vue`, `gesture-os/grid/vue`, `gesture-os/pages/vue`, `gesture-os/apps/vue`, `gesture-os/home/vue`, `gesture-os/layout/vue` |
| `@mediapipe/tasks-vision` ^1.4 | the camera detector of `gesture-os/hands` (loaded lazily) |

## Quick start

```ts
import { createGestures, attach } from 'gesture-os'

const gestures = createGestures()
const detach = attach(canvas, gestures)

gestures.on('tap', (e) => {
  if (!pick(e.x, e.y)) return        // not ours: let lower priorities try
  select(e.x, e.y, e.mods.shift)
  return true                        // we take the gesture
}, { id: 'part.select', label: 'Select a part' })

gestures.on('holdDrag', (e) => {
  if (e.phase === 'start') return grab(e.x0, e.y0)        // true = we own this drag
  if (e.phase === 'move') moveTo(e.x, e.y)
  if (e.phase === 'end') e.cancelled ? undo() : commit()
}, { id: 'part.move', label: 'Long press and drag to move a part', priority: 10 })

gestures.on('multiTap', (e) => e.fingers === 2 && openMenu(e.x, e.y), { id: 'menu.touch', label: 'Two-finger tap: menu' })
```

Next: the [getting started guide](docs/getting-started.md) explains the mental model, tuning without code and the
framework wiring, and the [documentation](docs/README.md) has a guide per feature and a list of recipes.

## How a press is read

```
pointer down ──► press                       (informational: set a per-press hold delay)
   │
   ├─ moves past tolerance before holdMs ──► drag      start / move / end
   ├─ released quickly, did not move ──────► tap       (or doubleTap)
   └─ holdMs reached ──────────────────────► held      (informational: ring, vibration)
         ├─ released without moving ───────► hold
         └─ moves ─────────────────────────► holdDrag  start / move / end

second finger ──► cancel (multitouch) ──► brief? ──► multiTap
                                       └─► the fingers travel together ──► multiDrag  start / move / end
Escape / blur / pointercancel ──► cancel, or drag end with cancelled: true
```

Every event, threshold and option is in the [Gestures guide](docs/gestures.md).

## Entry points

| Import | What it gives you | Needs |
| --- | --- | --- |
| `gesture-os` | Gestures, DOM adapter, virtual pointer, config, selection rectangle, commands, bindings, keys | nothing |
| `gesture-os/vite` | Vite plugin for `gesture-os.config.json` (hot reload) | Vite |
| `gesture-os/panels` | Headless floating windows, stores and commands | nothing |
| `gesture-os/panels/vue` | `providePanels`, `usePanels`, `usePanel` | `vue` |
| `gesture-os/grid` | Controlled tile grid and pure geometry for servers | nothing |
| `gesture-os/grid/vue` | `provideGrid`, `useGrid`, `useGridTile` | `vue` |
| `gesture-os/drag` | Drag and drop of sources onto targets: lists, trees, libraries | nothing |
| `gesture-os/pages` | A list of pages with a current one, idle return, track drag | nothing |
| `gesture-os/pages/vue` | `providePages`, `usePages` | `vue` |
| `gesture-os/apps` | Applications: contract, registry, lifecycle, embeds, claims, screen profiles, DOM stage, system commands, handoff view | nothing |
| `gesture-os/apps/vue` | `provideApps`, `useApps`, `provideAppRun`, `useAppRun` | `vue` |
| `gesture-os/home` | A home screen: pages of tiles, app pages, backdrops, one document for portrait and landscape | nothing |
| `gesture-os/home/vue` | `provideHome`, `useHome` | `vue` |
| `gesture-os/space` | *Experimental.* Free pages: windows, zones and controls anchored in pixels; model, controller, DOM stage (`createSpaceStage`), the `space` kind for the home | nothing |
| `gesture-os/layout` | Menus as data: docks, rails, strips, sheets, launcher | nothing |
| `gesture-os/layout/vue` | `provideLayout`, `useLayout`, `useLayoutItem`, … | `vue` |
| `gesture-os/hands` | Hand tracking to gestures: sources, poses, recognizers | `@mediapipe/tasks-vision` (optional) |
| `gesture-os/transport` | The link between screens: memory hub, tabs, relay client, local socket hub and client, direct path | nothing |
| `gesture-os/handoff` | Move or copy a view to another screen, drag it across an edge | nothing |
| `gesture-os/presence` | Cursors, roles, follow, shared settings and document | nothing |
| `gesture-os/relay` | Server side (Node): links the screens of one account | Node |
| `gesture-os/server` | Everything a server imports: the relay and the local socket hub | Node |
| `gesture-os/virtual` | Type declaration of the Vite virtual module | TypeScript |

## Not only a mouse

Anything that has a position and a "press" can drive GestureOS: a game character, a gamepad, a hand tracker, an eye.
`createVirtualPointer` feeds the same entry points as a mouse, so the same handlers get the same `tap`, `hold`,
`holdProgress` (the ring) and `holdDrag`, with no special case in your app.

```ts
const pointer = createVirtualPointer(gestures, { targetAt: (x, y) => objectAt(x, y) })
pointer.move(player.x, player.y)   // every frame: the character is the cursor
pointer.down()                     // action key pressed
pointer.up()                       // released: a tap, or a hold if it lasted
```

**Gaze (concept).** Replace the character by where the eye looks: a fixation presses the virtual pointer, and the
kit's hold delay, progress ring and hold + drag do the rest. Looking away before the hold cancels it. In the demo the
raw gaze (pink dots) is drawn next to the pointer, which glides after a One Euro filter and a damped spring. On the
map, two hands join in, each one more virtual pointer with its own `Gestures` instance, and two grabs pan, zoom and
rotate the map. That two-hand transform is the example's own maths: GestureOS tracks one press per instance and has
no two-pointer gestures yet. These pages are concepts, not a shipped feature. More in the
[Virtual pointer guide](docs/virtual-pointer.md).

**Several cursors at once.** `createPointerField` keeps one `Gestures` and one virtual pointer per actor behind one set
of handlers (`field.on`), stamps `e.actor` on every event, and takes a `map` hook for a calibrated surface (a projected
wall) that cancels a press leaving it. See [Several pointers at once](docs/virtual-pointer.md#several-pointers-at-once)
and `examples/field/`.

**On the page.** `createAirPointer` is a cursor that is not the mouse (a hand, a gamepad) clicking and dragging what
the page already draws, with synthetic `PointerEvent`s. See
[On the page: the air pointer](docs/virtual-pointer.md#on-the-page-the-air-pointer) and `examples/air/`.

## Used in

| | |
| --- | --- |
| ![3D electronics lab](docs/media/teardown.png) | **3D electronics lab**: open the case, reframe and orbit with the mouse, spread two fingers to zoom on the electronics; the input can change at any moment. |
| ![Wire bundles](docs/media/teardown-wires.png) | **Wire bundles**: auto-group the wires with the mouse, then drag a bundle point by finger to reroute it. |
| ![Mouse and finger](docs/media/teardown-tablet.png) | **Mouse and finger, same session**: same handlers, no touch-specific code. |
| ![Two hands, exploded view](docs/media/teardown-hands.png) | **Hands in front of the camera**: pinch and move to orbit, two hands grab to zoom, open hands spread to explode the assembly, an L-shaped hand aims at a part and a bent finger isolates it. |
| ![Aim with the hand](docs/media/teardown-aim.png) | **Aim and pick by hand**: the same pick as a click or a tap, from a hand pose. |
| ![Breadboard bench](docs/media/banc.png) | **Breadboard bench**: an Arduino Nano, a button and an LED; a click or a tap on the button toggles the LED in the simulated run. |
| ![Smart-home wall](docs/media/homesku.png) | **Smart-home wall**: a long press flips the house widget; by hand, a held thumbs-up toggles every light (with the ring), a held fist pulled sideways changes board, a V plays or pauses the music. |
| ![3D game field](docs/media/connect.png) | **3D game field**: orbit, pan and zoom the map, then step inside a building and look around. |
| ![Floating bubbles](docs/media/character.png) | **Character as cursor** (example): a little character flies into floating control bubbles. The green one needs a press (`pointer.down`, a key) then a short confirm ring, the violet one only presence: staying fills the ring (`holdProgress`) and fires, leaving early cancels; staying then flying turns the volume (`holdDrag`). |
| ![Gaze](docs/media/gaze.png) | **Gaze** (concept): eye tracking feeds a smoothed virtual pointer (raw samples in pink), dwelling presses, and two hands grab the map to pan, zoom and rotate. |
| ![Floating panels](docs/media/panels.png) | **Floating panels** (`gesture-os/panels`): drag by the bar, collapse, resize, pin, snap to edges, save or revert the layout; mouse and finger alternate on the same layout, and it holds on a phone. |

## Works well with

- [**mastok**](https://www.npmjs.com/package/mastok): Vue 3 components drawn on top of GestureOS, such as floating
  panels (`MFloat`), a complete renderer for the layout module (`MLayout`) and a hands HUD (`MHandsHud`).
- [**anubis-ui**](https://www.npmjs.com/package/anubis-ui): design tokens; the panels' CSS variables are the ones it
  generates, so they take the host app's colours.

GestureOS itself depends on neither: every module draws nothing and works with any framework or none.

## Use it with an AI coding agent

The package ships a skill, [`skill/SKILL.md`](skill/SKILL.md), with the rules an agent should follow before adding a
gesture: go through `on()`, read `describe()` first to avoid overlaps, keep thresholds in config, return `true` only
when taking the gesture. Copy it into your agent's skills folder (for Claude Code, `.claude/skills/gesture-os/`).

## Roadmap

- Two-finger view gestures (pan, zoom, rotate) as a separate module.
- A dwell event (stop on a target to activate) for virtual pointers: not built; `sticky` presses and `createGauge` cover it, see
  [Holding without a button](docs/virtual-pointer.md#holding-without-a-button).
- Several simultaneous pointers in one instance (two hands).
- Trackpad wheel intent (scroll vs pinch-zoom).
- three.js layer (picking and camera helpers).
- MCP controls: let an AI agent drive and inspect gestures through the Model Context Protocol.

## Support

GestureOS is free and MIT-licensed. If it saved you from writing one more long-press timer, you can buy me a coffee:
it pays for the time spent on new modules, docs and demos.

<!-- Replace YOUR_KOFI_ID with your Ko-fi page name (also in the badge at the top and in .github/FUNDING.yml). -->
<a href="https://ko-fi.com/YOUR_KOFI_ID"><img src="docs/media/brand/kofi-button.svg" height="44" alt="Support GestureOS on Ko-fi" /></a>

Starring the repository, reporting a bug or sharing what you built with it helps just as much.

## Contributing

Issues and pull requests are welcome. Run `npm test && npm run typecheck && npm run build` before opening one;
[`SPEC.md`](SPEC.md) is the source of truth for the behaviour, and the [docs](docs/README.md) explain each feature.
A change to the API comes with its guide and its line in the [API reference](docs/api.md).

## Publishing

Bump `version` in `package.json` and move the CHANGELOG's *Unreleased* notes under that version, in a pull request. Once
it is merged on main, the *CI and publish* workflow ([`release.yml`](.github/workflows/release.yml)) publishes the
version to npm, tags the commit `v<version>` and makes a GitHub release from its CHANGELOG section; pull requests get the
same checks (typecheck, tests) without publishing. A version with a hyphen (`0.6.0-rc.1`) goes out under the dist-tag
`next`: an app tries it with `npm install gesture-os@next` before the release, and a range like `^0.5.3` never picks it.
A published version can never be replaced: fix forward with the next one.

The coming minor lives on the branch `next` while main keeps releasing the current one: pull requests for it target
`next`, whose `package.json` carries a release candidate (`0.7.0-rc.1`). A push to `next` publishes that version under
the dist-tag `next`, and never a version without a hyphen. Merge main into `next` after each release of main (keep the
release candidate's version); the minor is released by merging `next` into main with its final version.

The workflow holds no npm token: it is the package's *trusted publisher* (npm, OIDC). The package's very first version is
published by hand (`npm publish` from a clone of main, with two-factor authentication); then, on the package's npm page,
*Settings* → *Trusted publishing*: GitHub Actions, owner `HugoLMTY`, repository `gesture-os`, workflow `release.yml`.

## License

[MIT](LICENSE)
