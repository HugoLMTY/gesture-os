# Status and limits

GestureOS is at **0.8**, before 1.0. It runs in production in Teardown, a 3D electronics lab, and on a smart-home wall
screen. Here is what that covers, and what it does not.

## What can change

- **The API can still change** between minor versions. The [changelog](../CHANGELOG.md) says what moved.
- **The coming minor is published under the `next` tag** (`npm install gesture-os@next`), as release candidates. 0.9
  brings free pages (`gesture-os/space`, experimental) and drag and drop (`gesture-os/drag`).

## Limits today

- **One press per instance.** Two hands or several cursors are one `Gestures` instance each (`createPointerField` does
  that for you). Pinch, turn and swipe exist for a camera view (`gesture-os/view`) and for hands, not yet as gestures on
  any element.
- **Framework helpers for Vue only.** The cores are framework-free, so nothing ties them to Vue, but the glue for React
  or Svelte is yours to write, and it is not tested here.
- **Hands depend on the camera and the light.** The thresholds are tuned on a few setups. The detector is MediaPipe:
  you serve its model and its WASM yourself, but its 1.4.0 bundle also carries a call to a Google logging address
  (`odml.pa.googleapis.com`). Block it with a `connect-src` Content-Security-Policy if nothing may leave the page.
- **Gaze is experimental.** The [gaze guide](gaze.md) shows how a gaze you track yourself drives a virtual pointer:
  dwell to activate, dwell then look, an eye and two hands together. No eye tracker ships with the library, there is no
  `gesture-os/gaze` entry point, and nothing was measured with a real tracker.
- **No WebXR or headset adapter.** Hands come from a camera, a video stream or points sent by another device. The
  press model, the virtual pointers and the placement of screens are made for a spatial setup, but nothing here opens an
  XR session.

## What is tested

137 test files run with `node --test`, without a browser: the press logic, the geometry and the protocols. What a real
finger, a real camera or a real network does is checked by hand, in the applications.

## Requirements

Any modern browser at runtime, and Node 22 or later to run the tests. Two optional peers, only for the entry points that
use them: `vue` ^3.5 for the `*/vue` helpers, and `@mediapipe/tasks-vision` ^1.4 for the camera detector of
`gesture-os/hands` (loaded at the first `start()`).

## Not built yet

A dwell event for virtual pointers (`sticky` presses and `createGauge`
[cover it](virtual-pointer.md#holding-without-a-button) for now), a gaze entry point with its filter and its rest rule
(the [gaze guide](gaze.md#not-built-yet) lists what is missing), several pointers in one instance, picking helpers for
three.js, and controls for AI agents through the Model Context Protocol.

## Why "OS"?

As in ROS: not a kernel, the layer people touch. It does for a screen what a system does for a computer: input, windows,
a home with its applications, and the link between screens.
