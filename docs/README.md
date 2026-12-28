<div align="center">

<img src="media/brand/icons/docs.svg" width="72" alt="" />

# GestureOS documentation

**One guide per block, from the shortest thing that works to a complete application.**

[Getting started](getting-started.md) · [Guides](#guides) · [API reference](api.md) · [Recipes](#recipes) · [Compared to](compare.md) · [Status](status.md) · [Support](../README.md#around-the-project) · [Back to the project](../README.md)

</div>

---

## How the guides are built

Read [Getting started](getting-started.md), then [Gestures](gestures.md), since most other blocks build on its press
model. After that, open only the guides of the blocks you use. In each family below, the guides are listed in the order
to read them.

A feature guide goes from **Minimal** to **Step by step** (one capability per step, the common ones first), then to a
**Complete example**, the **Reference** and the **Rules and limits**. Every code example in these guides is compiled
against the library. When [Mastok](https://github.com/HugoLMTY/mastok), the Vue components built on GestureOS, has the
component, a **With Mastok** variant unfolds under the example. The generated reference, one page per export, is at
[gesture-os.com/docs](https://gesture-os.com/docs/).

To start from code rather than from a guide, the [sandbox](https://gesture-os.com/docs/#/sandbox) of that reference
writes a small Vite project with the blocks you tick (presence and handoff, say) installed, created and wired to
something to try, with or without Mastok, to read on the page or to download.

Coordinates are client pixels (`clientX`, `clientY`) unless a guide says otherwise; hand coordinates run from 0 to 1 in
the camera picture.

## Guides

### Input

| Guide | Entry point | What it is for |
| --- | --- | --- |
| [Gestures](gestures.md) | `gesture-os` | Tap, hold, drag and double tap from a press, with one owner for each. |
| [Virtual pointer](virtual-pointer.md) | `gesture-os` | The same gestures from a gamepad, a character, a hand or several actors. |
| [Selection rectangle](marquee.md) | `gesture-os` | The rectangle of a drag, and which boxes it takes. |
| [Drag and drop](drag.md) | `gesture-os/drag` | Cards and folders dropped onto targets, with a finger too. |
| [Hands](hands.md) | `gesture-os/hands` | A camera or a stream of points turned into named hand gestures. |
| [View](view.md) | `gesture-os/view` | Moving a 3D view or a flat plan with mouse, trackpad and fingers. |
| [Gaze](gaze.md) (experimental) | none | Where someone looks as one more pointer; written recipes on the pieces above. |

### Commands

| Guide | Entry point | What it is for |
| --- | --- | --- |
| [Commands and bindings](commands.md) | `gesture-os` | An action named once, and the presses, keys and poses that run it, as data. |
| [Configuration](configuration.md) | `gesture-os`, `gesture-os/vite` | Defaults, a JSON file of the application and the user's settings. |

### Surfaces

| Guide | Entry point | What it is for |
| --- | --- | --- |
| [Panels](panels.md) | `gesture-os/panels` | Floating windows that can be moved, resized, pinned and saved. |
| [Grid](grid.md) | `gesture-os/grid` | A grid of tiles the user can move and resize. |
| [Layout](layout.md) | `gesture-os/layout` | Docks, rails, sheets and context menus described in JSON. |
| [Menu bars and menu buttons](layout-menus.md) | `gesture-os/layout` | A File, Edit and View bar, or one button that opens its choices. |
| [Letting people arrange the layout](layout-arrange.md) | `gesture-os/layout` | Pinning options into zones, and saved arrangements by name. |
| [Pages](pages.md) | `gesture-os/pages` | A list of pages with a current one, swipe and idle return. |
| [Space](space.md) (experimental) | `gesture-os/space` | Free pages where windows and zones are placed and anchored. |

### Home

| Guide | Entry point | What it is for |
| --- | --- | --- |
| [Apps](apps.md) | `gesture-os/apps` | Applications with a lifecycle: open, pause, suspend, embed. |
| [Home](home.md) | `gesture-os/home` | A home screen of tiles and application pages, saved as one document. |
| [Community applications](community.md) | | Publishing an application and installing someone else's. |

### Screens

| Guide | Entry point | What it is for |
| --- | --- | --- |
| [Handoff](handoff.md) | `gesture-os/handoff` | Moving or copying a view to another screen, or dragging it across an edge. |
| [Presence](presence.md) | `gesture-os/presence` | Several people on one view: cursors, roles, follow, a shared document. |
| [Relay](relay.md) | `gesture-os/transport`, `gesture-os/server` | The link between screens, and the server that carries it. |

[Testing](testing.md) covers all of them in plain Node, and the [API reference](api.md) maps every export to its guide.
The `*/vue` entry points are described in the guide of their block.

## Recipes

| I want to… | Go to |
| --- | --- |
| Select on a tap, move with a long press and a drag | [Gestures › Drags](gestures.md#drags) |
| Fill a ring while a long press is held | [Gestures › Hold progress rings](gestures.md#hold-progress-rings) |
| Cancel a press when the finger leaves a button | [Gestures › Leaving the target](gestures.md#cancel-when-leaving-the-target) |
| Keep a slider from triggering a long press | [Gestures › Per-press overrides](gestures.md#per-press-overrides) |
| Let a game character click things | [Virtual pointer › A game character](virtual-pointer.md#a-game-character-as-the-cursor) |
| Let users rebind gestures and shortcuts | [Commands › A settings screen](commands.md#a-settings-screen) |
| Drive one value from a drag, keys and a slider, with undo | [Commands › Values](commands.md#values) |
| Show a shortcut list that stays up to date | [Commands › Help tables](commands.md#help-tables-and-introspection) |
| Draw a selection rectangle | [Selection rectangle › Drawing it](marquee.md#drawing-it) |
| Keep each user's window arrangement | [Panels › Persistence](panels.md#persistence) |
| Let users arrange a wall of widgets | [Grid › Complete example](grid.md#complete-example) |
| Drop items into nested folders | [Drag and drop › Opening a folder](drag.md#opening-a-folder-on-hover) |
| Check a grid layout on the server | [Grid › On the server](grid.md#on-the-server) |
| Go back to the first page when nobody touches the screen | [Pages › Idle return](pages.md#idle-return) |
| Run applications over a base one that never closes | [Apps › Kiosk](apps.md#kiosk-a-base-application) |
| Use one home document in portrait and landscape | [Home › Portrait and landscape](home.md#portrait-and-landscape) |
| Check a home screen on the server | [Home › On the server](home.md#on-the-server) |
| Control an application with a webcam and bare hands | [Hands › Minimal](hands.md#minimal) |
| Open something by looking at it | [Gaze › Dwell to activate](gaze.md#dwell-to-activate) (experimental) |
| Use one menu definition on desktop, tablet and phone | [Layout › Modes and narrow screens](layout.md#modes-and-narrow-screens) |
| Keep a 3D model centred between the menus | [Layout › Insets](layout.md#insets-what-the-zones-cover) |
| Drag a view onto the neighbouring screen | [Handoff › Placing devices](handoff.md#placing-devices-and-dragging-to-an-edge) |
| Let several people edit the same data | [Presence › Shared document](presence.md#shared-document) |
| Let people write or point for the others | [Presence › Cursor chat](presence.md#cursor-chat), [Pings](presence.md#pings) |
| Connect screens on different networks | [Relay › The relay](relay.md#the-relay) |
| Let a guest's screen reach mine once I accept | [Relay › Bridges](relay.md#bridges) |

---

<div align="center">

[Getting started →](getting-started.md)

</div>
