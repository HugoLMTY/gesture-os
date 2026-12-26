<div align="center">

<img src="media/brand/icons/testing.svg" width="72" alt="" />

# Testing

**Every timer, clock and frame of gesture-os can be injected. Script a long press, a hold-drag, a three-finger tap or a closed fist in a plain Node test: no browser, no camera, no waiting.**

<code>node --test</code> · <code>vitest</code> · any runner that loads ESM

[Principles](#principles) · [Fake clock](#a-fake-clock) · [Gestures](#gestures) · [Virtual pointer](#a-scripted-pointer) · [Commands](#commands-and-bindings) · [Layout](#layout) · [Panels](#panels-without-a-dom) · [Grid](#grid) · [Hands](#hands-without-a-camera) · [Config in CI](#config-files-in-ci) · [In a browser](#in-a-real-browser) · [The library itself](#the-librarys-own-checks)

</div>

---

> [!NOTE]
> Every example on this page is a real test: they were run with `node --test` against gesture-os 0.5.4 and pass. Copy
> them as they are. The short pointer inputs and the bindings written as a layer need a release after 0.9.0-rc.16.

## Principles

1. **Feed the cores, not the DOM.** `createGestures`, `createCommands`, `createLayoutCore`, `createPanelsCore`, the grid
   geometry and `createHands` take plain inputs (`pointerDown({ … })`, `trigger('key:Mod+Z')`, `emit('undo', 'tap')`,
   `push(frame)`). The DOM layers (`attach`, `createPanels`, `createGrid`, `createLayout`) are thin adapters on top.
2. **Own the clock.** Nothing reads `Date.now()` or calls `setTimeout` behind your back when you pass your own:

   | Factory | Clock and timers | Frames |
   |---|---|---|
   | `createGestures` | `now`, `setTimer`, `clearTimer` | `ticker` (holdProgress) |
   | `createVirtualPointer` | `now` (default: the gestures' clock) | |
   | `createCommands` | `now` | `ticker` (continuous commands) |
   | `createLayoutCore` | `now`, `setTimer`, `clearTimer` (`confirm` arming) | |
   | `createLayout` | the core's | `frame`, `window` |
   | `createPanelsCore` | `setTimeout`, `clearTimeout` (autosave) | |
   | `createPanels` | the core's | `frame`, `window` |
   | `createGrid` | `now`, `setTimeout`, `clearTimeout` | `frame`, `window` |
   | `createHands` | the frames' own `t` | |

3. **Assert on triggers, not on pixels.** Handlers return `true` to take an event; record what was taken and compare
   lists. The [one-taker rule](commands.md#one-taker-per-trigger) makes the result deterministic.

## A fake clock

Twenty lines to copy into your test helpers:

```ts
// test/fake-clock.ts
/** A clock you move by hand, with timers that fire in order. */
export function fakeClock() {
  let now = 0
  let nextId = 0
  const timers = new Map<number, { at: number; fn: () => void }>()
  return {
    now: () => now,
    setTimer: (fn: () => void, ms: number) => { const id = ++nextId; timers.set(id, { at: now + ms, fn }); return id },
    clearTimer: (id: unknown) => { timers.delete(id as number) },
    /** Moves the clock forward by `ms`, firing every timer that falls due, in order. */
    advance(ms: number) {
      const end = now + ms
      for (;;) {
        const due = [...timers].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at)[0]
        if (!due) break
        timers.delete(due[0])
        now = Math.max(now, due[1].at)
        due[1].fn()
      }
      now = end
    },
  }
}
```

## Gestures

```ts
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createGestures } from 'gesture-os'
import { fakeClock } from './fake-clock.ts'

test('a quick press is a tap, a long one a hold', () => {
  const clock = fakeClock()
  const gestures = createGestures({ now: clock.now, setTimer: clock.setTimer, clearTimer: clock.clearTimer })
  const seen: string[] = []
  gestures.on('tap', () => { seen.push('tap'); return true })
  gestures.on('hold', () => { seen.push('hold'); return true })

  gestures.pointerDown({ x: 10, y: 10 })
  clock.advance(100)
  gestures.pointerUp({ x: 10, y: 10 })

  gestures.pointerDown({ x: 10, y: 10 })
  clock.advance(400)                                             // past holdMs (300)
  gestures.pointerUp({ x: 10, y: 10 })

  assert.deepEqual(seen, ['tap', 'hold'])
})
```

Only `x` and `y` are required. The rest defaults to `pointerId: 1`, `kind: 'mouse'`, `button: 'left'` and no modifier
held. `mods` may be partial (`{ shift: true }`); each input says the keys held at its own time, so repeat them on
`pointerUp` if they are still down.

Pass `kind: 'touch'` to test the touch tolerances (`tapPx × touchFactor`), several `pointerId`s for multi-finger
gestures, and `config: { …DEFAULT_PRESS, holdMs: 500 }` to test your own settings.

## A scripted pointer

A [virtual pointer](virtual-pointer.md) reads better than raw inputs for longer scenarios:

```ts
import { createGestures, createVirtualPointer } from 'gesture-os'

test('a virtual pointer drives a holdDrag', () => {
  const clock = fakeClock()
  const gestures = createGestures({ now: clock.now, setTimer: clock.setTimer, clearTimer: clock.clearTimer })
  const pointer = createVirtualPointer(gestures)
  const phases: string[] = []
  gestures.on('holdDrag', (e) => { phases.push(e.phase!); return true })

  pointer.move(100, 100)
  pointer.down()
  clock.advance(350)                                             // past holdMs: the press is a hold
  pointer.move(130, 100)                                         // the drag starts
  pointer.move(160, 100)
  pointer.up()
  assert.deepEqual(phases, ['start', 'move', 'end'])
})
```

## Commands and bindings

Test what a trigger **does**, whatever the source: the same command answers a key, a finger and a hand.

```ts
import { createCommands } from 'gesture-os'

test('Ctrl+Z and a three-finger tap both undo', () => {
  const os = createCommands({ bindings: { undo: ['key:Mod+Z', 'touch3:tap'] } })
  let undone = 0
  os.command('undo', () => { undone++; return true })

  assert.equal(os.trigger('key:Mod+Z'), true)                  // what attachKeys sends for Ctrl+Z (⌘Z on a Mac)
  assert.equal(os.trigger('touch3:tap'), true)
  assert.equal(os.trigger('key:Mod+Y'), false)                 // nothing bound: not taken
  assert.equal(undone, 2)
})
```

`os.describe()` lists every binding with its label: snapshot it to catch a shortcut that silently changed.

## Layout

```ts
import { createLayoutCore } from 'gesture-os/layout'

test('the layout routes taps and follows the state', () => {
  const state = { canUndo: false }
  const layout = createLayoutCore({
    version: 1,
    zones: { right: { kind: 'rail', items: ['undo'] } },
    items: { undo: { type: 'action', icon: 'undo-2', label: 'Undo', key: 'Mod+Z', when: 'canUndo' } },
  }, { state: () => state })
  let undone = 0
  layout.commands.command('undo', () => { undone++; return true })

  const undoView = () => {
    const entry = layout.view().zones[0]!.entries[0]!
    return entry.type === 'item' ? entry.item : null
  }
  assert.equal(undoView()?.enabled, false)
  assert.equal(layout.emit('undo', 'tap'), false)              // greyed out: emits nothing

  state.canUndo = true
  layout.refresh()
  assert.equal(undoView()?.enabled, true)
  assert.equal(layout.emit('undo', 'tap'), true)
  assert.equal(undone, 1)
})
```

The room, the insets and `fit` are testable too: `setHostSize`, `setZoneRect`, `setObstacle` and `setItemExtents` are
the numbers a renderer would measure.

## Panels without a DOM

`createPanelsCore` is the whole state machine of [floating panels](panels.md): placement, clamping, drafts and saving.
Give it a store of your own:

```ts
import { createPanelsCore, type PanelStore } from 'gesture-os/panels'

test('panels place themselves and save', async () => {
  const saved: Record<string, unknown>[] = []
  const store: PanelStore = {
    load: () => ({}),
    save: async (_scope, changed) => { saved.push(changed); return 'saved' },
  }
  const clock = fakeClock()
  const panels = createPanelsCore({ store, autosave: false, setTimeout: clock.setTimer, clearTimeout: clock.clearTimer })
  await panels.ready
  panels.setHostBox({ width: 1200, height: 800 })
  const layers = panels.define({ id: 'layers', width: 280 })
  panels.reportGeometry('layers', { width: 280, height: 320 })

  layers.moveTo(400, 200)
  assert.equal(panels.dirty, true)
  assert.equal(await panels.save(), 'saved')
  assert.deepEqual(Object.keys(saved[0]!), ['layers'])
})
```

## Grid

The [grid](grid.md)'s rules are pure functions: test a layout change without any element.

```ts
import { resolveGrid, sanitizeGrid, firstFreeSpot, type GridLimits, type GridTile } from 'gesture-os/grid'

test('grid: a moved tile pushes the others down', () => {
  const limits: GridLimits = { columns: 4, rows: 12 }
  const tiles: GridTile[] = [
    { id: 'a', col: 0, row: 0, width: 2, height: 1 },
    { id: 'b', col: 0, row: 1, width: 2, height: 1 },
  ]
  const moved = resolveGrid([{ ...tiles[0]!, row: 1 }, tiles[1]!], 'a', limits)   // drop "a" on "b"
  assert.deepEqual(moved?.find((t) => t.id === 'b'), { id: 'b', col: 0, row: 2, width: 2, height: 1 })
  assert.deepEqual(firstFreeSpot(tiles, { width: 2, height: 1 }, limits), { col: 2, row: 0 })
  assert.equal(sanitizeGrid('garbage', limits).length, 0)
})
```

## Hands without a camera

Draw the 21 points yourself and push frames: no MediaPipe, no camera, no DOM. This helper draws an open hand, a fist
or a pinch:

```ts
// test/drawn-hand.ts
import type { HandFrame, Landmark } from 'gesture-os/hands'

type Shape = 'open' | 'fist' | 'pinch'

/** 21 points like MediaPipe's: a hand, fingers up, wrist at (cx, cy), in image fractions (0..1). */
export function drawnHand(cx: number, cy: number, shape: Shape, size = 0.1): Landmark[] {
  const at = (along: number, across: number): Landmark => ({ x: cx + across * size, y: cy - along * size })
  const p: Landmark[] = Array.from({ length: 21 }, () => ({ x: cx, y: cy }))
  const out = shape !== 'fist'
  ;[-0.3, 0, 0.25, 0.5].forEach((across, i) => {
    const base = 5 + i * 4                                     // index, middle, ring, little
    p[base] = at(1, across)
    p[base + 1] = at(1.25, across)
    p[base + 2] = at(out ? 1.65 : 1.15, across)
    p[base + 3] = at(out ? 2 : 0.95, across)
  })
  p[1] = at(0.3, -0.3); p[2] = at(0.6, -0.5); p[3] = at(0.8, -0.55)   // thumb
  p[4] = shape === 'open' ? { x: p[5]!.x - 0.9 * size, y: p[5]!.y }
    : shape === 'pinch' ? { ...p[8]! }
    : { x: p[5]!.x + 0.2 * size, y: p[5]!.y + 0.2 * size }
  return p
}

/** A frame with one right hand, the camera mirrored like a selfie view. */
export const frameOf = (t: number, x: number, y: number, shape: Shape): HandFrame =>
  ({ t, aspect: 1, mirror: true, hands: [{ points: drawnHand(1 - x, y, shape), handedness: 'right' }] })
```

```ts
import { createHands } from 'gesture-os/hands'
import { frameOf } from './drawn-hand.ts'

test('a drawn fist held then dragged pulls the page', () => {
  const hands = createHands()
  hands.use('wall')
  const seen: string[] = []
  hands.on('*', (e) => { seen.push(e.trigger); return true })

  for (let t = 0; t <= 1200; t += 67) {
    const x = t < 500 ? 0.5 : 0.5 - (t - 500) / 2000           // held still, then moved to the left
    hands.push(frameOf(t, x, 0.6, 'fist'))
  }
  assert.ok(seen.includes('hand:fist'))
  assert.ok(seen.includes('hand:fistDrag'))
})
```

The frame's `t` is the clock: 67 ms apart is 15 frames a second, like a webcam. To test a source (camera, MJPEG
stream) without MediaPipe, give it a fake detector: `{ detect: () => [{ points, label: 'Right' }] }`.

## Config files in CI

Every module has a checker that never throws and returns readable messages. One test keeps typos out of production:

```ts
import { readFileSync } from 'node:fs'
import { checkConfig } from 'gesture-os'
import { checkPanelsConfig } from 'gesture-os/panels'
import { checkGridConfig } from 'gesture-os/grid'
import { checkHandsConfig } from 'gesture-os/hands'
import { checkLayout } from 'gesture-os/layout'

test('every config file is clean', () => {
  const app = JSON.parse(readFileSync('gesture-os.config.json', 'utf8'))
  const layout = JSON.parse(readFileSync('src/layout.json', 'utf8'))
  assert.deepEqual([
    ...checkConfig(app),                       // runs checkBindings on app.bindings too
    ...checkPanelsConfig(app),
    ...checkGridConfig(app),
    ...checkHandsConfig(app),
  ], [])
  assert.deepEqual(checkLayout(layout, { bindings: app.bindings }), { errors: [], warnings: [] })
})
```

> [!TIP]
> The module checkers take the **whole** config layer and read their own key (`panels`, `grid`, `hands`). For a
> bindings file kept apart from the config, call `checkBindings(layer)` on it.

## In a real browser

The DOM layers expect what a browser gives: `PointerEvent`, pointer capture, `ResizeObserver`. Test them end to end with
[Playwright](https://playwright.dev/) rather than a simulated DOM:

```ts
import { test, expect } from '@playwright/test'

test('a long press opens the menu', async ({ page }) => {
  await page.goto('/')
  const box = (await page.locator('#canvas').boundingBox())!
  await page.mouse.move(box.x + 100, box.y + 100)
  await page.mouse.down()
  await page.waitForTimeout(400)                       // past holdMs
  await page.mouse.up()
  await expect(page.getByRole('menu')).toBeVisible()
})
```

For touch, use a context with `hasTouch: true` and `page.touchscreen.tap()`; for hands, push drawn frames through
`hands.push` from `page.evaluate`, as above.

## The library's own checks

```sh
npm test          # node --test "test/*.test.ts" (44 files; Node 22.18+ runs TypeScript directly)
npm run typecheck # tsc --noEmit
npm run build     # tsc -p tsconfig.build.json → dist/
```

The repository's tests are the best reference for edge cases: `press.test.ts` (every timing), `commands.test.ts`
(priorities, continuous commands), `layout-*.test.ts`, `panels-*.test.ts`, `grid-*.test.ts` and `hands-*.test.ts`
(drawn hands in `hands-fixtures.ts`).

---

<div align="center">

[← Relay](relay.md) &nbsp;·&nbsp; [Docs home](README.md) &nbsp;·&nbsp; [API reference →](api.md)

</div>
