<div align="center">

<img src="media/brand/icons/getting-started.svg" width="72" alt="" />

# Getting started

**From `npm install` to your first tap, long press and drag.**

[Install](#install) · [First tap](#your-first-tap) · [Hold and drag](#a-hold-and-a-drag) · [One more block](#one-more-block) · [Next steps](#next-steps)

</div>

---

## Install

```sh
npm install gesture-os
```

| Requirement | Why |
| --- | --- |
| Any modern browser | Pointer Events at runtime |
| Node ≥ 22 | Only for tests run with `node --test` |
| `vue` ^3.5 *(optional)* | Only for the `*/vue` entry points |
| `@mediapipe/tasks-vision` ^1.4 *(optional)* | Only for camera hand tracking, loaded at the first `start()` |

The package is ES modules with TypeScript declarations, has no runtime dependency and touches no DOM at import time, so
it is safe in SSR builds and in Node.

## Your first tap

<!-- example: gestures/minimal -->
```ts
import { createGestures, attach } from 'gesture-os'

const gestures = createGestures()
attach(canvas, gestures)                  // mouse, finger, pen; Escape and lost focus cancel

gestures.on('tap', (e) => {
  select(e.x, e.y)                        // client pixels
  return true                             // true: "this one is mine"
})
```
<!-- /example -->

`attach` turns the element's pointer events into presses, and `on` registers a handler. Put `touch-action: none` on the
element so a finger does not scroll the page instead.

## A hold and a drag

A plain drag and a drag after a long press are two different gestures, so one area can do both.

<!-- example: gestures/drag -->
```ts
// move at once: pan the view
gestures.on('drag', (e) => {
  if (e.phase === 'start') return true                  // true: the whole drag is mine
  if (e.phase === 'move') pan(e.dx, e.dy)               // travel since the press
  if (e.phase === 'end') e.cancelled ? resetPan() : keepPan()
})

// hold first, then move: carry an object
gestures.on('holdDrag', (e) => {
  if (e.phase === 'start') return grab(e.x0, e.y0)      // false: nothing under the press
  if (e.phase === 'move') moveTo(e.x, e.y)
  if (e.phase === 'end') e.cancelled ? undoMove() : commitMove()
})
```
<!-- /example -->

| Rule | |
| --- | --- |
| One press, one gesture | It ends as a `tap` (or `doubleTap`), `hold`, `drag` or `holdDrag`, or is cancelled. [The full list](gestures.md) has two-finger gestures too. |
| Priority | Handlers are asked highest `priority` first; `return true` means "mine". |
| Drags | Claimed at `phase: 'start'`; only the owner gets `move` and `end`. |
| Cancelled | `cancelled: true` at `end` (Escape, lost focus): undo, do not commit. |
| Name them | Give handlers an `id` and a `label`: `gestures.describe()` lists them for a shortcut help. |

In Vue, React or anything else, call `attach` when the component mounts, and `detach()` then `gestures.destroy()` when it
unmounts.

## One more block

The same pointer handling runs larger pieces. Here is a floating window, which needs a few lines of CSS from the
[Panels guide](panels.md#minimal).

<!-- example: panels/minimal -->
```ts
import { createPanels } from 'gesture-os/panels'

const panels = createPanels()
const logs = panels.define({ id: 'logs', width: 280 })

const root = document.querySelector<HTMLElement>('#logs')!
logs.mount({ root, bar: root.querySelector<HTMLElement>('.bar')! })    // the panel stays inside root's parent
```
<details>
<summary>With Mastok</summary>

```vue
<script setup lang="ts">
import { providePanels } from 'gesture-os/panels/vue'
import { MFloat } from 'mastok'

providePanels()
</script>

<template>
  <div style="position: relative; height: 480px">            <!-- the area the panel floats in -->
    <MFloat id="logs" title="Logs">…</MFloat>
  </div>
</template>
```

</details>
<!-- /example -->

## Next steps

| You want | Read |
| --- | --- |
| A starter project with the blocks you choose already wired | [Sandbox](https://gesture-os.com/docs/#/sandbox): tick the blocks, with or without Mastok, and download the project |
| Every event, field and option of the core | [Gestures](gestures.md) |
| Thresholds in a JSON file instead of the code | [Configuration](configuration.md) |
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
