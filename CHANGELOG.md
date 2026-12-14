# Changelog

## Unreleased

- `gesture-os/hands` (no display, no bindings): a common `HandFrame` format (21 points per hand, handedness after the camera mirror, depth, aspect, time) and the per-hand summary computed by GestureOS; sources (device camera, MJPEG stream, network push, iPhone Vision messages) that take the same path; MediaPipe `@mediapipe/tasks-vision` 1.4.0 as an optional peer dependency, imported at the first start, model and WASM addresses in the config (served by the app by default); no image leaves the page.
- One pose classifier from the landmarks (pinch, fist, open, L, point, thumbs-up, V); roles `hand` / `offhand` / `hands`, with `hands.dominant` `right` | `left` | `auto` (settable at runtime, sticky with a grace delay); events `<origin>:<gesture>` through `on()` (priority, single taker, `when.hand`); Teardown's view reader and HomeSku's wall reader become recognizers (`hands.use('view' | 'wall' | 'finder')`); the viewfinder drives a virtual pointer and a lowered index is a real `tap`.
- Config: a `hands` section (`dominant`, `graceMs`, `mirror`, `poses`, `holds`, `view`, `wall`, `mediapipe`) with `resolveHandsConfig` and `checkHandsConfig`; the core `checkConfig` accepts the `hands` key.

## 0.3.0 (2026-12-14)

- `gesture-os/panels`: framework-free floating panels (drag by the bar, edge snapping, resize, collapse, pin, opacity, close, automatic placement with `keepOut`, draft / save / revert through store adapters), DOM controller with `data-gos-*` attributes.
- `gesture-os/panels/vue`: `providePanels` / `usePanel` composables.
- Config: the `panels` section of `gesture-os.config.json` is read (min opacity, opacity step, margin…).
- First version shared by every app (Connect was on the `0.2.1-panels.0` prerelease, Teardown and HomeSku on 0.2.0).

## 0.2.0 (2026-12-13)

- Renamed gesture-kit to GestureOS (package `gesture-os`, `gesture-os/vite`, `gesture-os.config.json`, `virtual:gesture-os-config`).
