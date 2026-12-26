<div align="center">

<img src="media/brand/icons/apps.svg" width="72" alt="" />

# Apps

**The notion of an application on a screen: a contract, a registry, a lifecycle, embeds, claims and screen profiles. No DOM, no framework.**

<code>import { createApps } from 'gesture-os/apps'</code>

[Minimal](#minimal) · [Step by step](#step-by-step) · [Complete example](#complete-example) · [With Mastok](#with-mastok) · [Reference](#reference) · [Rules and limits](#rules-and-limits)

</div>

---

`gesture-os/apps` is for things you register once, open in front of each other, pause, suspend and bring back, each
drawn into an element it is given; the core never touches the DOM. One application fills the screen (the **front**); others can live beside it as
**embeds**. It draws no launcher and no switcher, and it is a lifecycle, not a sandbox: applications run in your page.
An application can be published on npm for others to install: see [Community applications](community.md).

> [!TIP]
> To try it, run `npm ci && npm run build`, serve the repository root (`npx serve .`) and open
> [`/examples/apps/`](../examples/apps/): open the counter, go home, reopen it with its count, switch to the kiosk
> profile.

## Minimal

<!-- example: apps/minimal -->
```ts
import { createApps, createAppStage, elementBox } from 'gesture-os/apps'

const apps = createApps({ box: elementBox })            // an application's box is its own element's
createAppStage(hostEl, apps)                            // the stage makes one element per open application

apps.register({
  id: 'clock',
  name: 'Clock',
  mount(el) {
    const timer = setInterval(() => (el.textContent = new Date().toLocaleTimeString()), 1000)
    return { unmount: () => clearInterval(timer) }      // the only required hook
  },
})

apps.open('clock')
```
<details>
<summary>With Mastok</summary>

```vue
<script setup lang="ts">
import { defineComponent, h, onBeforeUnmount, ref } from 'vue'
import { provideApps } from 'gesture-os/apps/vue'
import { MAppStage, vueApp } from 'mastok/apps'

const Clock = defineComponent(() => {
  const time = ref('')
  const timer = setInterval(() => (time.value = new Date().toLocaleTimeString()), 1000)
  onBeforeUnmount(() => clearInterval(timer))
  return () => h('p', time.value)
})

const apps = provideApps()
apps.register(vueApp({ id: 'clock', name: 'Clock', component: Clock }))
apps.open('clock')
</script>

<template>
  <div style="height: 400px">
    <MAppStage />
  </div>
</template>
```

</details>
<!-- /example -->

```css
#apps { position: relative; height: 400px }
[data-gos-app] { position: absolute; inset: 0 }
[data-gos-state="paused"] { display: none }
```

The stage writes no style: the two `data-gos` rules are the usual ones.

## Step by step

### Lifecycle

<!-- example: apps/lifecycle -->
```ts
apps.register({
  id: 'counter',
  name: 'Counter',
  keepAlive: true,                                       // the default; false: suspended when it leaves the front
  mount(el, ctx) {
    let n = (ctx.state as number | undefined) ?? 0       // what snapshot() gave the last time
    const tick = () => (el.textContent = String(++n))
    let stop = startTicking(tick)
    return {
      pause: () => stop(),                               // another application came in front, or home
      resume: () => (stop = startTicking(tick)),
      snapshot: () => n,                                 // kept when the run is suspended
      thumbnail: () => drawThumbnail(n),                 // asked when the run is paused
      unmount: () => stop(),
    }
  },
})

await apps.open('counter')      // true: the run is `active`
apps.home()                     // `paused`: still mounted, `apps.front()` is null
await apps.open('counter')      // `active` again
apps.home()
await apps.suspend('counter')   // `suspended`: snapshot(), unmount(); opening it again gives the state back
await apps.close('counter')     // gone, and its state with it
```
<!-- /example -->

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

The profile's `maxAlive` counts the mounted front runs: over it, the oldest paused one is suspended.

### Its own size

<!-- example: apps/box -->
```ts
apps.register({
  id: 'map',
  name: 'Map',
  mount(el, ctx) {
    // the box of this application's element, never the window's
    const draw = () => (el.textContent = ctx.box().landscape ? 'wide' : 'tall')
    draw()
    return {
      resize: draw,                     // called only when the box changed
      unmount: () => (el.textContent = ''),
    }
  },
})
```
<!-- /example -->

### Home, launcher and switcher

The core keeps the list and the switcher's open state; you draw both.

<!-- example: apps/switcher -->
```ts
const button = (text: string, onclick: () => void) => {
  const b = document.createElement('button')
  b.textContent = text
  b.onclick = onclick
  return b
}
const nameOf = (id: string) => apps.get(id)?.name ?? id

const draw = () => {
  launcher.replaceChildren(...apps.list().map((app) => button(app.name, () => apps.open(app.id))))
  switcherEl.hidden = !apps.switcher
  switcherEl.replaceChildren(...apps.runs().map((run) => {          // the most recent first
    const card = document.createElement('div')
    card.append(button(nameOf(run.app), () => apps.open(run.app)), button('Close', () => apps.close(run.run)))
    return card
  }))
}
apps.on('list', draw)
apps.on('runs', draw)
apps.on('switcher', draw)
draw()

homeButton.onclick = () => apps.home()
recentButton.onclick = () => apps.setSwitcher(!apps.switcher)      // `open` and `home` close it
```
<details>
<summary>With Mastok</summary>

```vue
<script setup lang="ts">
import { defineComponent, h, shallowRef } from 'vue'
import { provideApps } from 'gesture-os/apps/vue'
import { MAppIcon, MAppStage, MAppSwitcher, vueApp } from 'mastok/apps'

const Page = (text: string) => defineComponent(() => () => h('p', text))

const apps = provideApps()
apps.register(vueApp({ id: 'notes', name: 'Notes', icon: 'notebook', component: Page('Notes') }))
apps.register(vueApp({ id: 'timer', name: 'Timer', icon: 'timer', component: Page('Timer') }))
// `useApps()` gives these as refs in a descendant; here, in the component that provides, follow the events
const list = shallowRef(apps.list())
const front = shallowRef(apps.front())
apps.on('list', (now) => (list.value = now))
apps.on('front', (e) => (front.value = e.front))
</script>

<template>
  <div style="position: relative; height: 500px">
    <nav style="display: flex; gap: 16px">
      <MAppIcon v-for="app in list" :key="app.id" :app="app" @open="apps.open(app.id)" />
      <button type="button" @click="apps.setSwitcher(true)">Open applications</button>
    </nav>
    <div style="position: relative; height: 400px">
      <MAppStage />
    </div>
    <button v-if="front" type="button" @click="apps.home()">Home</button>
    <MAppSwitcher />
  </div>
</template>
```

</details>
<!-- /example -->

### Claims

An application can keep some triggers for itself while it is in front, or while a `page` embed of it is active.

<!-- example: apps/claims -->
```ts
apps.register({
  id: 'player',
  name: 'Player',
  claims: ['key:Space'],                 // kept for itself while it is in front
  mount(el, ctx) {
    let playing = false
    // answers only while this run is active, and is removed at unmount
    ctx.command('media.toggle', () => { playing = !playing; el.textContent = playing ? '▶' : '⏸'; return true })
    return { unmount() {} }
  },
})

// a shortcut of your own stands aside for the application in front
os.command('search.open', (e) => (e.trigger && apps.claimed(e.trigger) ? false : true))

apps.on('claims', ({ claims }) => {      // the front changed, an embed started or stopped, or `claims` were updated
  hint.textContent = claims.length ? `Kept by the application: ${claims.join(', ')}` : ''
})
```
<!-- /example -->

### System commands

`appCommands` puts open, close, home, next, previous and the switcher on the
[commands layer](commands.md). The application answers a shared trigger first, the system is the fallback.

<!-- example: apps/commands -->
```ts
import { attachKeys, createCommands } from 'gesture-os'
import { appCommands } from 'gesture-os/apps'

const os = createCommands({
  bindings: { 'app.home': ['key:Escape'], 'app.next': ['key:Alt+ArrowRight'], 'app.switcher': ['key:F2'] },  // none are added for you
})
const off = appCommands(apps, os, {
  always: ['key:Escape'],        // taken even when the application in front claims it: the way out
  choice: true,                  // the choice app.front: `home` and the registered ids
})
attachKeys(window, os)

os.run('app.open', { id: 'clock' })
export const stop = () => off()
```
<!-- /example -->

### Changing an application live

<!-- example: apps/update -->
```ts
apps.on('list', drawLauncher)                        // fires after `update` too
apps.on('update', ({ id, changed }) => console.log(id, changed))

apps.update('notes', { name: 'Notes (2)', icon: 'file-text' })   // true; the definition object is changed in place
apps.update('notes', { color: null })                            // null removes icon, color or claims
apps.update('nothing', { name: 'x' })                            // false, and a `refused` event
```
<!-- /example -->

### Embeds

An embed puts an application somewhere other than the front: a card, a window, a backdrop.

<!-- example: apps/embeds -->
```ts
import { createAppStage } from 'gesture-os/apps'

// one embed, its element given by hand
const small = apps.embed('clock', 'card', { role: 'page' })     // run `clock@card`
const ready = new Promise<void>((resolve) => {                  // the mount is asynchronous
  const off = apps.on('state', ({ run, state }) => {
    if (run === small.run && state === 'active') { off(); resolve() }
  })
})
small.attach(card)                                              // mounted, `paused`
small.setActive(true)                                           // `active`; several embeds can be

// or a stage per role, which gives each embed of that role its element
createAppStage(backdrop, apps, { role: 'backdrop' })
apps.embed('clock', 'wall', { role: 'backdrop', state: { dim: true } }).setActive(true)

await ready                                                     // before that, there is nothing to capture
const shot = await small.capture()                              // a thumbnail now, else the last kept, else null
if (shot) preview.src = shot
small.suspend()                                                 // unmounted, state and thumbnail kept
small.wake()
small.stop()                                                    // gone
```
<details>
<summary>With Mastok</summary>

```vue
<script setup lang="ts">
import { defineComponent, h } from 'vue'
import { provideApps } from 'gesture-os/apps/vue'
import { MAppStage, vueApp } from 'mastok/apps'

const Sky = defineComponent(() => () => h('p', 'A moving sky'))

const apps = provideApps()
apps.register(vueApp({ id: 'sky', name: 'Sky', component: Sky }))
apps.embed('sky', 'wall', { role: 'backdrop' }).setActive(true)
</script>

<template>
  <div style="position: relative; height: 400px">
    <MAppStage role="backdrop" />
  </div>
</template>
```

</details>
<!-- /example -->

### Errors and refusals

Nothing throws: a failing hook is an `error` event, a request that cannot be done is a `refused` event.

<!-- example: apps/errors -->
```ts
apps.on('error', ({ app, phase, error }) => report(`${app}: ${phase} failed: ${String(error)}`))
apps.on('refused', ({ what, id, reason }) => report(`${what} ${id}: ${reason}`))

apps.register({ id: 'broken', name: 'Broken', mount: () => { throw new Error('no network') } })
await apps.open('broken')     // false, after an `error` of phase `mount`; the previous application resumes
await apps.open('nothing')    // false, after `refused` { what: 'open', reason: 'unknown' }
```
<!-- /example -->

### Screen profiles

A profile says what kind of screen this is. Start from a name and add your own layers.

<!-- example: apps/profiles -->
```ts
import { checkProfile, createApps, resolveProfile } from 'gesture-os/apps'

for (const message of checkProfile(appFile)) warn(message)

const screen = () => resolveProfile(phoneQuery.matches ? 'phone' : 'tablet', appFile)   // base, then layers
const apps = createApps({ profile: screen() })

phoneQuery.onchange = () => apps.setProfile(screen())                                   // live
apps.on('profile', (profile) => console.log(profile.id, profile.maxAlive))
```
<!-- /example -->

| | `desktop` | `wall` | `tablet` | `phone` | `kiosk` |
|---|---|---|---|---|---|
| `grid` (columns × rows) | 8 × 6 | 6 × 12 | 6 × 8 | 4 × 6 | 6 × 8 |
| `unit` (`cells`, `share`) | 64, 0.75 | 54, 0.85 | 48, 0.75 | 24, 0.5 | 48, 0.75 |
| `maxAlive` | 4 | 3 | 3 | 2 | 2 |
| `edit` | yes | no | yes | yes | no |
| `home`, `switcher` | yes, yes | yes, yes | yes, yes | yes, yes | no, no |

`kiosk` and `idleMs` are `null` in all of them. `createApps` uses `tablet` by default. The twin of `desktop` for free
pages is `SPACE_PROFILES.desktop` of the experimental [`gesture-os/space`](space.md#profiles).

### Kiosk: a base application

A profile with `kiosk: '<id>'` names the base application of the screen, a game on a dedicated machine for instance.

<!-- example: apps/kiosk -->
```ts
import { createApps, createAppStage, resolveProfile } from 'gesture-os/apps'

const apps = createApps({ profile: resolveProfile('kiosk', { kiosk: 'game' }) })
createAppStage(hostEl, apps)
apps.register(game)                  // the base: opened at once
apps.register(settingsApp)

await apps.open('settings')          // over the base, which is paused and stays mounted
apps.home()                          // closes `settings`: the base is in front again
await apps.close('game')             // false: refused, reason `kiosk`
```
<!-- /example -->

```mermaid
stateDiagram-v2
  [*] --> base_active: register(base)
  base_active --> base_paused: open(other)
  base_paused --> base_active: home() / close() / open(base)
  base_paused --> base_paused: open(another): the first one is closed
```

- The base opens as soon as it is registered, cannot be closed and is never suspended. `front()` is then never `null`.
- An application over the base is closed, its state forgotten, as soon as it leaves the front, whatever its `keepAlive`.
- `home()` returns `false` when the base is already in front.
- `setProfile` to a kiosk brings the base forward when nothing is in front; an application in front stays over it.

### Save and restore

<!-- example: apps/snapshot -->
```ts
const saved = localStorage.getItem('apps')
if (saved) apps.restore(JSON.parse(saved))     // every run suspended with its state; the front one is opened

const save = () => localStorage.setItem('apps', JSON.stringify(apps.snapshot()))   // { v: 1, front, runs: [{ app, state }] }
apps.on('front', save)
window.addEventListener('pagehide', save)      // the state inside the front application changes without an event
```
<!-- /example -->

### Vue

An application can be a component: give it no `mount`, and bind its hooks from inside with `useAppRun`.

<!-- example: apps/vue -->
```ts
import { createApp, defineComponent, h, ref, shallowRef } from 'vue'
import { provideAppRun, provideApps, useApps, useAppRun } from 'gesture-os/apps/vue'

// an application drawn by Vue: a definition with no `mount`, and the component binds its own hooks
const Counter = defineComponent(() => {
  const root = shallowRef<HTMLElement | null>(null)
  const n = ref(0)
  const { active, context } = useAppRun({ snapshot: () => n.value }, { el: root })
  n.value = (context.value?.state as number | undefined) ?? 0
  return () => h('button', { ref: root, disabled: !active.value, onClick: () => n.value++ }, n.value)
})

// says which run the component below draws
const Run = defineComponent({
  props: { run: { type: String, required: true } },
  setup(props) {
    provideAppRun(props.run)
    return () => h(Counter)
  },
})

const Front = defineComponent(() => {
  const { front } = useApps()
  return () => (front.value ? h(Run, { key: front.value, run: front.value }) : h('p', 'Home'))
})

createApp(defineComponent(() => {
  const apps = provideApps()                     // destroyed with the component
  apps.register({ id: 'counter', name: 'Counter' })
  apps.open('counter')
  return () => h(Front)
})).mount(host)
```
<details>
<summary>With Mastok</summary>

```vue
<script setup lang="ts">
import { defineComponent, h, ref } from 'vue'
import { provideApps, useAppRun } from 'gesture-os/apps/vue'
import { MAppStage, vueApp } from 'mastok/apps'

const Counter = defineComponent({
  props: { active: Boolean, step: { type: Number, default: 1 } },
  setup(props) {
    const n = ref(0)
    const { context } = useAppRun({ snapshot: () => n.value })
    n.value = (context.value?.state as number | undefined) ?? 0
    return () => h('button', { disabled: !props.active, onClick: () => (n.value += props.step) }, n.value)
  },
})

const apps = provideApps()
// MAppStage draws the component, and gives it `active` and your `props(run)`
apps.register(vueApp({ id: 'counter', name: 'Counter', component: Counter, props: () => ({ step: 5 }) }))
apps.open('counter')
</script>

<template>
  <div style="height: 400px">
    <MAppStage />
  </div>
</template>
```

</details>
<!-- /example -->

### Sending an app to another screen

`appView` gives an application the shape of a [handoff](handoff.md) view.

<!-- example: apps/handoff -->
```ts
import { appView } from 'gesture-os/apps'

const view = appView(apps, 'counter')              // a run, or a registered id; null when neither
if (view) handoff.register(launcherEl, view)       // kind 'app:counter', on the sender and on the receiver

view?.serialize()                                  // { app: 'counter', state }
```
<!-- /example -->

- Both screens register the view. The receiver needs the application registered, not running: `hydrate` opens it.
- An application already mounted there comes to the front and keeps its own state.

### Places: a zone of the application's layout

An application can let a zone of its layout (a dock, a rail, a launcher) be drawn by the host, outside its own element.

<!-- example: apps/places -->
```ts
export const player: AppDefinition = {
  id: 'player',
  name: 'Player',
  mount(el, ctx) {
    const place = ctx.place('dock')                 // a zone of the application's layout
    const own = el.appendChild(document.createElement('nav'))
    const draw = () => drawDock(place.el ?? own)    // the host's element while the zone is out
    const stop = place.on(draw)                     // told when `el` or `can()` may have changed
    own.onpointerdown = (e) => {
      if (!place.can()) return
      const { x, y, width, height } = own.getBoundingClientRect()
      const grab = place.grab({ at: { x: e.clientX, y: e.clientY }, rect: { x, y, width, height }, pointerId: e.pointerId })
      if (!grab) return                             // with a pointerId, a host that listens to pointers carries it
    }
    draw()
    return { unmount: stop }
  },
}

// the host side
embed.setPlacer({
  can: (zone) => zone === 'dock',
  grab(zone) {
    const end = new AbortController()             // a real host would follow the pointer in `move`
    const drag = {
      move() {},
      drop: () => { end.abort(); embed.place(zone, dockEl); return true },
      cancel: () => end.abort(),
    }
    addEventListener('pointerup', () => drag.drop(), { signal: end.signal })        // released: the host takes it
    addEventListener('pointercancel', () => drag.cancel(), { signal: end.signal })
    return drag
  },
  home: (zone) => { embed.place(zone, null); return true },
})
```
<!-- /example -->

A floating panel of [`gesture-os/panels`](panels.md#leaving-the-host) does this itself:
`createPanels({ place: ctx.place })` and `place: 'page'` in the panel's definition make it the zone `panel:<id>`.

### Shown on several screens

Give `createApps` the places of [presence](presence.md#places) and each application gets `ctx.live`: who shows it,
their cursors, and shared channels.

<!-- example: apps/live -->
```ts
import { createApps } from 'gesture-os/apps'
import { createPlaces, type Places } from 'gesture-os/presence'

let places: Places
const apps = createApps({ places: { app: (id) => places.app(id) } })   // the two need each other
places = createPlaces({ presence, apps })                              // reads which application is in front

apps.register({
  id: 'notes',
  name: 'Notes',
  mount(el, ctx) {
    const live = ctx.live                                  // null without `places`
    el.onpointermove = (e) => live?.cursor({ x: e.offsetX / el.clientWidth, y: e.offsetY / el.clientHeight })
    el.onpointerleave = () => live?.cursor(null)
    const draft = live?.channel<{ text: string }>('draft')  // closed when the application is unmounted
    draft?.on('state', ({ state }) => (el.textContent = state.text ?? ''))
    el.onclick = () => draft?.set({ text: `${live?.here().length} screens` })
    return { unmount() {} }
  },
})
```
<!-- /example -->

### Drawing it yourself, without `mount`

For a renderer that is not the DOM's or Vue's, for instance a 3D scene you build.

<!-- example: apps/bind -->
```ts
apps.register({ id: 'viewer', name: 'Viewer' })      // no `mount`: you draw it

await Promise.race([apps.open('viewer'), null])      // `starting` until an instance is bound
const ctx = apps.context('viewer')!                  // the same ctx `mount` receives
apps.attach('viewer', sceneEl)                       // so that ctx.box() measures this element
const scene = buildScene(sceneEl, ctx.state)
apps.bind('viewer', {
  pause: () => scene.pause(),
  resume: () => scene.resume(),
  snapshot: () => scene.camera(),
  unmount: () => scene.dispose(),
})                                                   // `active`

// when you drop the drawing yourself: snapshot() is read first, unmount() is not called
apps.bind('viewer', null)
scene.dispose()
```
<!-- /example -->

### Without the stage

The stage is optional: give each run its element with `attach`.

<!-- example: apps/without-stage -->
```ts
import { createApps, PROFILES } from 'gesture-os/apps'

const apps = createApps({ profile: PROFILES.wall, commands: os })

apps.register({
  id: 'clock',
  name: 'Clock',
  claims: ['key:Space'],                                // what the application keeps for itself when in front
  mount(el, ctx) {
    const timer = setInterval(() => (el.textContent = new Date().toLocaleTimeString()), 1000)
    const off = ctx.command('clock.toggle', () => true) // answers only while the application is active
    return {
      pause: () => clearInterval(timer),
      unmount: () => { clearInterval(timer); off() },
    }
  },
})

const opened = apps.open('clock')
apps.attach('clock', stageEl)                           // without createAppStage: you give the element
await opened
```
<!-- /example -->

## Complete example

A launcher, home, a switcher, keys, a remembered state and messages for what fails.

<!-- example: apps/complete -->
```ts
import { attachKeys, createCommands } from 'gesture-os'
import { appCommands, createApps, createAppStage, elementBox, resolveProfile } from 'gesture-os/apps'

const os = createCommands({ bindings: { 'app.home': ['key:Escape'], 'app.switcher': ['key:F2'] } })
const apps = createApps({ profile: resolveProfile('tablet', settings), box: elementBox, commands: os })
const cleanup: (() => void)[] = [createAppStage(hostEl, apps), appCommands(apps, os, { always: ['key:Escape'] }), attachKeys(window, os)]

apps.on('error', ({ app, phase }) => report(`${app}: ${phase} failed`))
apps.on('refused', ({ what, id, reason }) => report(`${what} ${id}: ${reason}`))

const button = (text: string, onclick: () => void) => {
  const b = document.createElement('button')
  b.textContent = text
  b.onclick = onclick
  return b
}
const draw = () => {
  launcher.replaceChildren(...apps.list().map((app) => button(app.name, () => apps.open(app.id))))
  homeButton.hidden = apps.front() === null
  switcherEl.hidden = !apps.switcher
  switcherEl.replaceChildren(...apps.runs().map((run) => button(apps.get(run.app)?.name ?? run.app, () => apps.open(run.app))))
}
for (const type of ['list', 'runs', 'front', 'switcher'] as const) cleanup.push(apps.on(type, draw))
homeButton.onclick = () => apps.home()
recentButton.onclick = () => apps.setSwitcher(!apps.switcher)

for (const app of APPS) apps.register(app)
draw()

const saved = localStorage.getItem('apps')
if (saved) apps.restore(JSON.parse(saved))
const save = () => localStorage.setItem('apps', JSON.stringify(apps.snapshot()))
apps.on('front', save)
window.addEventListener('pagehide', save)
cleanup.push(() => window.removeEventListener('pagehide', save))

export function stop() {
  for (const off of cleanup) off()
  apps.destroy()
}
```
<details>
<summary>With Mastok</summary>

```vue
<script setup lang="ts">
import { onBeforeUnmount, shallowRef } from 'vue'
import { attachKeys, createCommands } from 'gesture-os'
import { appCommands, resolveProfile } from 'gesture-os/apps'
import { provideApps } from 'gesture-os/apps/vue'
import { MAppIcon, MAppStage, MAppSwitcher, type VueAppDefinition } from 'mastok/apps'

const { definitions, settings } = defineProps<{ definitions: VueAppDefinition[]; settings: unknown }>()

const os = createCommands({ bindings: { 'app.home': ['key:Escape'], 'app.switcher': ['key:F2'] } })
const apps = provideApps({ profile: resolveProfile('tablet', settings), commands: os })
const off = [appCommands(apps, os, { always: ['key:Escape'] }), attachKeys(window, os)]

apps.on('error', ({ app, phase }) => console.error(`${app}: ${phase} failed`))
for (const app of definitions) apps.register(app)

// `useApps()` gives these as refs in a descendant; here, in the component that provides, follow the events
const list = shallowRef(apps.list())
const front = shallowRef(apps.front())
apps.on('list', (now) => (list.value = now))
apps.on('front', (e) => (front.value = e.front))

const saved = localStorage.getItem('apps')
if (saved) apps.restore(JSON.parse(saved))
const save = () => localStorage.setItem('apps', JSON.stringify(apps.snapshot()))
apps.on('front', save)
window.addEventListener('pagehide', save)

onBeforeUnmount(() => {
  window.removeEventListener('pagehide', save)
  off.forEach((undo) => undo())
})
</script>

<template>
  <div style="position: relative; display: grid; grid-template-rows: auto 1fr; height: 100vh">
    <nav style="display: flex; gap: 16px">
      <MAppIcon v-for="app in list" :key="app.id" :app="app" @open="apps.open(app.id)" />
      <button type="button" @click="apps.setSwitcher(true)">Open applications</button>
      <button v-if="front" type="button" @click="apps.home()">Home</button>
    </nav>
    <MAppStage />
    <MAppSwitcher />
  </div>
</template>
```

</details>
<!-- /example -->

## With Mastok

| Component | What it draws and does |
| --- | --- |
| [`MAppStage`](https://mastok.gesture-os.com/) | One host per run of `role` (default `front`), with the fade, the zoom from the icon and the box kept up to date. Draws `mount` applications, `vueApp` components, or your `app` slot `{ run, app, active }`. |
| [`MAppIcon`](https://mastok.gesture-os.com/) | A launcher tile: picture, colour and name. Emits `open`. |
| [`MAppSwitcher`](https://mastok.gesture-os.com/) | The switcher, shown while `apps.switcher`: a card per front run, open and close. |
| [`vueApp`](https://mastok.gesture-os.com/) | Declares an application drawn by a component: `component`, `props(run)`. |
| [`provideMAppsTexts`](https://mastok.gesture-os.com/) | Their texts. |

The launcher's layout, the home button, persistence and the commands stay yours.

## Reference

### `createApps(options)`

| Option | Default | |
| --- | --- | --- |
| `profile` | `tablet` | A `ScreenProfile`. |
| `box(run, el)` | none, `ctx.box()` is all zeros | The size of a run's element; `elementBox` fits. |
| `commands` | none, `ctx.command` does nothing | What `ctx.command` registers on. |
| `services` | `undefined` | Your own object, as `ctx.services`. |
| `places` | none, `ctx.live` is `null` | `createPlaces()` of presence, or `{ app(id) }`. |
| `now()` | the real clock | For tests. |

### The contract

An application is an `AppDefinition`:

| Field | |
|---|---|
| `id` | `[a-z0-9][a-z0-9-]{0,31}`. The run of a front application has the same name. |
| `name`, `icon?`, `color?` | For your launcher and switcher. |
| `mount?(el, ctx)` | Draws into `el`, returns an instance or a promise of one. |
| `claims?` | Triggers it keeps for itself. |
| `keepAlive?` | Default `true`. |
| `sizes?` | `{ min, initial, max? }` in px, the window on a [free page](space.md). Not validated. |
| `gl?` | It holds a WebGL context, which a free page counts. |

| Instance hook | Called |
|---|---|
| `pause()`, `resume()` | It leaves or takes back the active state. |
| `resize(box)` | Its box changed. |
| `snapshot()` | Suspension, `apps.snapshot()`, handoff. JSON-friendly. |
| `thumbnail()` | When paused or suspended: a `data:image/…` URL of at most 64 KB, possibly a promise. Never waited for. |
| `unmount()` | The only required one. |

| `ctx` | |
|---|---|
| `app`, `run`, `role` | Who it is: a front run is `<id>`, an embed `<id>@<key>`. |
| `state` | The state kept or given to `open`, read live; `undefined` for a fresh start. |
| `profile`, `services` | The screen profile and your object. |
| `box()` | `{ width, height, landscape }` of this run's element. Never read `window.innerWidth`. |
| `command(name, handler, opts?)` | Answers `false` unless the run is `active`; removed at unmount. |
| `home()`, `close()` | Go home, close this run. |
| `live` | `space` (`app:<id>`), `here()` (me first, the same array until it changes), `cursor(c, { sub })` in 0..1 of the box, `owns(space)`, `channel(name, { hz })`. |
| `place(zone)` | `{ zone, el, out, can(), grab(options), home(), on(fn) }`. `grab` takes `{ at, rect, pointer?, pointerId?, layer? }` and returns `{ move, drop, cancel }` or `null`. |

### `Apps`

| Member | |
|---|---|
| `register(def)` | Returns the undo, which drops its runs. |
| `update(id, patch)` | `name`, `icon`, `color`, `claims` (`null` removes the last three), in the definition object itself. `false` for an unknown id, an invalid value or a frozen object. |
| `get(id)`, `list()` | Definitions. |
| `open(id, { state? })` | A promise: `true` once active. `state` is used only by a run with no instance. |
| `home()` | Pauses the front; `false` when there is nothing to do. |
| `close(run?)` | Unmounts and forgets; default the front run. |
| `suspend(run)` | Unmounts and keeps the state; refused for the active front run. |
| `runs()`, `embeds()`, `front()` | Front runs, most recent first; the other runs; the front id or `null`. |
| `embed(id, key, { role?, state? })` | An embed handle, see below. |
| `attach(run, el \| null)` | The run's element. |
| `bind(run, instance \| null)`, `context(run)` | For an application with no `mount`. |
| `resize(run?)` | Reads the boxes again. |
| `claimed(trigger)`, `claims()` | Whether it is claimed now; all claimed triggers, sorted, the same array until they change. |
| `switcher`, `setSwitcher(open)` | The switcher's state; refused on a profile without one. |
| `profile`, `setProfile(p)` | Live. |
| `snapshot()`, `restore(s)` | `{ v: 1, front, runs: [{ app, state? }] }`. |
| `on(type, fn)`, `destroy()` | `on` returns its undo. |

| Embed handle | |
|---|---|
| `run` | `<id>@<key>`; `key` is `[A-Za-z0-9._:-]{1,64}`, `role` any name but `front` (default `page`). |
| `setActive(on)`, `attach(el)`, `stop()` | Active or paused; its element; remove it. |
| `snapshot()`, `thumbnail()` | What it would keep now; the last thumbnail. |
| `capture()` | A new thumbnail, else the last one after 400 ms (`CAPTURE_TIMEOUT`), `null` when stopped. Never rejects. |
| `suspend()`, `wake()` | Unmount and keep state and thumbnail; mount again. |
| `place(zone, el)`, `setPlacer(placer)` | Host side of `ctx.place`: `AppPlacer` is `{ can(zone), grab(zone, options), home(zone) }`. A new placer tells every zone. |

### Events

| Event | Payload | When |
|---|---|---|
| `list` | the definitions | One registered, removed or updated. |
| `runs` | the front runs | Any run added, removed, or changed. |
| `front` | `{ front, previous }` | |
| `state` | `{ run, app, state, previous }` | |
| `switcher` | boolean | |
| `profile` | the profile | `setProfile`. |
| `error` | `{ run, app, phase, error }` | A hook, `mount` or `box` threw. |
| `refused` | `{ what, id, reason }` | `reason`: `unknown`, `invalid`, `kiosk`, `switcher`, `role`, `state`, `front`, `mount`, `version`, `destroyed`. |
| `update` | `{ id, app, changed }` | Before `list`. |
| `claims` | `{ claims }` | The set of claimed triggers changed. |

### The stage

`createAppStage(host, apps, { role?, window? })` returns its undo. For every run of `role` (default `front`) that is not
`suspended` it appends a `div` and calls `apps.attach`, and detaches it when the run is suspended or closed.

| On each child | |
|---|---|
| `data-gos-app` | The run. |
| `data-gos-state` | `starting`, `active` or `paused`. |
| `inert` | Unless active. |

It watches each child with a `ResizeObserver` and calls `apps.resize(run)`. `elementBox(run, el)` measures
`getBoundingClientRect()`; `landscape` when the width is at least the height.

Children are appended once and never reordered, so a canvas or an iframe never moves. For embeds, make one stage per
role and let it give the elements, not `embed.attach`.

### `appCommands(apps, commands, options?)`

| Command | Does |
|---|---|
| `app.open` (`args.id`) | `apps.open(id)` |
| `app.close` (`args.run`, default the front run) | `apps.close(run)` |
| `app.home` | `apps.home()` |
| `app.next`, `app.prev` | The next or previous **running** application in registration order, wrapping. |
| `app.switcher` (`args.on`, default a toggle) | `apps.setSwitcher(…)` |
| choice `app.front` | `home` and the registered ids. |

| Option | Default | |
|---|---|---|
| `prefix` | `app` | |
| `priority` | `-100` | Below an application's own handlers. |
| `always` | `[]` | Triggers taken even when claimed. |
| `choice` | `false` | Also the choice `app.front`. |

A command is not taken when its trigger is claimed, or when the core refuses the request. The `run` trigger
(`os.run`) is never a claim, and a claim does not block the choice. On a kiosk, `app.open` opens over the base,
`app.home` returns to it, and closing the base or opening the switcher is refused.

### `appView(apps, run)`

`run` is a run or a registered id; `null` when neither.

| Member | |
|---|---|
| `kind` | `app:<id>` |
| `serialize()` | `{ app, state }`; no state for an embed or an application that is not running. |
| `hydrate(content)` | Opens with `content.state`. Never rejects. |
| `preview()` | The kept thumbnail or `null`. |
| `close()` | Closes the run; a kiosk base stays. |

### Profiles

`resolveProfile(base, ...layers)` returns a complete fresh profile from a name or a profile; invalid fields are ignored.
`checkProfile(layer)` lists what is wrong. `PROFILES` holds the five.

| Key | Accepts |
|---|---|
| `id` | 1 to 64 characters. |
| `home`, `switcher`, `edit` | Booleans; `home` and `edit` are hints for your host. |
| `kiosk` | An application id or `null`. |
| `maxAlive` | 1 to 16. |
| `grid` | `columns`, `rows`: 1 to 64. |
| `unit` | `cells` (≤ 1000), `share` (≤ 1). |
| `idleMs` | `null`, or up to one day. A hint: nothing here runs a timer for it. |

### Vue

| `gesture-os/apps/vue` | |
|---|---|
| `provideApps(optionsOrApps?)` | One made here is destroyed with the scope; one you pass is yours. |
| `useApps()` | `{ apps, list, runs, embeds, front, switcher, profile }`, refs, in a descendant. |
| `provideAppRun(run)` | Says which run the components below draw. |
| `useAppRun(hooks?, { el? })` | `{ run, state, active, context }`, for a run that exists at mount. Binds at mount, unbinds after; `el` is attached while set. Throws outside an application. |
| `useAppRunOrNull(hooks?, { el? })` | The same, or `null` outside one. |
| `useAppPlace(zone)` | `{ el, out, can, grab, home }`; inert outside one. |
| `appsKey`, `appRunKey` | Injection keys. |

Also exported by `gesture-os/apps`: `APP_ID`, `isAppId`, `MAX_THUMBNAIL`, `CAPTURE_TIMEOUT`, and the types.
[Generated reference](https://gesture-os.com/docs/#/apps).

## Rules and limits

- A run stays `starting`, and the promise of `open` pending, until it has an element (`mount`) or an instance (`bind`).
- `open` of the run already in front changes nothing. `open` and `home` close the switcher.
- When `mount` throws or rejects, the run is removed, the previous one resumes and `open` gives `false`.
- A new element for a mounted run remounts it with its state. `attach(run, null)` unmounts it and keeps the state.
- State lives in memory: what survives a reload is what you save from `apps.snapshot()`, without thumbnails.
- `restore` closes what runs, leaves each run suspended and opens the front one. Register first: unknown ids are
  skipped. It reads at most 64 runs and refuses another version.
- Embeds do not count in `maxAlive` and are not in `runs()` nor in `snapshot()`: whoever makes them bounds them.
- `state` given to `embed` is used only by a new run.
- Registering an id twice warns and replaces the definition.
- Without a host that places zones, or for a front run, `ctx.place` is inert. Nothing about zones is kept once a run stops.
- A throwing listener never breaks the core, and nothing happens at import time.
- `ctx.live` channels close at unmount; afterwards they do nothing.
