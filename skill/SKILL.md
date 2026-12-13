---
name: gesture-kit
description: Use before adding or changing any pointer/touch gesture or shortcut in an app that uses gesture-kit.
---

# gesture-kit: adding or changing a gesture

One press yields tap, hold, hold+drag (and plain drag) as events. Handlers are asked by priority; the first to return `true` takes the gesture.

1. Always go through `gestures.on(type, handler, opts)`. Never write `pointerdown` listeners or long-press timers by hand.
2. Before writing code, read the existing handlers: call `gestures.describe()` (or grep for `.on(`). State in your answer what the new gesture overlaps (same type, button, kind, mods) and which priority you chose and why.
3. Thresholds (tolerance, hold delay, double-tap timing) come only from config (`gesture-kit.config.json` / user settings via `resolveConfig`). Never hard-code them in a handler. Separate long-press tolerances: `press.holdPx` / `holdTouchPx` (null = tap tolerance); `press.holdDragPx` (null = tap tolerance, 0 = a held object drags from the first pixel). `attach(..., { blurCancels: false })` ignores window blur. A per-press hold delay is returned from a `'press'` handler as `{ holdMs }`.
4. Modifiers are event data (`e.mods`), not separate events. Use `opts.when` (`button`, `kind`, `mods`) as a cheap pre-filter, and read `e.mods` live inside drags.
5. Return `true` only when the handler actually takes the gesture. Return nothing or `false` to let lower priorities try. `'press'` and `'held'` are informational and never claimed.
6. Give every handler an `id` (e.g. `part.move`) and a `label` so help tables built from `describe()` stay correct.
7. Keep the computation pure (input: event data, output: new state or command) and cover it with `node --test`. Handlers stay thin.
8. Two-finger view math (pan, zoom, rotate) belongs to the view-gesture module, not to press handlers. A press handler only reacts to `multiTap` or `cancel` with `reason: 'multitouch'`.
9. Drags: `start` is where you claim; later `move`/`end` arrive only for the owner. Handle `e.cancelled` on `end` (undo, do not commit).
10. Unsubscribe with the function returned by `on(...)` when the owning component goes away.
11. Selection rectangle: gesture-kit supplies the drag (`drag` or `holdDrag`) and the pure `marquee()`; drawing and the objects' hit test stay in the app.
    - Never hand-roll the rectangle or its mode: `const m = marquee(e, cfg.marquee)` with `cfg = resolveConfig(...)`. Rightward = whole objects inside, solid frame; leftward or Shift = objects touched, distinct look (dashed green in Strive apps). Which of direction/Shift counts is the per-app `marquee.crossing` config, never hard-coded.
    - Recompute `m` on every `move` from the event, so crossing back over the start point or pressing Shift mid-drag switches the frame and the preview live.
    - A key never means both "crossing" and "add to selection" in the same view: if Shift adds, set `marquee.crossing` to `'leftward'`; add with another key otherwise.
    - Hit-test screen boxes with `marqueeTakes(m, box)` (or `rectContains` / `rectIntersects`); an `m.empty` rectangle takes nothing.
    - On `end` with `e.cancelled` (Escape, blur, lost pointer), remove the rectangle and change nothing.
12. A progress ring or bar for a long press = a `holdProgress` handler (draw on `start`/`move`, remove on `end`, read `e.progress`/`e.elapsed`), never a local timer or `requestAnimationFrame` loop. Cancelling a press when the pointer leaves its target = return `{ inside }` (e.g. `insideOf(el)`) from a `'press'` handler, not a `pointerleave` listener.
13. A non-mouse cursor (hand tracking, gamepad, game character) goes through `createVirtualPointer(gestures, ...)` (`move`, `down`, `up`, `cancel`), never by calling handlers directly or faking DOM events.
