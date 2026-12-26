<div align="center">

<img src="media/brand/icons/testing.svg" width="72" alt="" />

# Testing

**Every timer, clock and frame of gesture-os can be injected. Script a long press, a hold-drag, a three-finger tap or a closed fist in a plain Node test: no browser, no camera, no waiting.**

<code>node --test</code> · <code>vitest</code> · any runner that loads ESM

[Minimal](#minimal) · [Step by step](#step-by-step) · [Complete example](#complete-example) · [Reference](#reference) · [Rules and limits](#rules-and-limits)

</div>

---

Test gestures, commands, layouts and hands by feeding the cores plain inputs: `pointerDown({ … })`,
`trigger('key:Mod+Z')`, `emit('undo', 'tap')`, `push(frame)`. The DOM layers (`attach`, `createPanels`, `createGrid`,
`createLayout`) are thin adapters on top, tested in a real browser. The library ships no test package.

> [!NOTE]
> Short pointer inputs and bindings written as a layer are not released yet (after 0.9.0-rc.16).

## Minimal

<!-- example: testing/minimal -->
```ts
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createGestures } from 'gesture-os'

test('a short press is a tap', () => {
  let now = 0
  const gestures = createGestures({ now: () => now })   // the clock is injected: no DOM, no waiting
  const seen: string[] = []
  gestures.on('tap', () => { seen.push('tap'); return true })

  gestures.pointerDown({ x: 10, y: 10 })               // the rest defaults to a left mouse press
  now += 100
  gestures.pointerUp({ x: 10, y: 10 })

  assert.deepEqual(seen, ['tap'])
})
```
<!-- /example -->

```sh
node --test test/tap.test.ts     # Node 22.18+ runs TypeScript directly
```

## Step by step

### A fake clock

A long press needs timers. Copy this into your test helpers.

<!-- example: testing/fake-clock -->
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
<!-- /example -->

### Gestures

<!-- example: testing/gestures -->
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
  clock.advance(400)                                   // past holdMs (300): the hold timer fires
  gestures.pointerUp({ x: 10, y: 10 })

  assert.deepEqual(seen, ['tap', 'hold'])
})
```
<!-- /example -->

| Input | |
| --- | --- |
| `x`, `y` | The only required fields. |
| `pointerId`, `kind`, `button` | Default 1, `'mouse'`, `'left'`. `'touch'` tests the touch tolerances (`tapPx × touchFactor`); several ids make multi-finger gestures. |
| `mods` | The keys held at that input's time, may be partial (`{ shift: true }`): repeat them on `pointerUp`. |

`config: { …DEFAULT_PRESS, holdMs: 500 }` tests your own settings.

### A scripted pointer

A [virtual pointer](virtual-pointer.md) reads better for longer scenarios.

<!-- example: testing/pointer -->
```ts
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createGestures, createVirtualPointer } from 'gesture-os'
import { fakeClock } from './fake-clock.ts'

test('a virtual pointer drives a holdDrag', () => {
  const clock = fakeClock()
  const gestures = createGestures({ now: clock.now, setTimer: clock.setTimer, clearTimer: clock.clearTimer })
  const pointer = createVirtualPointer(gestures)       // uses the gestures' clock
  const phases: string[] = []
  gestures.on('holdDrag', (e) => { phases.push(e.phase!); return true })

  pointer.move(100, 100)
  pointer.down()
  clock.advance(350)                                   // past holdMs: the press is a hold
  pointer.move(130, 100)                               // the drag starts
  pointer.move(160, 100)
  pointer.up()

  assert.deepEqual(phases, ['start', 'move', 'end'])
})
```
<!-- /example -->

### Commands and bindings

Test what a trigger does, whatever the source.

<!-- example: testing/commands -->
```ts
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createCommands } from 'gesture-os'

test('Ctrl+Z and a three-finger tap both undo', () => {
  const os = createCommands({ bindings: { undo: ['key:Mod+Z', 'touch3:tap'] } })
  let undone = 0
  os.command('undo', () => { undone++; return true })

  assert.equal(os.trigger('key:Mod+Z'), true)          // what attachKeys sends for Ctrl+Z (⌘Z on a Mac)
  assert.equal(os.trigger('touch3:tap'), true)
  assert.equal(os.trigger('key:Mod+Y'), false)         // nothing bound: not taken
  assert.equal(undone, 2)
})
```
<!-- /example -->

`os.describe()` lists every binding with its label: snapshot it to catch a shortcut that changed.

### Layout

<!-- example: testing/layout -->
```ts
import { test } from 'node:test'
import assert from 'node:assert/strict'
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
  assert.equal(layout.emit('undo', 'tap'), false)      // greyed out: emits nothing

  state.canUndo = true
  layout.refresh()
  assert.equal(undoView()?.enabled, true)
  assert.equal(layout.emit('undo', 'tap'), true)
  assert.equal(undone, 1)
})
```
<!-- /example -->

The numbers a renderer would measure are `setHostSize`, `setZoneRect`, `setObstacle` and `setItemExtents`.

### Panels without a DOM

`createPanelsCore` holds all the state of [floating panels](panels.md).

<!-- example: testing/panels -->
```ts
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createPanelsCore, type PanelStore } from 'gesture-os/panels'
import { fakeClock } from './fake-clock.ts'

test('panels place themselves and save', async () => {
  const saved: Record<string, unknown>[] = []
  const store: PanelStore = {
    load: () => ({}),
    save: async (_scope, changed) => { saved.push(changed); return 'saved' },
  }
  const clock = fakeClock()
  const panels = createPanelsCore({ store, autosave: false, setTimeout: clock.setTimer, clearTimeout: clock.clearTimer })
  await panels.ready
  panels.setHostBox({ width: 1200, height: 800 })      // the sizes a browser would measure
  const layers = panels.define({ id: 'layers', width: 280 })
  panels.reportGeometry('layers', { width: 280, height: 320 })

  layers.moveTo(400, 200)
  assert.equal(panels.dirty, true)
  assert.equal(await panels.save(), 'saved')
  assert.deepEqual(Object.keys(saved[0]!), ['layers'])
})
```
<!-- /example -->

### Grid

The [grid](grid.md)'s rules are pure functions.

<!-- example: testing/grid -->
```ts
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { firstFreeSpot, resolveGrid, sanitizeGrid, type GridLimits, type GridTile } from 'gesture-os/grid'

test('a moved tile pushes the others down', () => {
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
<!-- /example -->

### Hands without a camera

Push frames of 21 points you draw yourself. This helper draws an open hand, a fist or a pinch:

<!-- example: testing/drawn-hand -->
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
    const base = 5 + i * 4                               // index, middle, ring, little
    p[base] = at(1, across)
    p[base + 1] = at(1.25, across)
    p[base + 2] = at(out ? 1.65 : 1.15, across)
    p[base + 3] = at(out ? 2 : 0.95, across)
  })
  p[1] = at(0.3, -0.3); p[2] = at(0.6, -0.5); p[3] = at(0.8, -0.55)      // thumb
  p[4] = shape === 'open' ? { x: p[5]!.x - 0.9 * size, y: p[5]!.y }
    : shape === 'pinch' ? { ...p[8]! }
    : { x: p[5]!.x + 0.2 * size, y: p[5]!.y + 0.2 * size }
  return p
}

/** A frame with one right hand, mirrored like a selfie view: `x` is where the user sees it. */
export const frameOf = (t: number, x: number, y: number, shape: Shape): HandFrame =>
  ({ t, aspect: 1, mirror: true, hands: [{ points: drawnHand(1 - x, y, shape), handedness: 'right' }] })
```
<!-- /example -->

<!-- example: testing/hands -->
```ts
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHands } from 'gesture-os/hands'
import { frameOf } from './drawn-hand.ts'

test('a fist held, then moved left, pulls to the next page', () => {
  const hands = createHands()
  hands.use('wall')
  const seen: string[] = []
  let committed = false
  hands.on('hand:fist', () => { seen.push('fist'); return true })
  hands.on('hand:fistDrag', (e) => { if (e.phase === 'end') committed = e.detail.committed === true; return true })
  hands.on('hand:flick', (e) => { seen.push(e.detail.page); return true })

  let t = 0
  for (; t <= 2400; t += 67) {                           // 15 frames a second
    const x = t < 800 ? 0.7 : Math.max(0.2, 0.7 - (t - 800) / 2000)    // held still, then to the left
    hands.push(frameOf(t, x, 0.6, 'fist'))
  }
  for (; t <= 3000; t += 67) hands.push(frameOf(t, 0.2, 0.6, 'open'))  // released

  assert.deepEqual(seen, ['fist', 'next'])
  assert.equal(committed, true)
})
```
<!-- /example -->

A [source](hands.md#sources) is tested the same way, with a fake detector:
`{ detect: () => [{ points, label: 'Right' }] }`.

### Two screens in one process

A memory hub links [transports](handoff.md) without a network.

<!-- example: testing/screens -->
```ts
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createMemoryHub } from 'gesture-os/transport'

test('two screens talk in one process', () => {
  const hub = createMemoryHub({ manual: true })          // messages wait for flush()
  const phone = hub.join({ name: 'Phone', id: 'phone' })
  const wall = hub.join({ name: 'Wall', id: 'wall' })
  const got: unknown[] = []
  wall.on('app:demo', (message) => { got.push(message.body) })

  assert.equal(phone.send({ channel: 'app:demo', type: 'hello', to: 'wall', body: { page: 2 } }), true)
  assert.deepEqual(got, [])                              // still in the queue
  assert.equal(hub.flush(), 1)
  assert.deepEqual(got, [{ page: 2 }])
})
```
<!-- /example -->

| `createMemoryHub` option | |
| --- | --- |
| `manual` | Queue messages until `flush()`. |
| `drop(envelope, to)` | Return `true` to lose one. |
| `now`, `maxBytes` | The clock; the size limit. |

### Scripted participants

`createSimulation` plays other people in a [presence](presence.md) session.

<!-- example: testing/participants -->
```ts
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createPresence, createSimulation } from 'gesture-os/presence'
import { createMemoryHub } from 'gesture-os/transport'
import { fakeClock } from './fake-clock.ts'

test('a scripted participant joins, then leaves', () => {
  const clock = fakeClock()
  const hub = createMemoryHub()
  const me = createPresence({
    transport: hub.join({ name: 'Me' }), name: 'Me',
    now: clock.now, setTimer: clock.setTimer, clearTimer: clock.clearTimer,
  })
  const others = createSimulation({
    hub, now: clock.now, setTimer: clock.setTimer, clearTimer: clock.clearTimer,
    participants: [{ name: 'Ada', steps: [{ at: 100, cursor: { x: 0.5, y: 0.5 } }, { at: 500, leave: true }] }],
  })
  const names = () => me.participants().map((p) => p.name)

  others.start()
  clock.advance(200)
  assert.deepEqual(names(), ['Me', 'Ada'])
  clock.advance(400)
  assert.deepEqual(names(), ['Me'])
})
```
<!-- /example -->

### Config files in CI

Each checker returns readable messages and never throws.

<!-- example: testing/config -->
```ts
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { checkConfig } from 'gesture-os'
import { checkGridConfig } from 'gesture-os/grid'
import { checkHandsConfig } from 'gesture-os/hands'
import { checkLayout } from 'gesture-os/layout'
import { checkPanelsConfig } from 'gesture-os/panels'

test('every config file is clean', () => {
  const app = JSON.parse(readFileSync('gesture-os.config.json', 'utf8'))
  const layout = JSON.parse(readFileSync('src/layout.json', 'utf8'))
  assert.deepEqual([
    ...checkConfig(app),                   // runs checkBindings on app.bindings too
    ...checkPanelsConfig(app),
    ...checkGridConfig(app),
    ...checkHandsConfig(app),
  ], [])
  assert.deepEqual(checkLayout(layout, { bindings: app.bindings }), { errors: [], warnings: [] })
})
```
<!-- /example -->

The module checkers take the whole config layer and read their own key. For a separate bindings file, call
`checkBindings` on its bindings.

### In a real browser

The DOM layers need `PointerEvent`, pointer capture and `ResizeObserver`: use [Playwright](https://playwright.dev/)
rather than a simulated DOM.

<!-- example: testing/browser -->
```ts
// import { test, expect } from '@playwright/test'

test('a long press opens the menu', async ({ page }) => {
  await page.goto('/')
  const box = (await page.locator('#canvas').boundingBox())!
  await page.mouse.move(box.x + 100, box.y + 100)
  await page.mouse.down()
  await page.waitForTimeout(400)                         // past holdMs
  await page.mouse.up()
  await expect(page.getByRole('menu')).toBeVisible()
})
```
<!-- /example -->

| To send | Use |
| --- | --- |
| Touch | A context with `hasTouch: true`, then `page.touchscreen.tap()`. |
| Hands | `hands.push` with drawn frames, from `page.evaluate`. |

## Complete example

One menu command, checked from a finger, a key and a hand.

<!-- example: testing/complete -->
```ts
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createCommands, createGestures } from 'gesture-os'
import { bindHands, createHands } from 'gesture-os/hands'
import { fakeClock } from './fake-clock.ts'
import { frameOf } from './drawn-hand.ts'

test('a long press, a key and a closed fist open the same menu', () => {
  const clock = fakeClock()
  const gestures = createGestures({ now: clock.now, setTimer: clock.setTimer, clearTimer: clock.clearTimer })
  const os = createCommands({ gestures, bindings: { menu: ['touch:hold', 'key:Shift+F10', 'hand:fist'] } })
  const opened: string[] = []
  os.command('menu', (e) => { opened.push(e.source); return true })

  gestures.pointerDown({ x: 10, y: 10, kind: 'touch' })
  clock.advance(400)
  gestures.pointerUp({ x: 10, y: 10, kind: 'touch' })

  os.trigger('key:Shift+F10')

  const hands = createHands()
  bindHands(hands, os)
  for (let t = 0; t <= 400; t += 67) hands.push(frameOf(t, 0.5, 0.6, 'fist'))

  assert.deepEqual(opened, ['touch', 'key', 'hand'])
})
```
<!-- /example -->

## Reference

### What you can inject

| Factory | Clock and timers | Frames and window |
| --- | --- | --- |
| `createGestures` | `now`, `setTimer`, `clearTimer` | `ticker` (holdProgress) |
| `createPointerField` | `now`, `setTimer`, `clearTimer` | `ticker` |
| `createVirtualPointer` | `now` (default: the gestures') | |
| `createAirPointer` | `now` | `window` |
| `createCommands` | `now` | `ticker` (continuous commands) |
| `createLayoutCore` | `now`, `setTimer`, `clearTimer` (`confirm` arming) | |
| `createPages`, `createCursorCrossing`, `createHandoff`, `createHandoffSpatial` | `now`, `setTimer`, `clearTimer` | |
| `createPresence`, `createShared`, `createSimulation` | `now`, `setTimer`, `clearTimer` | |
| `createHome`, `createDragCore` | `setTimer`, `clearTimer` | |
| `createApps`, `createNotes`, `createRelayCore`, `createSocketHub`, `createMemoryHub` | `now` | |
| Direct, relay and socket transports | `now`, `setTimer`, `clearTimer` | |
| The broadcast transport | `now`, `setInterval`, `clearInterval` | `window` |
| `createPanelsCore` | `setTimeout`, `clearTimeout` (autosave) | |
| `createGrid`, `createDrag` | `now`, `setTimeout`, `clearTimeout` | `frame`, `window` |
| `createLayout`, `createPanels` | the core's | `frame`, `window` |
| `createPlaneNav`, `createViewNav` | `now` | `frame`, `window` |
| `createHands` | the frames' own `t` | |

### Exports made for tests

| Export | |
| --- | --- |
| `createVirtualPointer` (`gesture-os`) | A pointer driven by code. |
| `createMemoryHub` (`gesture-os/transport`) | Screens in one process. |
| `createSimulation` (`gesture-os/presence`) | Scripted participants. |
| `createNetworkSource` (`gesture-os/hands`) | Frames pushed by hand. |

## Rules and limits

- Assert on triggers, not pixels: handlers return `true` to take an event, and the
  [one-taker rule](commands.md#one-taker-per-trigger) makes the order deterministic.
- Pass the clock **and** the timers: with `now` alone, a hold never fires.
- The frames' `t` is the hands' only clock: 67 ms apart is 15 frames a second.
- A fake clock does not flush promises: `await` what is asynchronous (`panels.ready`, `panels.save()`).

In this repository:

```sh
npm test            # node --test "test/*.test.ts"
npm run typecheck   # tsc --noEmit, examples included
npm run build       # tsc -p tsconfig.build.json → dist/
```

The tests cover the edge cases: `gestures.test.ts`, `commands.test.ts`, `layout-*`, `panels-*`, `grid-*` and `hands-*`
(drawn hands in `hands-fixtures.ts`).

---

<div align="center">

[← Relay](relay.md) &nbsp;·&nbsp; [Docs home](README.md) &nbsp;·&nbsp; [API reference →](api.md)

</div>
