<div align="center">

<img src="media/brand/icons/apps.svg" width="72" alt="" />

# Apps

**The notion of an application on a screen: a contract, a registry, a lifecycle, embeds, claims and screen profiles. No DOM, no framework.**

<code>import { createApps } from 'gesture-os/apps'</code>

[Quick start](#quick-start) · [The contract](#the-contract) · [Lifecycle](#lifecycle) · [Two ways to draw](#two-ways-to-draw-an-application) · [Embeds](#embeds) · [Kiosk](#kiosk-a-base-application) · [Claims](#claims) · [Profiles](#screen-profiles) · [Snapshot](#snapshot-and-restore) · [The stage](#the-stage) · [System commands](#system-commands-and-claims) · [Handoff](#sending-an-app-to-another-screen) · [Vue](#vue) · [Events](#events) · [API](#api-reference)

</div>

---

`gesture-os/apps` is the core of what an *application* is for GestureOS: something you register once, open in front of
the others, pause, suspend and bring back, that is drawn into an element it is given, and that can claim some triggers
for itself. One application fills the screen (the **front**); others can live next to it as **embeds**.

The core (`createApps`) never touches the DOM: the host gives each run its element (`attach`), and a box function
(`options.box`) tells it how big that element is. Around it, four small layers, each in its own file and all
optional: [the stage](#the-stage) (a DOM element per run), [the system commands](#system-commands-and-claims) on the
commands layer, [a handoff view](#sending-an-app-to-another-screen) and [the Vue binding](#vue)
(`gesture-os/apps/vue`). A running demo is in `examples/apps/`.
An application can be published on npm for others to install: see [Community applications](community.md).

> Try it: `npm ci && npm run build`, serve the repository root (`npx serve .`) and open `/examples/apps/` (open the counter, go
> home, reopen it with its count, open the clock, switch to the kiosk profile).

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
| `sizes?` | `{ min?, max?, initial? }` boxes: what a window of a free page (`gesture-os/space`) may be. Kept as is, not validated. |
| `gl?` | `true`: the application holds a WebGL context (the space limits how many are mounted at once). |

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
- **Thumbnails**: `instance.thumbnail()` is asked when a front run is paused or an embed is suspended, never waited for (an embed's `capture()` asks for one on demand); a string of at most 64 KB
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
   `bind(run, null)` says the host dropped it: the core takes the instance's `snapshot()` first (when it has one), so
   what the instance knew is in `ctx.state` and in `apps.snapshot()` when it comes back. `ctx.state` is read live: a
   context taken before the run had any state sees it when it arrives. `attach` is still how the host tells the core which element the run
   lives in, so `ctx.box()` works.

Both end in the same `active` run.

## Embeds

`apps.embed(id, key, { role?, state? })` puts an application somewhere other than the front: a card in a grid, a window in a
scene, a backdrop. It returns a handle `{ run, setActive, attach, stop, snapshot, thumbnail, capture, suspend, wake }`.

- A run `<id>@<key>` with a free **role** name (`page` by default; `backdrop`, `scene-window`, anything but `front`).
- It never takes the front. It is `starting`, then `paused` once its element is attached, until `setActive(true)`.
- **Several embeds can be active at once**, each in its own element, with its own `ctx.box()`. Only the front is unique.
- Embeds do not count in `maxAlive`, and are not in `runs()` (use `embeds()`) nor in `snapshot()`.
- `state` is what `ctx.state` is when a **new** run first mounts; ignored for a run that exists.
- `snapshot()` is what the run would keep now (the instance's `snapshot()` while mounted, else the state kept); `thumbnail()` the last thumbnail; `capture()` asks the instance for one now and resolves with it, else with the last (after `CAPTURE_TIMEOUT` = 400 ms at the latest), `null` when stopped, never rejecting; `suspend()` unmounts the run and keeps both (a thumbnail is asked of the instance first); `wake()` mounts a suspended run again, paused unless active.
- `resize()` reads every box again and tells the instances whose box changed; `resize(run)` one only.

## Kiosk: a base application

A profile with `kiosk: '<id>'` names the **base application** of the screen (a game on a dedicated machine, say).

- It opens as soon as it is registered, it **cannot be closed** (`close` is refused, reason `kiosk`) and it is **never
  suspended**. A profile that becomes a kiosk live (`setProfile`) brings its base to the front when nothing is there; an
  application that is in front stays, over the base.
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

`apps.claims()` lists the triggers claimed now (sorted, the same array until the set changes), and the `claims` event
(`{ claims }`) fires when that set changes: another application came to the front, an active `page` embed started or
stopped, or `apps.update` changed some `claims`. Use it to refresh a hint line or a rebinding.

## Changing an application live

`apps.update(id, patch)` changes the display fields of a registered application: `name`, `icon`, `color` and `claims`
(`null` removes `icon`, `color` or `claims`; `id`, `mount` and `keepAlive` are not patchable). The definition object you
registered is changed in place, so `apps.get(id)` and `ctx.app` show it at once. It emits `update` (`{ id, app, changed }`,
the fields that really changed) and then `list`, so `useApps().list` follows. It answers `false` (and emits `refused`
`update`) for an unknown id, an invalid value or a definition that cannot be written (a frozen object); a patch that
changes nothing answers `true` and says nothing.

```ts
apps.update('notes', { name: 'Notes (2)', icon: 'file-text' })
apps.on('update', ({ id, changed }) => ...)
```

An application no longer needs a getter for a name that changes.

## Screen profiles

`PROFILES` are the starting points; `resolveProfile(base, ...layers)` builds a complete fresh one (layers are partial
profiles, invalid fields are ignored), `checkProfile(layer)` lists what is wrong.

| | `desktop` | `wall` | `tablet` | `phone` | `kiosk` |
|---|---|---|---|---|---|
| `grid` (columns × rows) | 8 × 6 | 6 × 12 | 6 × 8 | 4 × 6 | 6 × 8 |
| `unit` (`cells`, `share`) | 64, 0.75 | 54, 0.85 | 48, 0.75 | 24, 0.5 | 48, 0.75 |
| `maxAlive` | 4 | 3 | 3 | 2 | 2 (the base and one on top) |
| `edit` | yes | no | yes | yes | no |
| `home`, `switcher` | yes, yes | yes, yes | yes, yes | yes, yes | no, no |

`kiosk` (the id of the base application) and `idleMs` are `null` in all of them: you set them in a layer,
`resolveProfile('kiosk', { kiosk: 'game' })`. `setProfile(p)` changes the profile live. (`desktop`, for a screen with a mouse and windows, is new; its twin for free pages is `SPACE_PROFILES.desktop` of the experimental [`gesture-os/space`](space.md#profiles).)

## Snapshot and restore

`apps.snapshot()` gives `{ v: 1, front, runs: [{ app, state? }] }`: the front id and, per front run, the state its
instance gives (`snapshot()`), without thumbnails. `apps.restore(s)` reads it leniently (it never throws), closes what
ran, leaves every run `suspended` with its state and opens the front again. Register the applications first;
unknown ones are skipped (`refused`, reason `unknown`).

## The stage

`createAppStage(host, apps, options?)` is the DOM side for applications that draw into an element (`mount`). For every
run of the role (`front` by default, or the role of some embeds) that is not `suspended` it appends a `div` to `host`,
marked `data-gos-app="<run>"` and `data-gos-state="<state>"`, with `inert` unless the run is `active`, and tells the core
(`apps.attach(run, el)`). When the run is suspended or closed the child is removed and the run is detached
(`apps.attach(run, null)`). It returns its undo, which removes every child and stops watching.

```ts
import { createApps, createAppStage, elementBox } from 'gesture-os/apps'

const apps = createApps({ box: elementBox })       // the box of a run is its own element's
const off = createAppStage(document.querySelector('#stage')!, apps)
```

- **The box is the element's.** The stage watches the size of each child (`ResizeObserver` of `options.window` when it has
  one, else the global one) and calls `apps.resize(run)`; `elementBox(run, el)` measures `getBoundingClientRect()` and says
  `landscape` when the width is at least the height. A window resize that does not change a child changes nothing.
- **No style is written.** The page decides how children look: the usual rules are `position: absolute; inset: 0` for
  `[data-gos-app]` and `display: none` for `[data-gos-state="paused"]`. Children are appended once and never reordered, so
  a canvas or an iframe is never moved by a change of front.
- A stage per role: `createAppStage(backdrop, apps, { role: 'backdrop' })` shows the embeds of that role (`apps.embed(id, key, { role: 'backdrop' })`); give the embed its element with the stage, not with `embed.attach`.

## System commands and claims

`appCommands(apps, commands, options?)` puts the applications on the commands layer (`createCommands()`), under a prefix
(`app` by default). It binds nothing: the app writes the bindings.

| Command | Does |
|---|---|
| `app.open` (`args.id`) | `apps.open(id)` |
| `app.close` (`args.run`, default the front run) | `apps.close(run)` |
| `app.home` | `apps.home()` |
| `app.next`, `app.prev` | Opens the next or previous **running** application, in the order they were registered, wrapping; from home, the first or the last |
| `app.switcher` (`args.on`, default a toggle) | `apps.setSwitcher(…)` |
| choice `app.front` (with `choice: true`) | `home` and the registered ids: the choice is the front application |

```ts
import { createCommands } from 'gesture-os'
import { appCommands } from 'gesture-os/apps'

const os = createCommands({ bindings: { 'app.home': ['key:Escape'], 'app.next': ['key:Alt+Tab'] } })
const off = appCommands(apps, os, { always: ['key:Alt+F4'] })
os.run('app.open', { id: 'clock' })
```

**The application first, the system as a fallback, one way out kept.**

- An application's own commands (`ctx.command`) have the default priority and answer only while the run is `active`; the
  system commands have `priority` `-100`, so on a shared trigger the application is asked first and the system answers
  only when it says `false`.
- A trigger the front application **claims** (`claims`, see [Claims](#claims)) is never taken by the system commands:
  they answer `false` and the claim stands. `options.always` lists triggers that are taken anyway (an exit the user
  can always reach). The `run` trigger (`os.run`, a button) is never a claim.
- A request the core refuses (unknown id, closing the kiosk base, a screen without a switcher) is not taken (`false`).
- Under a `kiosk` profile `app.open` opens an application over the base and `app.home` goes back to the base: the way to
  settings pages on a screen with one application. `app.close` of the base and `app.switcher` are refused.
- The choice `app.front` is a setting of the bus, not a handler: a claim does not block it.

## Sending an app to another screen

`appView(apps, run)` gives an application in the shape a handoff view has (`kind`, `serialize`, `hydrate`, `preview`,
`close`), with structural types only: nothing of `gesture-os/handoff` is imported, so the two layers stay apart. `run` is
a run, or the id of a registered application that is not running. It is `null` when it is neither.

```ts
import { appView } from 'gesture-os/apps'

// the first argument is any object of yours that stands for the view: the stage's element, for example
handoff.register(stageEl, appView(apps, 'counter')!)   // kind 'app:counter'; serialize() → { app: 'counter', state }
```

- **Both screens register the view**: the one that sends it, and the one that receives it (a target only receives the
  kinds it registered). The receiving screen needs the application registered, not running: `hydrate` opens it.
- `serialize()` gives `{ app, state }`: the state is the instance's `snapshot()` (nothing for an embed, nothing for an
  application that is not running).
- `hydrate(content)` opens the application with that state (`apps.open(app, { state })`). It reads the content leniently and
  never rejects. An application that is already mounted there comes to the front and keeps its own state: the core only
  gives a state to a run that starts.
- `preview()` is the thumbnail the core kept (at most 64 KB, the limit of the handoff preview); `close()` closes the run (the
  kiosk base stays).

## Places: a zone of the application's layout

An application can draw things for a zone of the layout it belongs to (a dock, a rail, a strip, a launcher), for instance the handle
that drags the zone out of its window. `ctx.place(zone)` gives an `AppPlace` for that zone name; the stage (or any host) fills it.

```ts
const place = ctx.place('dock')
place.el                      // the host's element while the zone is out, null while it is in the application's own element
place.out                     // el !== null
place.can()                   // would the host take the zone out now (a placer is there, the layout allows it)
const g = place.grab({ at: { x, y }, rect: { x, y, width, height }, pointer?, pointerId?, layer? })   // null when refused
g?.move({ x, y }); g?.drop(); g?.cancel()
place.home()                  // ask the host to bring the zone back; false when it is not out or refused
place.on(() => {})            // told when el or can() may have changed; returns the function that stops
```

- Host side: `embed.place(zone, el)` gives the element of a zone (`null` takes it back); `embed.setPlacer(placer)` gives the
  functions `can`, `grab` and `home` (`AppPlacer`); a new placer notifies every place of the run.
- Without a host (no placer, `role: 'front'`, a dead run) the place is inert: `el` is null, `can()` is false, `grab` gives null.
- A floating panel of [`gesture-os/panels`](panels.md#leaving-the-host) uses it too: `createPanels({ place: ctx.place })` and `place: 'page'` in its definition make it the zone `panel:<id>`.
- Nothing throws and nothing is kept after the run stops. Vue: `useAppPlace(zone)` gives `{ el, out, can, grab, home }` (refs and functions), inert outside an application.

## Vue

`gesture-os/apps/vue` is the only file of this layer that imports `vue`.

```ts
import { provideApps, useApps, provideAppRun, useAppRun } from 'gesture-os/apps/vue'

// the shell
const apps = provideApps({ profile: PROFILES.wall, box: elementBox })   // destroyed with the scope; pass your own `Apps` to keep it
const { list, runs, embeds, front, switcher, profile } = useApps()        // in a descendant

// one application drawn by the renderer (a definition with no `mount`): the shell says which run, the component binds
provideAppRun('counter')
const { run, state, active, context } = useAppRun({ pause() {}, resume() {}, snapshot: () => ({ n }) }, { el: root })
```

- `provideApps(optionsOrApps)` returns the controller; one made here is destroyed with the scope, one you pass is yours.
- `useApps()` gives the registered `list`, the front `runs`, the `embeds`, the `front` id, the `switcher` and the `profile`
  as refs.
- `useAppRun(hooks?, { el? })` binds `hooks` as the run's instance when the component is mounted (`apps.bind(run, hooks)`;
  `unmount` is optional) and unbinds it when it goes (`apps.bind(run, null)`: the core keeps what it needs and the run waits
  for its component again). `state` and `active` follow the run, `context` is `apps.context(run)` (state kept, `box()`,
  `command`). With `el` (a ref or a getter) the element is attached to the core while it is set, so `ctx.box()` works.
  The run must exist when the component is mounted (the shell opened it).
- `useAppRun` throws when no `provideApps` / `provideAppRun` is above it. A component that can also be drawn outside an
  application uses **`useAppRunOrNull(hooks?, { el? })`**: the same, but `null` (and nothing bound) when there is no
  application above it. `useAppRun` keeps its type, so a component that is always inside one is not forced to test.

## Live

An application can be shown on several screens at once. Give `createApps` the places of `gesture-os/presence` and every
application gets `ctx.live`, its canvas (`places.app(id)`) with no `show` and no `destroy`, which the stage keeps:

```ts
const places = createPlaces({ presence, apps })          // reads which application is in front
const apps = createApps({ places })                      // structural: `{ app(id) }` is enough

apps.register({
  id: 'notes', name: 'Notes',
  mount(el, ctx) {
    const live = ctx.live                                 // null without `places`
    el.onpointermove = (e) => live?.cursor({ x: e.offsetX / el.clientWidth, y: e.offsetY / el.clientHeight })
    live?.cursor(null)                                    // when the pointer leaves
    live?.cursor({ x: 0.5, y: 0.5 }, { sub: 'n:42' })     // aimed at a part: published in 'app:notes/n:42' (`live.owns(space)` tells it is ours)
    const draft = live?.channel<{ text: string }>('draft')   // closed when the application is unmounted
    return { unmount() {} }
  },
})
```

`live.space` is `app:<id>`, `live.here()` the screens that have it in front (`{ id, name, color, self }`, me first, the same
array until something changes), `live.cursor(c)` takes 0..1 of the application's box. Channels follow the rules of
[Places](presence.md#places) and are closed at unmount; after it, `live` and its channels do nothing. An application writes no
glue. (`createApps` and `createPlaces` need each other: pass `{ app: (id) => places.app(id) }` when `places` is made second.)

## Events

`apps.on(type, fn)` returns its own undo. `list` (the registered applications, after one was registered or removed),
`runs` (the runs changed: states, thumbnails, additions), `front`
(`{ front, previous }`), `state` (`{ run, app, state, previous }`), `switcher`, `profile`, `error`
(`{ run, app, phase, error }`), `refused` (`{ what, id, reason }`), `update` (`{ id, app, changed }`) and `claims`
(`{ claims }`). A throwing listener never breaks the core.

## API reference

See [`gesture-os/apps`](api.md#gesture-osapps). The clock (`options.now`) is injectable; nothing happens at import time.
