<div align="center">

<img src="media/brand/icons/apps.svg" width="72" alt="" />

# Apps

**The notion of an application on a screen: a contract, a registry, a lifecycle, embeds, claims and screen profiles. No DOM, no framework.**

<code>import { createApps } from 'gesture-os/apps'</code>

[Quick start](#quick-start) · [The contract](#the-contract) · [Lifecycle](#lifecycle) · [Two ways to draw](#two-ways-to-draw-an-application) · [Embeds](#embeds) · [Kiosk](#kiosk-a-base-application) · [Claims](#claims) · [Profiles](#screen-profiles) · [Snapshot](#snapshot-and-restore) · [Events](#events) · [API](#api-reference)

</div>

---

`gesture-os/apps` is the core of what an *application* is for GestureOS: something you register once, open in front of
the others, pause, suspend and bring back, that is drawn into an element it is given, and that can claim some triggers
for itself. One application fills the screen (the **front**); others can live next to it as **embeds**.

This module is the framework-free core only. It never touches the DOM: the host gives each run its element
(`attach`), and a box function (`options.box`) tells it how big that element is. Binding it to your commands
and to Vue comes in a later module; until then you wire `commands` and the rendering yourself, as below.

## Quick start

```ts
import { createApps, PROFILES } from 'gesture-os/apps'

const apps = createApps({
  profile: PROFILES.wall,
  commands: os,                                          // optional: what ctx.command registers on
  box: (run, el) => el ? { width: el.clientWidth, height: el.clientHeight, landscape: el.clientWidth >= el.clientHeight } : { width: 0, height: 0, landscape: false },
})

apps.register({
  id: 'clock',
  name: 'Clock',
  claims: ['key:Space'],
  mount(el, ctx) {
    const timer = setInterval(() => (el.textContent = new Date().toLocaleTimeString()), 1000)
    const off = ctx.command('clock.toggle', () => true)  // only answers while this run is active
    return {
      pause: () => clearInterval(timer),
      unmount: () => { clearInterval(timer); off() },
    }
  },
})

const opened = apps.open('clock')      // the run is `starting` until it has an element…
apps.attach('clock', document.querySelector('#stage'))   // …then mount(el, ctx) is called
await opened                           // true: the run is `active`
```

## The contract

An application is an `AppDefinition`:

| Field | |
|---|---|
| `id` | `[a-z0-9][a-z0-9-]{0,31}`. The run of a front application has the same name. |
| `name`, `icon?`, `color?` | For the host's launcher and switcher. |
| `mount?(el, ctx)` | Draws into `el` and returns an `AppInstance` (or a promise of one). Absent: see [two ways](#two-ways-to-draw-an-application). |
| `claims?` | Triggers the application takes for itself, see [claims](#claims). |
| `keepAlive?` | Default `true`. `false`: suspended as soon as it leaves the front. |

The instance it returns: `pause?`, `resume?`, `resize?(box)`, `snapshot?()`, `thumbnail?()` and the only required
one, `unmount()`. The `ctx` it receives:

| `ctx` | |
|---|---|
| `app`, `run`, `role` | Who it is. A front run is called `<id>`, an embed `<id>@<key>`. |
| `state` | What `snapshot()` returned when it was last suspended (or what `open(id, { state })` / `restore` gave); `undefined` for a fresh start. |
| `profile`, `services` | The screen profile (live) and whatever the host passed as `options.services` (your own object). |
| `box()` | The box **of this run's element**, never the window's. An application does not read `window.innerWidth`. |
| `command(name, handler, opts?)` | Registers on `options.commands`; the handler answers `false` unless this run is `active`; removed at unmount. |
| `home()`, `close()` | Ask the host to go home / close this run. |

## Lifecycle

```mermaid
stateDiagram-v2
  [*] --> starting: open / embed
  starting --> active: mounted (front, or embed set active)
  starting --> paused: mounted but not in front (embed not active)
  starting --> [*]: mount failed (error event), or cancelled
  active --> paused: another app opens, home(), setActive(false)
  paused --> active: open again, setActive(true)
  paused --> suspended: over maxAlive, keepAlive false, suspend()
  active --> suspended: element lost (attach null)
  suspended --> starting: open again (state comes back in ctx.state)
  active --> [*]: close()
  paused --> [*]: close()
```

- `open(B)` while A is in front: `A.pause()`, A is `paused`; B is `starting`; the core waits for `attach(run, el)` and
  calls `mount(el, ctx)`; B is `active` and the promise gives `true`. If `mount` throws or rejects: an `error` event,
  B is removed, A resumes and the promise gives `false`. Opening a run that is already front changes nothing.
- `home()` pauses the front; `front()` is `null`. `close()` unmounts the run and forgets it (no state kept); closing the
  front leaves no front.
- **`maxAlive`** (from the profile) counts the mounted `front` runs. Over it, the oldest paused one is **suspended**:
  `snapshot()`, `unmount()`, state `suspended`. Its state is kept and comes back as `ctx.state` when it is opened again.
  `keepAlive: false` suspends as soon as the application leaves the front.
- **Thumbnails**: `instance.thumbnail()` is asked when a front run is paused, never waited for; a string of at most 64 KB
  is kept in `AppRun.thumbnail`.
- **Nothing throws.** A failing `pause`, `snapshot`, `thumbnail`… is an `error` event; an unknown id, a refused request
  is a `refused` event (`reason`: `unknown`, `invalid`, `kiosk`, `switcher`, `role`, `state`, `front`, `mount`, `version`).
- A new element for a mounted run (`attach` with another element) remounts it with its state; `attach(run, null)`
  takes the instance away (state kept): the run is `starting` if it must be shown (the front, an embed that is wanted),
  else `suspended`.

## Two ways to draw an application

1. **`mount(el, ctx)`**: the core calls it when the run has an element. Use it for a plain DOM application.
2. **No `mount`, `bind(run, instance)`**: the host draws the application itself (a framework component, a
   three.js scene) and gives the instance back. `apps.context(run)` gives it the same `ctx` (state, box, commands).
   `bind(run, null)` says the host dropped it. `attach` is still how the host tells the core which element the run
   lives in, so `ctx.box()` works.

Both end in the same `active` run.

## Embeds

`apps.embed(id, key, { role? })` puts an application somewhere other than the front: a card in a grid, a window in a
scene, a backdrop. It returns a handle `{ run, setActive, attach, stop }`.

- A run `<id>@<key>` with a free **role** name (`page` by default; `backdrop`, `scene-window`, anything but `front`).
- It never takes the front. It is `starting`, then `paused` once its element is attached, until `setActive(true)`.
- **Several embeds can be active at once**, each in its own element, with its own `ctx.box()`. Only the front is unique.
- Embeds do not count in `maxAlive`, and are not in `runs()` (use `embeds()`) nor in `snapshot()`.
- `resize()` reads every box again and tells the instances whose box changed; `resize(run)` one only.

## Kiosk: a base application

A profile with `kiosk: '<id>'` names the **base application** of the screen (a game on a dedicated machine, say).

- It opens as soon as it is registered, it **cannot be closed** (`close` is refused, reason `kiosk`) and it is **never
  suspended**.
- Another registered application may open over it (`open` is accepted: settings pages, a Wi-Fi screen): the base is
  `paused` and stays mounted.
- **`home()` closes the application on top** and gives the front back to the base; it returns `false` when the base
  is already in front. `open(base)` does the same.
- An application opened over the base is closed (unmounted, no state kept) as soon as it leaves the front, whatever its
  `keepAlive`: opening a second one replaces the first. `front()` is never `null` once the base is open.
- A kiosk profile has `switcher: false`, so `setSwitcher(true)` is refused.

```mermaid
stateDiagram-v2
  [*] --> base_active: register(base)
  base_active --> base_paused: open(other)
  base_paused --> base_active: home() / close() / open(base)
  base_paused --> base_paused: open(another): the first one is closed
```

## Claims

`apps.claimed(trigger)` is `true` when the active front application, or an active `page` embed, lists the trigger in
its `claims`. Ask it from a binding's `when`, or before you run a global shortcut, so that an application's own keys
win while it is in front.

## Screen profiles

`PROFILES` are the starting points; `resolveProfile(base, ...layers)` builds a complete fresh one (layers are partial
profiles, invalid fields are ignored), `checkProfile(layer)` lists what is wrong.

| | `wall` | `tablet` | `phone` | `kiosk` |
|---|---|---|---|---|
| `grid` (columns × rows) | 6 × 12 | 6 × 8 | 4 × 6 | 6 × 8 |
| `unit` (`cells`, `share`) | 54, 0.85 | 48, 0.75 | 24, 0.5 | 48, 0.75 |
| `maxAlive` | 3 | 3 | 2 | 2 (the base and one on top) |
| `edit` | no | yes | yes | no |
| `home`, `switcher` | yes, yes | yes, yes | yes, yes | no, no |

`kiosk` (the id of the base application) and `idleMs` are `null` in all of them: you set them in a layer,
`resolveProfile('kiosk', { kiosk: 'game' })`. `setProfile(p)` changes the profile live.

## Snapshot and restore

`apps.snapshot()` gives `{ v: 1, front, runs: [{ app, state? }] }`: the front id and, per front run, the state its
instance gives (`snapshot()`), without thumbnails. `apps.restore(s)` reads it leniently (it never throws), closes what
ran, leaves every run `suspended` with its state and opens the front again. Register the applications first;
unknown ones are skipped (`refused`, reason `unknown`).

## Events

`apps.on(type, fn)` returns its own undo. `runs` (the list changed: states, thumbnails, additions), `front`
(`{ front, previous }`), `state` (`{ run, app, state, previous }`), `switcher`, `profile`, `error`
(`{ run, app, phase, error }`) and `refused` (`{ what, id, reason }`). A throwing listener never breaks the core.

## API reference

See [`gesture-os/apps`](api.md#gesture-osapps). The clock (`options.now`) is injectable; nothing happens at import time.
