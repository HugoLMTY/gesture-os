---
name: gesture-kit
description: Use before adding or changing any pointer/touch gesture or shortcut in an app that uses gesture-kit.
---

# gesture-kit: adding or changing a gesture

One press yields tap, hold, hold+drag (and plain drag) as events. Handlers are asked by priority; the first to return `true` takes the gesture.

1. Always go through `gestures.on(type, handler, opts)`. Never write `pointerdown` listeners or long-press timers by hand.
2. Before writing code, read the existing handlers: call `gestures.describe()` (or grep for `.on(`). State in your answer what the new gesture overlaps (same type, button, kind, mods) and which priority you chose and why.
3. Thresholds (tolerance, hold delay, double-tap timing) come only from config (`gesture-kit.config.json` / user settings via `resolveConfig`). Never hard-code them in a handler. A per-press hold delay is returned from a `'press'` handler as `{ holdMs }`.
4. Modifiers are event data (`e.mods`), not separate events. Use `opts.when` (`button`, `kind`, `mods`) as a cheap pre-filter, and read `e.mods` live inside drags.
5. Return `true` only when the handler actually takes the gesture. Return nothing or `false` to let lower priorities try. `'press'` and `'held'` are informational and never claimed.
6. Give every handler an `id` (e.g. `part.move`) and a `label` so help tables built from `describe()` stay correct.
7. Keep the computation pure (input: event data, output: new state or command) and cover it with `node --test`. Handlers stay thin.
8. Two-finger view math (pan, zoom, rotate) belongs to the view-gesture module, not to press handlers. A press handler only reacts to `multiTap` or `cancel` with `reason: 'multitouch'`.
9. Drags: `start` is where you claim; later `move`/`end` arrive only for the owner. Handle `e.cancelled` on `end` (undo, do not commit).
10. Unsubscribe with the function returned by `on(...)` when the owning component goes away.
11. Selection rectangle (marquee): gesture-kit only supplies the drag (`drag` or `holdDrag`, with `x0/y0/x/y/dx` and live `e.mods`); the rectangle itself belongs to the app. Every app keeps the same base:
    - **Direction picks the mode.** Dragged left to right (`e.x >= e.x0`), the rectangle takes what lies entirely inside it, drawn as a solid frame. Dragged right to left (`e.x < e.x0`), it takes everything it touches, drawn as a dashed frame in another colour (green in Strive apps).
    - Recompute the mode on every `move`, from the current `e.x` and `e.mods`, so going back across the start point or pressing a key mid-drag switches it live. The frame shows the switch immediately, and the preview of what will be taken follows it.
    - A modifier may force "touch" mode whatever the direction, when the app already uses one for it (Teardown's 3D view: Shift). Adding to the current selection is a different modifier (⌘/Ctrl, or Shift where Shift does not force the mode). Do not give one key both meanings in the same view.
    - Keep the mode decision and the hit test pure (e.g. `marqueeMode({ dx, mods }) → 'inside' | 'touch'`, `hits(rect, mode)`), covered by `node --test`.
    - On `end` with `e.cancelled` (Escape, blur, lost pointer), remove the rectangle and change nothing.
