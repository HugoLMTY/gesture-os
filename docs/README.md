<div align="center">

<img src="media/brand/icons/docs.svg" width="72" alt="" />

# GestureOS documentation

**Everything you need to turn raw input into gestures, commands, windows, grids and menus.**

[Getting started](getting-started.md) · [Guides](#guides) · [API reference](api.md) · [Recipes](#recipes) · [Compared to](compare.md) · [Status](status.md) · [Support](../README.md#around-the-project) · [Back to the project](../README.md)

</div>

---

## How the pieces fit

GestureOS is a set of small, framework-free modules that share one idea: **every input is read once, turned into a
named gesture, and offered to handlers in priority order until exactly one takes it.** You can use one module alone or
stack them.

```mermaid
flowchart LR
  subgraph Inputs
    M[Mouse / pen / touch]:::in
    V[Virtual pointer<br/>gamepad, character, gaze]:::in
    H[Hands<br/>camera, MJPEG, iPhone]:::in
    K[Keyboard]:::in
  end
  subgraph Screens
    T[Transport<br/>tabs · relay · direct]:::net
  end
  M -->|attach| G(Gestures<br/>tap · hold · drag · holdDrag)
  V --> G
  H --> HB(Hands bus<br/>poses · recognizers)
  K -->|attachKeys| C
  G --> C(Commands & bindings<br/>one taker per trigger)
  HB -->|bindHands| C
  C --> APP[Your app<br/>commands · values]:::app
  G --> P[Panels]:::mod
  G --> GR[Grid]:::mod
  G --> L[Layout]:::mod
  L --> C
  L -. keepOut .-> P
  C --> HO[Handoff<br/>move · copy · edge drag]:::mod
  C --> PR[Presence<br/>cursors · roles · shared doc]:::mod
  HO --> T
  PR --> T
  classDef in fill:#1e2440,stroke:#f472b6,color:#fff
  classDef mod fill:#14233b,stroke:#60a5fa,color:#fff
  classDef app fill:#0f2d2a,stroke:#2dd4bf,color:#fff
  classDef net fill:#2d1b0f,stroke:#fb923c,color:#fff
```

| Entry point | What it gives you | Needs |
| --- | --- | --- |
| `gesture-os` | Gestures, DOM adapter, virtual pointer, config, marquee, commands, bindings, keys | nothing |
| `gesture-os/vite` | Vite plugin for `gesture-os.config.json` (hot reload) | Vite |
| `gesture-os/panels` | Headless floating windows + stores + commands | nothing |
| `gesture-os/panels/vue` | `providePanels`, `usePanels`, `usePanel` | `vue` ^3.5 |
| `gesture-os/grid` | Controlled tile grid + pure geometry for servers | nothing |
| `gesture-os/grid/vue` | `provideGrid`, `useGrid`, `useGridTile` | `vue` ^3.5 |
| `gesture-os/drag` | Drag and drop of sources onto targets: lists, trees, libraries; ghost, refusals, scrolling | nothing |
| `gesture-os/pages` | A list of pages with a current one, idle return, track drag | nothing |
| `gesture-os/pages/vue` | `providePages`, `usePages` | `vue` ^3.5 |
| `gesture-os/apps` | Applications: contract, registry, lifecycle, embeds, claims, profiles, DOM stage, system commands, handoff view | nothing |
| `gesture-os/apps/vue` | `provideApps`, `useApps`, `provideAppRun`, `useAppRun`, `useAppRunOrNull` | `vue` ^3.5 |
| `gesture-os/home` | A home screen: pages of tiles, app pages, backdrops, one document for portrait and landscape | nothing |
| `gesture-os/home/vue` | `provideHome`, `useHome` | `vue` ^3.5 |
| `gesture-os/space` | *Experimental.* Free pages: windows, zones and controls anchored in pixels; pure model, geometry and the `space` kind for the home | nothing |
| `gesture-os/layout` | Menus as data: docks, rails, strips, sheets, launcher | nothing |
| `gesture-os/layout/vue` | `provideLayout`, `useLayout`, `useLayoutItem`, … | `vue` ^3.5 |
| `gesture-os/hands` | Hand tracking to gestures (poses, recognizers, sources) | `@mediapipe/tasks-vision` ^1.4 (optional, lazy) |
| `gesture-os/transport` | The link between screens: memory hub, browser tabs, relay client, direct path | nothing |
| `gesture-os/handoff` | Move or copy a view to another screen; place devices, drag across an edge | nothing |
| `gesture-os/presence` | Several people on one view: roles, cursors, follow, shared settings and document | nothing |
| `gesture-os/relay` | Server side (Node): links the screens of one account through your own server | Node |
| `gesture-os/server` | What a server imports: everything of `relay`, and the socket hub | Node |
| `gesture-os/virtual` | Type declaration of the Vite virtual module | TypeScript |

## Guides

<table>
<tr>
<td width="33%" valign="top">
<img src="media/brand/icons/getting-started.svg" width="40" alt="" /><br/>
<b><a href="getting-started.md">Getting started</a></b><br/>
Install, wire a canvas, read your first tap and drag in five minutes.
</td>
<td width="33%" valign="top">
<img src="media/brand/icons/gestures.svg" width="40" alt="" /><br/>
<b><a href="gestures.md">Gestures</a></b><br/>
The press model, events, priorities, <code>when</code> filters, hold progress rings, cancellation.
</td>
<td width="33%" valign="top">
<img src="media/brand/icons/virtual-pointer.svg" width="40" alt="" /><br/>
<b><a href="virtual-pointer.md">Virtual pointer</a></b><br/>
Drive the same gestures from a gamepad, a game character, a hand or the eyes.
</td>
</tr>
<tr>
<td valign="top">
<img src="media/brand/icons/configuration.svg" width="40" alt="" /><br/>
<b><a href="configuration.md">Configuration</a></b><br/>
Layered config (defaults, app JSON, user settings), the Vite plugin, every key.
</td>
<td valign="top">
<img src="media/brand/icons/commands.svg" width="40" alt="" /><br/>
<b><a href="commands.md">Commands &amp; bindings</a></b><br/>
Name an action once, bind it to mouse, touch, keys and hands in JSON. Continuous values with undo.
</td>
<td valign="top">
<img src="media/brand/icons/marquee.svg" width="40" alt="" /><br/>
<b><a href="marquee.md">Selection rectangle</a></b><br/>
Pure marquee maths: inside vs crossing, live direction and Shift switching.
</td>
</tr>
<tr>
<td valign="top">
<img src="media/brand/icons/panels.svg" width="40" alt="" /><br/>
<b><a href="panels.md">Panels</a></b><br/>
Headless floating windows: drag, collapse, resize, pin, snap, save and revert.
</td>
<td valign="top">
<img src="media/brand/icons/grid.svg" width="40" alt="" /><br/>
<b><a href="grid.md">Grid</a></b><br/>
A controlled grid of tiles: move, resize, push-down, size ranges, tray drops.
</td>
<td valign="top">
<img src="media/brand/icons/hands.svg" width="40" alt="" /><br/>
<b><a href="hands.md">Hands</a></b><br/>
Hand landmarks to named gestures: poses, recognizers, sources, bindings.
</td>
</tr>
<tr>
<td valign="top">
<img src="media/brand/icons/layout.svg" width="40" alt="" /><br/>
<b><a href="layout.md">Layout</a></b><br/>
Describe your app's menus in JSON; GestureOS decides what to show and routes every press.
</td>
<td valign="top">
<img src="media/brand/icons/handoff.svg" width="40" alt="" /><br/>
<b><a href="handoff.md">Handoff</a></b><br/>
Send or copy a view, with its settings and windows, to another screen; drag it across an edge.
</td>
<td valign="top">
<img src="media/brand/icons/presence.svg" width="40" alt="" /><br/>
<b><a href="presence.md">Presence</a></b><br/>
Who is on the view: roles, cursors, follow, shared settings, a shared document, a cursor chat and pings.
</td>
</tr>
<tr>
<td valign="top">
<img src="media/brand/icons/apps.svg" width="40" alt="" /><br/>
<b><a href="apps.md">Apps</a></b><br/>
Applications on a screen: a contract, open and pause, suspend, embeds, a kiosk base, screen profiles, a DOM stage, system commands.
</td>
<td valign="top">
<img src="media/brand/icons/home.svg" width="40" alt="" /><br/>
<b><a href="home.md">Home</a></b><br/>
A home screen as data: pages of tiles, app pages, backdrops, portrait and landscape from one document.
</td>
</tr>
<tr>
<td valign="top">
<img src="media/brand/icons/space.svg" width="40" alt="" /><br/>
<b><a href="space.md">Space</a></b> <sup>experimental</sup><br/>
Free pages as data: windows, zones and controls placed in pixels and anchored; resolution, magnet, profiles.
</td>
<td valign="top">
<img src="media/brand/icons/drag.svg" width="40" alt="" /><br/>
<b><a href="drag.md">Drag and drop</a></b><br/>
Drag a card or a folder into a folder: refusals, ghost, hover to open, edge scrolling.
</td>
</tr>
<tr>
<td valign="top">
<img src="media/brand/icons/relay.svg" width="40" alt="" /><br/>
<b><a href="relay.md">Relay</a></b><br/>
Link the screens of one account through your own server; bridges between accounts; a direct path.
</td>
<td valign="top">
<img src="media/brand/icons/testing.svg" width="40" alt="" /><br/>
<b><a href="testing.md">Testing</a></b><br/>
Test gestures without a browser: injected clocks, fake elements, drawn hands.
</td>
<td valign="top">
<img src="media/brand/icons/api.svg" width="40" alt="" /><br/>
<b><a href="api.md">API reference</a></b><br/>
Every export of every entry point, with its signature and a link to its guide.
</td>
</tr>
<tr>
<td valign="top">
<img src="media/brand/icons/pages.svg" width="40" alt="" /><br/>
<b><a href="pages.md">Pages</a></b><br/>
A list of pages with a current one: next, previous, idle return, a live list, a dragged track.
</td>
<td valign="top">
<img src="media/brand/icons/gaze.svg" width="40" alt="" /><br/>
<b><a href="gaze.md">Gaze</a></b> <sub>experimental</sub><br/>
Where someone looks as one more pointer: a glance does nothing, a dwell presses, the eye and the hands share a view.
</td>
</tr>
</table>

## Recipes

| I want to… | Go to |
| --- | --- |
| Select on tap, move on long press + drag | [Gestures › Quick start](gestures.md#quick-start) |
| Show a progress ring while a long press fills | [Gestures › Hold progress](gestures.md#hold-progress-rings) |
| Cancel a press when the finger leaves a button | [Gestures › Leaving the target](gestures.md#cancel-when-leaving-the-target) |
| Let a slider never trigger a long press | [Gestures › Per-press overrides](gestures.md#per-press-overrides) |
| Make a game character click things | [Virtual pointer](virtual-pointer.md#a-game-character-as-the-cursor) |
| Let users rebind gestures and shortcuts | [Commands › Bindings](commands.md#bindings-in-json) |
| Drive an exploded view with keys, a slider and two hands | [Commands › Values](commands.md#values) |
| Build a shortcut help screen that never drifts | [Commands › describe](commands.md#help-tables-and-introspection) |
| Draw a Figma-style selection rectangle | [Selection rectangle](marquee.md) |
| Floating tool windows over a map, saved per user | [Panels](panels.md) |
| An Apple-Home-like widget wall the user can edit | [Grid](grid.md) |
| Drag items into nested folders (a library, a tree), with a finger too | [Drag and drop](drag.md) |
| Validate a grid layout on the server | [Grid › On the server](grid.md#on-the-server) |
| Swipeable dashboards that go back to the first one when nobody touches the screen | [Pages](pages.md) |
| Run applications on a screen, with a base app that never closes | [Apps](apps.md), [Apps › Kiosk](apps.md#kiosk-a-base-application) |
| Publish an application for others, or install theirs | [Community applications](community.md) |
| A home screen with pages of icons and widgets, one layout for portrait and landscape | [Home](home.md) |
| Validate a home screen layout on the server | [Home › On the server](home.md#on-the-server) |
| A page where application windows are placed freely and anchored (experimental) | [Space](space.md) |
| Control the app with a webcam and bare hands | [Hands](hands.md) |
| Open something by looking at it, without opening everything you look at | [Gaze › Dwell to activate](gaze.md#dwell-to-activate) (experimental) |
| Move a 3D view with mouse, trackpad and fingers, one feel | [View](view.md) |
| One menu definition for desktop, tablet and phone | [Layout](layout.md) |
| Keep a 3D model centred around the menus | [Layout › Insets](layout.md#insets-what-the-zones-cover) |
| Send a view to another tab, window or device | [Handoff](handoff.md) |
| Drag a view off the edge of one screen onto its neighbour | [Handoff › Placing devices](handoff.md#placing-devices-and-dragging-to-an-edge) |
| Show who else is looking, with their cursors | [Presence](presence.md) |
| Let several people edit the same data live | [Presence › Shared document](presence.md#shared-document) |
| Let people write a short message next to their pointer | [Presence › Cursor chat](presence.md#cursor-chat) |
| Let people point at a spot of the view for the others | [Presence › Pings](presence.md#pings) |
| Connect screens on different networks | [Relay](relay.md) |
| Let a guest's screen reach mine, once I accept | [Relay › Bridges](relay.md#bridges) |

## Conventions used in these docs

- **Coordinates** are client pixels (`clientX` / `clientY`) unless a section says otherwise. Hand coordinates are
  `0..1` in the camera picture.
- **"Taking" a gesture** means returning `true` from a handler. Returning nothing or `false` lets the next handler try.
- **Never throws** means the function returns a safe default and reports problems through a `check…()` companion.
- Code samples are TypeScript; every module also works from plain JavaScript (ESM).

---

<div align="center">

[Getting started →](getting-started.md)

</div>
