# Changelog

## Unreleased

- Panels demo: colours come from the shadcn CSS variables (`--card`, `--muted`, `--border`, `--ring`...) with the old values as fallbacks, plus a "Palette" select (Default, Teardown light, Teardown dark). README: new "Theme" section under Panels. The demo's icons are Lucide's (`lock`, `lock-open`, `x`), the only icon set for skins.

## 0.3.0 (2026-12-14)

- `gesture-os/panels`: framework-free floating panels (drag by the bar, edge snapping, resize, collapse, pin, opacity, close, automatic placement with `keepOut`, draft / save / revert through store adapters), DOM controller with `data-gos-*` attributes.
- `gesture-os/panels/vue`: `providePanels` / `usePanel` composables.
- Config: the `panels` section of `gesture-os.config.json` is read (min opacity, opacity step, margin…).
- First version shared by every app (Connect was on the `0.2.1-panels.0` prerelease, Teardown and HomeSku on 0.2.0).

## 0.2.0 (2026-12-13)

- Renamed gesture-kit to GestureOS (package `gesture-os`, `gesture-os/vite`, `gesture-os.config.json`, `virtual:gesture-os-config`).
