<p><picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/readme/banner-dark.webp">
  <img src="docs/media/readme/banner-light.webp" alt="GestureOS, the web interaction library: one press in the middle, and around it what can make it: a mouse, a finger, a hand, a gamepad, the eyes" width="100%">
</picture></p>

<p align="center">
  <b>English</b> · <a href="README.fr.md">Français</a><br>
  <a href="#quick-start">Quick start</a> · <a href="#entry-points">Entry points</a> · <a href="#built-with-it">Built with it</a> · <a href="#status">Status</a> · <a href="#documentation">Documentation</a> · <a href="https://hugolmty.github.io/gesture-os/">Live demo</a>
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/gesture-os"><img src="https://img.shields.io/npm/v/gesture-os?color=1F5FD1&label=npm" alt="npm version"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/licence-MIT-1F5FD1.svg" alt="MIT licence"></a>
  <img src="https://img.shields.io/badge/dependencies-0-1F5FD1.svg" alt="zero dependencies">
  <img src="https://img.shields.io/badge/TypeScript-ESM-6F777D.svg" alt="TypeScript, ES modules">
  <img src="https://img.shields.io/badge/framework-none-6F777D.svg" alt="no framework">
</p>

GestureOS is the web interaction library: one gesture layer for mouse, touch, pen and bare hands. It reads raw input once,
turns it into a few named gestures, and offers each one to your handlers in priority order until exactly one takes it.
Around that core it ships, as data and without drawing anything, what people handle on a screen: commands and their
bindings, floating windows, tile grids, menus, a home screen with its applications, and the link that carries a view to
the next screen. TypeScript, zero dependencies, no framework.

<p align="center">
  <a href="docs/media/demo.mp4"><img src="docs/media/inputs.gif" alt="The same 3D electronics project driven by a mouse, then by two fingers, then by two hands in front of a camera; a strip underneath shows which input is driving" width="100%"></a><br>
  <sub>One project, three ways to drive it: a mouse, then fingers, then two hands in front of a camera (hand input is simulated in this capture). <a href="docs/media/demo.mp4">Watch the full video</a>.</sub>
</p>

## Five families, each usable alone

<p><picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/readme/layers-dark.webp">
  <img src="docs/media/readme/layers-light.webp" alt="Five families: input, commands, surfaces, home, screens, with the entry points of each" width="100%">
</picture></p>

Twenty-one entry points in five families. Import the one you need and the others stay out of your bundle: `createGestures`
and `attach`, the core, weigh about 5 kB gzipped. Every module is headless. It holds the state and the rules, and you draw
(or [Mastok](https://github.com/HugoLMTY/mastok) draws for you).

## One press, one owner

A press becomes a `tap`, a `hold`, a `drag` or a `holdDrag`, with the same thresholds everywhere in your app. Handlers are
asked by priority, and the first one that returns `true` owns the gesture. For a drag, it alone receives `move` and `end`.
The selection, the camera and the tools stop fighting over `stopPropagation`.

```ts
import { createGestures, attach } from 'gesture-os'

const gestures = createGestures()
attach(canvas, gestures)

gestures.on('tap', (e) => {
  const part = pick(e.x, e.y)
  if (!part) return                  // not ours: lower priorities may take it
  select(part, { add: e.mods.shift })
  return true                        // ours: nobody else sees this tap
}, { id: 'part.select', label: 'Select a part' })

gestures.on('holdDrag', (e) => {
  if (e.phase === 'start') return grab(e.x0, e.y0)        // true = we own the whole drag
  if (e.phase === 'move') moveTo(e.x, e.y)
  if (e.phase === 'end') e.cancelled ? undoMove() : commitMove()
}, { id: 'part.move', label: 'Long press and drag to move a part', priority: 10 })
```

<p><picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/readme/press-dark.webp">
  <img src="docs/media/readme/press-light.webp" alt="How a press is read: released quickly it is a tap, moved it is a drag, still pressed at holdMs it is held, then released it is a hold and moved it is a holdDrag; a second finger, Escape or a lost focus cancels" width="100%">
</picture></p>

- **Fingers are not a mouse.** A larger tolerance for touch, a two-finger tap as a right click (`multiTap`), double taps,
  Ctrl + click on macOS.
- **Cancel means undo.** Escape, a lost pointer or a window that loses focus end a drag with `cancelled: true`.
- **A progress ring without a timer.** `holdProgress` gives `0..1` every frame while a hold is pending.
- **Help that cannot drift.** Handlers carry an `id` and a `label`, and `describe()` lists them for your shortcut screen.
- **Tuned without code.** Defaults, then `gesture-os.config.json` (hot reloaded by the Vite plugin), then the user's own
  settings.
- **Tested without a browser.** The press logic is a pure state machine with an injected clock: script a long press in a
  plain `node --test`.

→ [Gestures](docs/gestures.md) · [Configuration](docs/configuration.md) · [Selection rectangle](docs/marquee.md) · [Testing](docs/testing.md)

## Anything can be the pointer

Whatever has a position and a press drives the same handlers: a gamepad, a game character, the eyes, a hand in front of a
camera. A virtual pointer feeds the same entry points as a mouse, so your app needs no special case.

```ts
import { createVirtualPointer } from 'gesture-os'

const pointer = createVirtualPointer(gestures, { targetAt: (x, y) => objectAt(x, y) })
pointer.move(player.x, player.y)   // every frame: the character is the cursor
pointer.down()                     // action key pressed
pointer.up()                       // released: a tap, or a hold if it lasted
```

- **Several cursors.** `createPointerField` keeps one pointer per actor behind one set of handlers and stamps `e.actor`
  on every event.
- **Hands.** `gesture-os/hands` turns the 21 points of a hand into events named like any other trigger (`hand:pinchDrag`,
  `offhand:fist`, `hands:spread`), from a webcam, an MJPEG stream or points sent by another device.
- **A camera view.** `gesture-os/view` drives the camera of a map or a 3D scene: two fingers hold the scene (move, turn and
  pinch at once), the wheel and the trackpad zoom about the point under the pointer. Your renderer stays yours.

<p align="center">
  <img src="docs/media/character.png" alt="A game character inside a round menu bubble, with a ring closing around it and the pointer calls listed beside" width="100%"><br>
  <sub>A game character is the cursor: it flies into a bubble, and its action key is the click. No mouse involved.</sub>
</p>

→ [Virtual pointer](docs/virtual-pointer.md) · [Hands](docs/hands.md) · [View](docs/view.md)

## Named once, bound anywhere

A command is an action with a name. What triggers it is data: a mouse gesture, a finger, a key, a hand pose, a button of
your menus. A later layer replaces the list, which is how a user rebinds a shortcut or removes a gesture.

```json
{
  "bindings": {
    "menu": ["mouse:rightClick", "touch:hold", "touch2:tap", "hand:fist", "key:Shift+F10"],
    "undo": ["key:Mod+Z", "touch3:tap"]
  }
}
```

```ts
import { createCommands, attachKeys, resolveBindings } from 'gesture-os'
import app from 'virtual:gesture-os-config'

const os = createCommands({ gestures, bindings: () => resolveBindings(app.bindings, prefs.bindings) })

os.command('menu', (e) => openMenu(e.at!), { label: 'Open the menu' })
os.command('undo', () => history.undo(), { label: 'Undo' })
attachKeys(window, os)
```

Continuous values (a zoom, a brightness, an exploded view) are bound the same way, and conditions (`when`) say in which
state a trigger counts.

→ [Commands and bindings](docs/commands.md)

## What people touch, as data

Windows, grids, menus, pages, a home screen: each one is a controller that holds the state and the rules, and writes no
style. You render from what it tells you, with any framework or none.

<p><picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/brand/layout-zones-dark.svg">
  <img src="docs/media/brand/layout-zones-light.svg" alt="The zones of a layout: a launcher on the left, a rail on the right, a dock at the bottom with a strip above it, a floating panel; on a narrow screen the panel becomes a sheet" width="100%">
</picture></p>

| | |
| --- | --- |
| [**Panels**](docs/panels.md) | Floating windows: drag, collapse, resize, pin, snap, go around what they must not cover, save and revert. |
| [**Grid**](docs/grid.md) | Tiles on whole cells: move, resize, push the others down, drop from a tray. The geometry is pure, so a server checks a layout with the same rules. |
| [**Layout**](docs/layout.md) | Your menus in JSON: docks, rails, strips, sheets and a launcher, for desktop, tablet and phone. |
| [**Pages**](docs/pages.md) | A list of pages with a current one: next, previous, a return when nobody touches the screen, a track the user drags. |
| [**Apps**](docs/apps.md) | Applications with a contract and a lifecycle: open, pause, suspend, embeds, the triggers an application keeps for itself. |
| [**Home**](docs/home.md) | A home screen in one document: pages of tiles (an application icon or a widget), for portrait and landscape. |

## From one screen to the next

<p><picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/readme/screens-dark.webp">
  <img src="docs/media/readme/screens-light.webp" alt="A view crosses the edge of one screen to the next, two people see each other's cursors, and a transport links the screens" width="100%">
</picture></p>

`handoff` moves or copies a view to another screen, or lets you drag it across an edge onto its neighbour. The content is
yours (`serialize`, `hydrate`), and the settings, the menus and the windows travel with it. `presence` puts several people
on one view: roles, cursors, follow, shared settings, a shared document, a chat at the cursor.

```ts
import { createHandoff, broadcastTransport } from 'gesture-os/handoff'

const handoff = createHandoff({ transport: broadcastTransport({ name: 'Studio tab' }), os, layout, panels })

handoff.register(boardEl, {
  kind: 'board',
  serialize: () => board.toJSON(),
  hydrate: (content) => board.load(content),
  close: () => board.hide(),             // a move only, once the other screen confirmed
})

const result = await handoff.send(target.id)   // { ok: true } or { ok: false, reason }
```

Both speak through one `Transport`: the tabs of a browser, a socket on the local network, a direct path between two
screens, or the relay. The relay is a piece you add to your own server, in plain HTTP. It is not a hosted service, and
your app keeps the accounts.

→ [Handoff](docs/handoff.md) · [Presence](docs/presence.md) · [Relay and transports](docs/relay.md)

## Quick start

```sh
npm install gesture-os
```

```css
#stage { touch-action: none; }   /* the fingers go to GestureOS, not to the browser's scroll and zoom */
```

```ts
import { createGestures, attach } from 'gesture-os'

const stage = document.querySelector<HTMLElement>('#stage')!
const gestures = createGestures()
const detach = attach(stage, gestures)

gestures.on('tap', (e) => { select(e.x, e.y); return true }, { id: 'select', label: 'Select' })
gestures.on('hold', (e) => { openMenu(e.x, e.y); return true }, { id: 'menu', label: 'Context menu' })
gestures.on('drag', (e) => {
  if (e.phase === 'start') return true
  if (e.phase === 'move') pan(e.dx, e.dy)
}, { id: 'pan', label: 'Drag to pan' })

// later, when the view goes away
detach()
gestures.destroy()
```

Any modern browser at runtime, and Node 22 or later to run the tests. Two optional peers, only for the entry points that
use them: `vue` ^3.5 for the `*/vue` helpers, and `@mediapipe/tasks-vision` ^1.4 for the camera detector of
`gesture-os/hands` (loaded at the first `start()`).

The [getting started guide](docs/getting-started.md) goes from there to the mental model, the tuning and the framework
wiring. Each folder of [`examples/`](examples) runs from a clone: `npm ci && npm run build`, `npx serve .`, then open
`/examples/panels/`.

Without a clone, the [starter](examples/starter) (Vite, TypeScript, the published package) opens in the browser
[on StackBlitz](https://stackblitz.com/github/HugoLMTY/gesture-os/tree/main/examples/starter). And if you are weighing
GestureOS against Hammer.js, @use-gesture, interact.js or raw Pointer Events, [Compared to](docs/compare.md) lays them
side by side.

## Entry points

| Import | What it gives you | Needs |
| --- | --- | --- |
| `gesture-os` | Gestures, the DOM adapter, virtual pointers, config, the selection rectangle, commands, bindings, keys | nothing |
| `gesture-os/hands` | Hand tracking to gestures: sources, poses, recognizers | `@mediapipe/tasks-vision` (optional) |
| `gesture-os/view` | Camera navigation for a map or a 3D view: mouse, fingers, wheel, trackpad | nothing |
| `gesture-os/vite` | The Vite plugin for `gesture-os.config.json` (hot reload) | Vite |
| `gesture-os/virtual` | The type declaration of the Vite virtual module | TypeScript |
| `gesture-os/panels` | Headless floating windows, stores and commands | nothing |
| `gesture-os/grid` | A controlled grid of tiles, and pure geometry for servers | nothing |
| `gesture-os/layout` | Menus as data: docks, rails, strips, sheets, a launcher | nothing |
| `gesture-os/pages` | A list of pages with a current one, an idle return, a track drag | nothing |
| `gesture-os/apps` | Applications: contract, registry, lifecycle, embeds, claims, screen profiles | nothing |
| `gesture-os/home` | A home screen: pages of tiles, application pages, backdrops | nothing |
| `gesture-os/handoff` | Move or copy a view to another screen, drag it across an edge | nothing |
| `gesture-os/presence` | Cursors, roles, follow, shared settings and document | nothing |
| `gesture-os/transport` | The link between screens: tabs, relay client, local socket, direct path | nothing |
| `gesture-os/relay` | The server side (Node): links the screens of one account | Node |

`panels`, `grid`, `layout`, `pages`, `apps` and `home` each have a `/vue` entry (`gesture-os/panels/vue`…) with
`provide…` and `use…` helpers, which needs `vue`.

## Built with it

<table>
<tr>
<td width="50%" valign="top"><img src="docs/media/teardown-tablet.png" alt="A 3D electronics assembly zoomed with two fingers"><br><b>Teardown</b>, a 3D electronics lab. Mouse and fingers alternate in one session, on the same handlers.</td>
<td width="50%" valign="top"><img src="docs/media/banc.png" alt="A breadboard with an Arduino Nano, a button and an LED"><br><b>Teardown's bench</b>. A click or a tap on the button toggles the LED in the simulated run.</td>
</tr>
<tr>
<td valign="top"><img src="docs/media/connect.png" alt="A 3D field plan with floating windows for the timer, the teams and the objectives"><br><b>Connect</b>, the live plan of a game field. Orbit, pan and zoom the map under floating windows.</td>
<td valign="top"><img src="docs/media/readme/wall.webp" alt="A wall screen showing a home in 3D and a room card, driven by a thumbs-up"><br><b>A smart-home wall</b>. A held thumbs-up toggles the lights, a fist pulled sideways changes page. Hand input is simulated in this capture.</td>
</tr>
<tr>
<td valign="top"><img src="docs/media/panels.png" alt="Floating panels over a canvas"><br><b>Floating panels</b> (<a href="examples/panels">example</a>). Drag, collapse, resize, pin, snap, save or revert the arrangement.</td>
<td valign="top"><img src="docs/media/teardown-wires.png" alt="Wires grouped into bundles between electronic boards"><br><b>Teardown's wiring</b>. Group the wires with the mouse, then drag a point of a bundle with a finger to reroute it.</td>
</tr>
</table>

## With Mastok and AnubisUI

GestureOS reads the gesture, [**Mastok**](https://github.com/HugoLMTY/mastok) draws the interface,
[**AnubisUI**](https://github.com/HugoLMTY/anubis-ui) gives it your colours. Three open-source libraries, usable alone or
together.

| GestureOS decides | Mastok shows |
| --- | --- |
| where a window may go, what it snaps to | `MFloat`, the glass window |
| which zones and items of a menu are shown | `MLayout`, the docks, rails and sheets |
| the pages, the tiles and the running applications | `MHome`, `MPages`, `MAppStage` |
| which hand does what | `MHandsHud`, the marks and rings over the page |

GestureOS depends on neither. Every module works with any framework, or none.

## Status

GestureOS is at **0.8**, before 1.0. It runs in production in Teardown and on the wall above. Here is what that covers, and what it does not.

- **The API can still change** between minor versions. The [changelog](CHANGELOG.md) says what moved. The coming minor is
  published under the `next` tag (`npm install gesture-os@next`).
- **One press per instance.** Two hands or several cursors are one `Gestures` instance each (`createPointerField` does
  that for you). Pinch, turn and swipe exist for a camera view (`gesture-os/view`) and for hands, not yet as gestures on
  any element.
- **Framework helpers for Vue only.** The cores are framework-free, so nothing ties them to Vue, but the glue for React
  or Svelte is yours to write, and it is not tested here.
- **Hands depend on the camera and the light.** The thresholds are tuned on a few setups. The detector is MediaPipe:
  you serve its model and its WASM yourself, but its 1.4.0 bundle also carries a call to a Google logging address
  (`odml.pa.googleapis.com`). Block it with a `connect-src` Content-Security-Policy if nothing may leave the page.
- **Tests.** 136 test files run with `node --test`, without a browser: the press logic, the geometry and the protocols.
  What a real finger, a real camera or a real network does is checked by hand, in the applications.

Not built yet: a dwell event for virtual pointers (`sticky` presses and `createGauge`
[cover it](docs/virtual-pointer.md#holding-without-a-button) for now), several pointers in one instance, picking helpers
for three.js, and controls for AI agents through the Model Context Protocol.

**Why "OS"?** As in ROS: not a kernel, the layer people touch. It does for a screen what a system does for a computer:
input, windows, a home with its applications, and the link between screens.

## Documentation

| | |
| --- | --- |
| [Getting started](docs/getting-started.md) | From `npm install` to a first tap, long press and drag |
| [Gestures](docs/gestures.md) | The press model, priorities, progress rings, cancellation |
| [Virtual pointer](docs/virtual-pointer.md) | A gamepad, a character, the eyes; several pointers at once |
| [Hands](docs/hands.md) | Sources, poses, recognizers, hands as triggers |
| [View](docs/view.md) | Camera navigation with the mouse, fingers, the wheel and the trackpad |
| [Commands and bindings](docs/commands.md) | Named actions, triggers, conditions, continuous values |
| [Configuration](docs/configuration.md) | Defaults, the app's JSON file, the user's settings |
| [Selection rectangle](docs/marquee.md) | The maths of a rubber-band selection |
| [Panels](docs/panels.md) · [Grid](docs/grid.md) · [Layout](docs/layout.md) · [Pages](docs/pages.md) | Windows, tiles, menus and pages as data |
| [Apps](docs/apps.md) · [Home](docs/home.md) | Applications and their home screen |
| [Handoff](docs/handoff.md) · [Presence](docs/presence.md) · [Relay](docs/relay.md) | Several screens, several people |
| [Testing](docs/testing.md) | Gestures, commands and hands in a plain Node test |
| [API reference](docs/api.md) | Every export of every entry point |
| [Compared to](docs/compare.md) | GestureOS next to Pointer Events, Hammer.js, @use-gesture and interact.js |

The [documentation home](docs/README.md) adds a map of how the pieces fit and a list of recipes, and
[`SPEC.md`](SPEC.md) is the source of truth for the behaviour.

## Use it with an AI coding agent

The package ships a skill, [`skill/SKILL.md`](skill/SKILL.md), with the rules an agent should follow before adding a
gesture: go through `on()`, read `describe()` first to avoid overlaps, keep thresholds in config, return `true` only
when taking the gesture. Copy it into your agent's skills folder (for Claude Code, `.claude/skills/gesture-os/`).

## Support

GestureOS is free and MIT-licensed. If it saved you from writing one more long-press timer, you can buy me a coffee:
it pays for the time spent on new modules, docs and demos.

<a href="https://ko-fi.com/hugolmty"><img src="docs/media/brand/kofi-button.svg" height="44" alt="Support GestureOS on Ko-fi" /></a>

Starring the repository, reporting a bug or sharing what you built with it helps just as much.

## Contributing

GestureOS is a side project, and for now I keep the code in my own hands: pull requests from outside are not accepted
yet. Issues are welcome, for a bug, a question or an idea. And feel free to fork the project: it is MIT-licensed.
In a fork, [`SPEC.md`](SPEC.md) is the source of truth for the behaviour, and `npm test && npm run typecheck && npm run build`
checks a change. [`CONTRIBUTING.md`](CONTRIBUTING.md) has the set-up and where things are.

## Publishing

A version is published by a pull request that bumps `version` in `package.json` and moves the changelog's *Unreleased*
notes under it: once merged on `main`, the workflow publishes to npm, tags the commit and makes the GitHub release. The
coming minor lives on the branch `next` and goes out as release candidates under the `next` tag. The whole procedure is
in [Publishing](docs/publishing.md).

## Licence

[MIT](LICENSE)
