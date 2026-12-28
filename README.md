<p><picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/readme/banner-dark.webp">
  <img src="docs/media/readme/banner-light.webp" alt="GestureOS, the web interaction library: one press in the middle, and around it what can make it: a mouse, a finger, a hand, a gamepad, the eyes" width="100%">
</picture></p>

<p align="center">
  <b>The web interaction library: tap, hold and drag with one owner per gesture, from any input.</b><br>
  And the layer above it, built with spatial computing in mind: windows as data, people together on one canvas,<br>
  a view handed from one screen to the next.
</p>

<p align="center">
  <a href="https://gesture-os.com/"><b>Live demo</b></a> ·
  <a href="https://stackblitz.com/github/HugoLMTY/gesture-os/tree/main/examples/starter">Try it in the browser</a> ·
  <a href="docs/README.md">Documentation</a> ·
  <a href="https://gesture-os.com/docs/">API reference</a> ·
  <a href="README.fr.md">Français</a>
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/gesture-os"><img src="https://img.shields.io/npm/v/gesture-os?color=1F5FD1&label=npm" alt="npm version"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/licence-MIT-1F5FD1.svg" alt="MIT licence"></a>
  <img src="https://img.shields.io/badge/dependencies-0-1F5FD1.svg" alt="zero dependencies">
  <img src="https://img.shields.io/badge/core-5%20kB%20gzip-6F777D.svg" alt="the core weighs about 5 kB gzipped">
</p>

<p align="center">
  <a href="docs/media/demo.mp4"><img src="docs/media/inputs.gif" alt="The same 3D electronics project driven by a mouse, then by two fingers, then by two hands in front of a camera; a strip underneath shows which input is driving" width="100%"></a><br>
  <sub>One project, three ways to drive it: a mouse, then fingers, then two hands in front of a camera (hand input is simulated in this capture). <a href="docs/media/demo.mp4">Watch the full video</a>.</sub>
</p>

## Why GestureOS

- **Every input, one interface.** Mouse, touch and pen come in through Pointer Events. A gamepad, a game character or a
  hand in front of a camera drives the same handlers through a virtual pointer, and hand poses are triggers with a name.
- **One press, one owner.** A press becomes a `tap`, a `hold`, a `drag` or a `holdDrag`. Your handlers are asked by
  priority and the first that returns `true` owns the gesture, so the selection, the camera and the tools stop fighting
  over `stopPropagation`.
- **Several people, several screens.** Live cursors, roles and a shared document put a team on one canvas, and a view
  moves to the screen next door with its content, its windows and its settings.
- **Made for what comes after the mouse.** What people handle (windows, tiles, menus, pages) is state and rules held as
  data, and the controllers draw nothing. The renderer is yours: the DOM today, a canvas or a 3D scene tomorrow. Grid,
  Home, free pages and applications ship a small default DOM renderer (`createGridStage`, `createHomeStage`,
  `createSpaceStage`, `createAppStage`), and Mastok draws the rest.
- **Small, and yours to wire.** TypeScript, zero dependencies, no framework. The core weighs about 5 kB gzipped, and each
  of the 24 entry points is usable alone.

## Spatial, shared, from one screen to the next

<p align="center">
  <a href="https://gesture-os.com/"><picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/media/handoff-dark.gif">
    <img src="docs/media/handoff-light.gif" alt="A weekend plan is dragged to the right edge of a studio screen and arrives on a tablet beside it, then is dragged back the same way" width="100%">
  </picture></a><br>
  <sub>A view dragged to the edge of one screen arrives on the next, then comes back. The transfer is <code>gesture-os/handoff</code> and the components are Mastok's; the second screen is simulated in the page. <a href="https://gesture-os.com/">Try it on the live demo</a>.</sub>
</p>

An interface is no longer one person, one mouse and one screen. GestureOS is written for what replaces it.

| | |
| --- | --- |
| **Spatial computing** | A press is a position and a state, whatever makes it: a hand read from a camera in 21 points, a gamepad, a game character, a tracked gaze. Screens know where their neighbours stand, in millimetres, so a view thrown to the right lands on the screen to the right. → [Hands](docs/hands.md) · [Virtual pointer](docs/virtual-pointer.md) · [View](docs/view.md) · [Gaze](docs/gaze.md) (experimental) |
| **Together on one canvas** | `presence` puts several people on one view: who is there, their role, their cursor, whose view to follow, shared settings and a shared document, a chat at the cursor, pings. With free pages (`gesture-os/space`), the windows of several applications share one page, and a window someone drags moves live for the others. → [Presence](docs/presence.md) |
| **From one screen to the next** | `handoff` moves or copies a view to another screen, or lets you drag it across an edge onto its neighbour. The content is yours (`serialize`, `hydrate`), and the settings, the menus and the windows travel with it, through the tabs of a browser, a local socket or a relay on your own server. → [Handoff](docs/handoff.md) · [Relay](docs/relay.md) |

[Mastok](https://github.com/HugoLMTY/mastok) draws all three in Vue: cursors, avatars and the cursor chat
(`mastok/presence`), the card that crosses the edge (`mastok/handoff`), the free page (`mastok/space`).

> **What ships today.** Hands, virtual pointers, presence and handoff are in 0.8. Free pages are experimental and come
> with 0.9 (`npm install gesture-os@next`). Gaze is an [experiment](#experimental-gaze) with written recipes, not a
> tracker. There is no WebXR or headset adapter yet: the pieces are made for one, and it is not written.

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
</table>

More projects, and how to show yours, on the [Community page](docs/community.md).

## Quick start

```sh
npm install gesture-os
```

```css
#stage { touch-action: none; }   /* the fingers go to GestureOS, not to the browser's scroll and zoom */
```

```ts
import { createGestures, attach } from 'gesture-os'

const gestures = createGestures()
attach(document.querySelector<HTMLElement>('#stage')!, gestures)

// Two features want the same press. Handlers are asked by priority,
// and the first that returns true owns the gesture.
gestures.on('tap', (e) => {
  const part = pick(e.x, e.y)
  if (!part) return               // not ours: the next handler is asked
  select(part)
  return true                     // ours: nobody else sees this tap
}, { id: 'part.select', label: 'Select a part' })

gestures.on('holdDrag', (e) => {
  if (e.phase === 'start') return grab(e.x0, e.y0)        // true: we own the whole drag
  if (e.phase === 'move') moveTo(e.x, e.y)
  if (e.phase === 'end') e.cancelled ? undoMove() : commitMove()
}, { id: 'part.move', label: 'Long press, then drag, to move a part', priority: 10 })
```

It runs in any modern browser. Next: the [getting started guide](docs/getting-started.md), the
[starter](examples/starter) (a minimal project, [open it on StackBlitz](https://stackblitz.com/github/HugoLMTY/gesture-os/tree/main/examples/starter)),
or the other folders of [`examples/`](examples).

## More than gestures

<p><picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/readme/layers-dark.webp">
  <img src="docs/media/readme/layers-light.webp" alt="Five families: input, commands, surfaces, home, screens, with the entry points of each" width="100%">
</picture></p>

Five families, each usable alone: import one and the others stay out of your bundle. Every module is headless at its core:
it holds the state and the rules, and you draw, or [Mastok](https://github.com/HugoLMTY/mastok) draws for you and
[AnubisUI](https://github.com/HugoLMTY/anubis-ui) gives it your colours.

| Family | What it gives you | Guides |
| --- | --- | --- |
| **Input** | Press gestures, virtual pointers, hand poses, camera navigation for a map or a 3D scene | [Gestures](docs/gestures.md) · [Virtual pointer](docs/virtual-pointer.md) · [Hands](docs/hands.md) · [View](docs/view.md) |
| **Commands** | An action named once; what triggers it (a click, a gesture, a key, a hand pose) is data a user can rebind | [Commands](docs/commands.md) · [Configuration](docs/configuration.md) |
| **Surfaces** | Floating windows, tile grids, menus written in JSON, pages | [Panels](docs/panels.md) · [Grid](docs/grid.md) · [Layout](docs/layout.md) · [Menu bars](docs/layout-menus.md) · [Arranging](docs/layout-arrange.md) · [Pages](docs/pages.md) |
| **Home** | Applications with a lifecycle, and a home screen of tiles | [Apps](docs/apps.md) · [Home](docs/home.md) |
| **Screens** | A view sent to the next screen, several people on one view, and the link between them | [Handoff](docs/handoff.md) · [Presence](docs/presence.md) · [Relay](docs/relay.md) |

**Why "OS"?** As in ROS: not a kernel, the layer people touch. It does for a screen what a system does for a computer:
input, windows, a home with its applications, and the link between screens.

## Experimental: gaze

<p><picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/readme/gaze-dark.webp">
  <img src="docs/media/readme/gaze-light.webp" alt="Three panels. A glance crosses a tile and nothing happens, a dwell fills a ring and presses. After a dwell on a lamp, staying still toggles it and looking up raises its level. On a map, the eye chooses a pin while two hands grab, move, zoom and rotate." width="100%">
</picture></p>

Where someone looks can be one more pointer. A glance does nothing, a look that stays fills a ring and presses, and
from there your handlers receive the same `held`, `hold` and `holdDrag` as for a finger: dwell on a lamp and stay still
to switch it, dwell and look up to make it brighter. With hands in view the work splits by itself, the eye choosing
while one hand grabs and the other zooms and turns.

This is an experiment, so here is how far it goes. No eye tracker ships with GestureOS and there is no
`gesture-os/gaze` entry point. The gaze is yours to track, the recipes are built on pieces that already ship (the
virtual pointer, `sticky` presses, the pointer field), and their numbers were tuned on a simulated eye.
→ [Gaze guide](docs/gaze.md)

## Compared to, and where it stands

[Compared to](docs/compare.md) puts GestureOS next to raw Pointer Events, Hammer.js, @use-gesture and interact.js, and
says when to pick each. In short: pick GestureOS when several features react to the same press, or when the press does
not come from a mouse.

GestureOS is at **0.8**, before 1.0, and runs in production in Teardown and on the wall above. The API can still change
between minor versions, the framework helpers exist for Vue only, and pinch, rotate and swipe exist for a camera view
and for hands, not yet as gestures on any element. [Status and limits](docs/status.md) has the whole list.

## Documentation

| | |
| --- | --- |
| [Getting started](docs/getting-started.md) | From `npm install` to a first tap, long press and drag |
| [Sandbox](https://gesture-os.com/docs/#/sandbox) | Tick the blocks you want and get a starter project where each one is installed and wired, with or without Mastok |
| [Documentation home](docs/README.md) | Every guide with its entry point, the reading order, recipes |
| [API reference](https://gesture-os.com/docs/) | Every export of every entry point, one page each, read from the sources ([as one file](docs/api.md)) |
| [Testing](docs/testing.md) | Gestures, commands and hands in a plain Node test, without a browser |
| [Compared to](docs/compare.md) · [Status and limits](docs/status.md) | Next to the other libraries, and what is not built yet |
| [`SPEC.md`](SPEC.md) · [Changelog](CHANGELOG.md) | The source of truth for the behaviour, and what moved in each version |

## Around the project

- **AI coding agents.** The package ships a skill, [`skill/SKILL.md`](skill/SKILL.md), with the rules an agent should
  follow before adding a gesture. Copy it into your agent's skills folder (for Claude Code, `.claude/skills/gesture-os/`).
- **Questions and ideas.** Ask in [Discussions](https://github.com/HugoLMTY/gesture-os/discussions), and report a bug
  in [Issues](https://github.com/HugoLMTY/gesture-os/issues).
- **Contributing.** GestureOS is a side project, and for now I keep the code in my own hands: pull requests from outside
  are not accepted yet. Feel free to fork it, it is MIT-licensed. [`CONTRIBUTING.md`](CONTRIBUTING.md) has the set-up
  for working in a fork.
- **Support.** GestureOS is free. If it saved you from writing one more long-press timer, you can
  [buy me a coffee on Ko-fi](https://ko-fi.com/hugolmty). A star or a note about what you built helps just as much.

[MIT](LICENSE)
