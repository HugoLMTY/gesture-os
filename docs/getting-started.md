<div align="center">

<img src="media/brand/icons/getting-started.svg" width="72" alt="" />

# Getting started

**From `npm install` to your first tap, long press and drag.**

[Install](#install) · [First gestures](#your-first-gestures) · [Mental model](#the-mental-model) · [Frameworks](#with-a-framework) · [Next steps](#next-steps)

</div>

---

## Install

```sh
npm install gesture-os
```

| Requirement | Why |
| --- | --- |
| Any modern browser | Pointer Events (`pointerdown`, `setPointerCapture`) at runtime |
| Node ≥ 22 | Only for running the test suite of the library or your own `node --test` files |
| `vue` ^3.5 *(optional)* | Only for the `*/vue` entry points |
| `@mediapipe/tasks-vision` ^1.4 *(optional)* | Only for camera hand tracking; loaded lazily at the first `start()` |

GestureOS ships ES modules with their TypeScript declarations, has **zero runtime dependencies** and touches no DOM at
import time, so it is safe in SSR builds and in Node.

## Your first gestures

```ts
import { createGestures, attach } from 'gesture-os'

const canvas = document.querySelector<HTMLCanvasElement>('#stage')!
const gestures = createGestures()
const detach = attach(canvas, gestures)

// 1. A quick press: select what is under the pointer
gestures.on('tap', (e) => {
  const part = pick(e.x, e.y)
  if (!part) return              // not ours: lower priorities may still take it
  select(part, { add: e.mods.shift })
  return true                    // we take it: nobody else sees this tap
}, { id: 'part.select', label: 'Select a part' })

// 2. A long press then a drag: move the part
gestures.on('holdDrag', (e) => {
  if (e.phase === 'start') return grab(e.x0, e.y0)   // true = we own the whole drag
  if (e.phase === 'move') moveTo(e.x, e.y)
  if (e.phase === 'end') e.cancelled ? undoMove() : commitMove()
}, { id: 'part.move', label: 'Long press and drag to move a part', priority: 10 })

// 3. A plain drag: orbit the camera
gestures.on('drag', (e) => {
  if (e.phase === 'start') return true
  if (e.phase === 'move') orbit(e.dx, e.dy)
}, { id: 'camera.orbit', label: 'Drag to orbit' })

// later, when the view goes away
detach()
gestures.destroy()
```

That is the whole contract:

1. **`attach`** turns DOM pointer events into presses.
2. **`on(type, handler, options)`** registers a handler; **`true` means "mine"**.
3. Drags are claimed at `phase: 'start'`; the owner alone receives `move` and `end`.
4. An `end` with `cancelled: true` (Escape, window blur, lost pointer) means *undo, do not commit*.

> [!TIP]
> Give every handler an `id` and a `label`. `gestures.describe()` then lists them, and you can build your shortcut help
> from it so it never drifts from the code.

## The mental model

```mermaid
stateDiagram-v2
  direction LR
  [*] --> wait: pointer down (press)
  wait --> drag: moved past tolerance<br/>before holdMs
  wait --> tap: released quickly
  wait --> held: holdMs reached
  held --> hold: released without moving
  held --> holdDrag: moved
  drag --> [*]: end
  holdDrag --> [*]: end
  tap --> [*]
  hold --> [*]
  wait --> cancel: 2nd finger · Escape · blur
  cancel --> [*]
```

- A press becomes **exactly one** of `tap` (or `doubleTap`), `hold`, `drag` or `holdDrag`, or it is cancelled.
- `press`, `held` and `holdProgress` are *informational*: every handler hears them, nobody "takes" them.
- Touch and pen get a larger movement tolerance than the mouse (`touchFactor`, 2.4× by default).
- A brief tap with two or more fingers is a `multiTap` (`e.fingers`): a natural "right click" on a tablet.
- Two or more fingers travelling together are a `multiDrag` (`e.fingers`, `e.dx`, `e.dy`): a two-finger swipe.

Read the full story in **[Gestures](gestures.md)**.

## Tune it without touching code

Thresholds live in config, never in handlers. Add a `gesture-os.config.json` at your app root:

```json
{ "press": { "holdMs": 400, "tapPx": 6 } }
```

and load it with the Vite plugin (hot reloaded):

```ts
// vite.config.ts
import gestureOS from 'gesture-os/vite'
export default { plugins: [gestureOS()] }
```

```ts
import app from 'virtual:gesture-os-config'
import { createGestures, resolveConfig } from 'gesture-os'

const gestures = createGestures({ config: () => resolveConfig(app, userPrefs).press })
```

See **[Configuration](configuration.md)** for every key.

## With a framework

GestureOS has no framework dependency; wire it where your component mounts and unmounts.

<details>
<summary><b>Vue 3</b></summary>

```vue
<script setup lang="ts">
import { onMounted, onBeforeUnmount, ref } from 'vue'
import { createGestures, attach } from 'gesture-os'

const el = ref<HTMLElement | null>(null)
const gestures = createGestures()
let detach = () => {}

onMounted(() => { detach = attach(el.value!, gestures) })
onBeforeUnmount(() => { detach(); gestures.destroy() })

gestures.on('tap', (e) => { console.log('tap at', e.x, e.y); return true })
</script>

<template><div ref="el" class="stage" /></template>
```

The higher-level modules ship their own composables: [`gesture-os/panels/vue`](panels.md#vue),
[`gesture-os/grid/vue`](grid.md#vue) and [`gesture-os/layout/vue`](layout.md#vue).

</details>

<details>
<summary><b>React</b></summary>

```tsx
import { useEffect, useRef } from 'react'
import { createGestures, attach } from 'gesture-os'

export function Stage() {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const gestures = createGestures()
    const detach = attach(ref.current!, gestures)
    const off = gestures.on('hold', (e) => { openMenu(e.x, e.y); return true })
    return () => { off(); detach(); gestures.destroy() }
  }, [])
  return <div ref={ref} className="stage" />
}
```

</details>

<details>
<summary><b>three.js / a canvas</b></summary>

Attach to the renderer's canvas and pick in your handlers. Keep camera controls behind GestureOS so a long press on an
object never also orbits the view:

```ts
const gestures = createGestures()
attach(renderer.domElement, gestures)

gestures.on('holdDrag', (e) => {
  if (e.phase === 'start') return !!(dragged = raycast(e.x0, e.y0))   // only claim when an object is under the press
  if (e.phase === 'move') dragged!.position.copy(groundAt(e.x, e.y))
}, { priority: 10, id: 'object.move', label: 'Hold and drag an object' })

gestures.on('drag', (e) => {
  if (e.phase === 'start') return true
  if (e.phase === 'move') controls.rotate(e.dx, e.dy)                 // your own orbit maths
}, { id: 'camera.orbit', label: 'Drag to orbit' })
```

</details>

## Next steps

| You want | Read |
| --- | --- |
| Every event, field and option of the core | [Gestures](gestures.md) |
| Name actions once and bind them to anything | [Commands & bindings](commands.md) |
| A keyboard, a gamepad or a character as input | [Commands › Keys](commands.md#keyboard) · [Virtual pointer](virtual-pointer.md) |
| Floating windows, a tile grid or full menus | [Panels](panels.md) · [Grid](grid.md) · [Layout](layout.md) |
| Hands in front of a webcam | [Hands](hands.md) |

> [!NOTE]
> **Using an AI coding agent?** The package ships a skill, [`skill/SKILL.md`](../skill/SKILL.md), with the rules an agent
> should follow before adding a gesture (read `describe()` first, keep thresholds in config, return `true` only when
> taking the gesture). Copy it into your agent's skills folder, for Claude Code `.claude/skills/gesture-os/`.

---

<div align="center">

[← Docs home](README.md) &nbsp;·&nbsp; [Gestures →](gestures.md)

</div>
