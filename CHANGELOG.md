# Changelog

## Unreleased

- `gesture-os/hands` (no display): a common `HandFrame` format (21 points per hand, handedness after the camera mirror, depth, aspect, time) and the per-hand summary computed by GestureOS; sources (device camera, MJPEG stream, network push, iPhone Vision messages) that take the same path; MediaPipe `@mediapipe/tasks-vision` 1.4.0 as an optional peer dependency, imported at the first start, model and WASM addresses in the config (served by the app by default); no image leaves the page.
- One pose classifier from the landmarks (pinch, fist, open, L, point, thumbs-up, V); roles `hand` / `offhand` / `hands`, with `hands.dominant` `right` | `left` | `auto` (settable at runtime, sticky with a grace delay); events `<origin>:<gesture>` through `on()` (priority, single taker, `when.hand`); Teardown's view reader and HomeSku's wall reader become recognizers (`hands.use('view' | 'wall' | 'finder')`); the viewfinder drives a virtual pointer and a lowered index is a real `tap`.
- Config: a `hands` section (`dominant`, `graceMs`, `mirror`, `poses`, `holds`, `view`, `wall`, `mediapipe`) with `resolveHandsConfig` and `checkHandsConfig`; the core `checkConfig` accepts the `hands` key.
- `bindHands(hands, os)` (hands entry): hand events become command triggers (`"explode": ["explode:tap", "key:E", "hands:spread"]`), source `hand`, stream id per role, absolute measures (`x`, `y`, `distance`, `ratio`, `scale`, `turn`, `offset`, `steps`, `at`); `hands.on('*', ...)` is a catch-all with the usual priority and single-taker rules. The core imports nothing from hands.

## 0.4.0

- Commands, bindings and values in the core: `createCommands()` registers a function under a name; the new `bindings` config key says which triggers call it (`mouse:rightClick`, `touch2:tap`, `key:Mod+Z`, `hand:fist`, `undo:tap`...), layered like the rest (`resolveBindings`, `checkBindings`, `normalizeTrigger`, `parseTrigger`, `evalWhen`). One taker per trigger, ordered by modifiers, priority and registration, with `when`.
- A Gestures instance feeds the commands (tap, doubleTap with a tap fallback, hold, multiTap as `touchN:tap`, drag and holdDrag with ownership).
- Values: a continuous setting with one stream (`range`, `get`, `set`, `commit`, `snap`, `smooth`), single holder, `grab` for sliders, `run`, `watch`, `notify`, `snapshot`, `restore`.
- `attachKeys(target, os)`: keyboard adapter (Mod, exact modifiers, repeat rules, AZERTY digits).
- `gesture-os/panels`: `panelCommands(panels, os)` adds pin, collapse, open, close, toggle, reset, save, revert, rearrange and the `panel.opacity` value.
- Config: the `bindings` key is accepted and checked; `resolveConfig` ignores it.
- Panels demo: colours come from the shadcn CSS variables (`--card`, `--muted`, `--border`, `--ring`...) with the old values as fallbacks, plus a "Palette" select (Default, Teardown light, Teardown dark). README: new "Theme" section under Panels. The demo's icons are Lucide's (`lock`, `lock-open`, `x`), the only icon set for skins.

## 0.3.0 (2026-12-14)

- `gesture-os/panels`: framework-free floating panels (drag by the bar, edge snapping, resize, collapse, pin, opacity, close, automatic placement with `keepOut`, draft / save / revert through store adapters), DOM controller with `data-gos-*` attributes.
- `gesture-os/panels/vue`: `providePanels` / `usePanel` composables.
- Config: the `panels` section of `gesture-os.config.json` is read (min opacity, opacity step, margin…).
- First version shared by every app (Connect was on the `0.2.1-panels.0` prerelease, Teardown and HomeSku on 0.2.0).

## 0.2.0 (2026-12-13)

- Renamed gesture-kit to GestureOS (package `gesture-os`, `gesture-os/vite`, `gesture-os.config.json`, `virtual:gesture-os-config`).
