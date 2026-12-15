<div align="center">

<img src="media/brand/icons/commands.svg" width="72" alt="" />

# Commands and bindings

**Write a function once, under a name. The config says which triggers call it: a click, a finger, a key, a hand, a button, an AI agent.**

<code>import { createCommands, attachKeys, resolveBindings } from 'gesture-os'</code>

[Quick start](#quick-start) · [Triggers](#triggers) · [Bindings in JSON](#bindings-in-json) · [`when`](#conditions-when) · [Continuous](#continuous-commands) · [Dispatch](#one-taker-per-trigger) · [Keyboard](#keyboard) · [Other sources](#feeding-other-sources) · [Values](#values) · [Help](#help-tables-and-introspection) · [API](#api-reference)

</div>

---

Gesture handlers answer "what did the pointer do?". Commands answer "what does the user want?". A command named
`menu` does not care whether it came from a right click, a long press on a tablet, a two-finger tap, a closed fist in
front of a camera or `Shift+F10`: the bindings say so, in JSON, and a user can rebind them in their settings without a
line of code.

```mermaid
flowchart LR
  subgraph Sources
    G["Gestures<br/><sub>mouse · touch · pen</sub>"]
    K["attachKeys<br/><sub>keyboard</sub>"]
    H["os.trigger<br/><sub>hands · any source</sub>"]
    L["Layout buttons<br/><sub>undo:tap</sub>"]
    M["os.run<br/><sub>MCP · menus · tests</sub>"]
  end
  B[("bindings<br/>JSON")]
  G & K & H & L --> D{{"dispatch<br/>one taker"}}
  B -.-> D
  M --> C
  D --> C["command"]
  D --> V["value<br/><sub>range · smoothing · undo</sub>"]
```

## Quick start

```ts
import { createGestures, attach, createCommands, attachKeys, resolveBindings } from 'gesture-os'
import app from 'virtual:gesture-os-config'

const gestures = createGestures()
attach(canvas, gestures)

const os = createCommands({
  gestures,                                                   // mouse and touch gestures become triggers
  bindings: () => resolveBindings(app.bindings, prefs.bindings),
  state: () => ({ focus, tool }),                             // read by `when`
})

os.command('menu', (e) => openMenu(e.at!), { label: 'Open the menu' })
os.command('undo', () => history.undo(), { label: 'Undo' })
attachKeys(window, os)
```

```json
{
  "bindings": {
    "menu": ["mouse:rightClick", "touch:hold", "touch2:tap", "hand:fist", "key:Shift+F10"],
    "undo": ["undo:tap", "key:Mod+Z", "touch3:tap"]
  }
}
```

## Triggers

A trigger is `<origin>:<gesture>`. The core reserves ten origins (`RESERVED_ORIGINS`); any other one is opaque (a layout button, a future
source) and matched as plain text.

| Trigger | Meaning |
| --- | --- |
| `mouse:tap` · `doubleTap` · `hold` · `drag` · `holdDrag` | Left button, mouse. |
| `mouse:rightClick` · `rightDoubleTap` · `rightHold` · `rightDrag` · `rightHoldDrag` | Right button. `middle…` the same. A tap is written `Click` for these buttons. |
| `touch:tap` · `doubleTap` · `hold` · `drag` · `holdDrag` | A finger **or a pen**. No right or middle. |
| `touch2:tap` … `touch5:tap` | A `multiTap` with that many fingers. |
| `mouse:Shift+drag` · `mouse:Mod+tap` | Modifiers before the gesture. Modifiers the binding does not list are free. |
| `key:E` · `key:Shift+E` · `key:Mod+Z` · `key:Escape` · `key:Space` · `key:ArrowUp` · `key:F10` | Keys. `Mod` is ⌘ on macOS and Ctrl elsewhere. |
| `hand:…` · `offhand:…` · `hands:…` | Fed by the [hands module](hands.md#bindings-hands-as-triggers) or your own `os.trigger(…)`. |
| `undo:tap` · `layers:hold` | Any other origin: a [layout](layout.md) object. |

Spelling does not matter: `normalizeTrigger` turns any of them into the canonical text (modifiers ordered `Mod`,
`Ctrl`, `Meta`, `Alt`, `Shift`; `Esc` → `Escape`, `Up` → `ArrowUp`, `f10` → `F10`), or `null` when malformed.

```ts
normalizeTrigger('key:shift+mod+z')   // 'key:Mod+Shift+Z'
parseTrigger('mouse:Shift+drag')      // { origin: 'mouse', gesture: 'drag', mods: ['Shift'] }
```

## Bindings in JSON

```json
{
  "bindings": {
    "menu":  ["mouse:rightClick", "touch:hold", "key:Shift+F10"],
    "orbit": ["mouse:drag", "touch:drag", "hand:pinchDrag"],
    "pick":  [{ "trigger": "mouse:tap", "when": "!tool:wire", "priority": 1 }],
    "help":  null
  }
}
```

- **A later layer replaces the whole list** of a name: defaults < app JSON < user settings. That is how a user
  removes a gesture they do not want.
- **`null` or `[]` unbinds** the name.
- A string is a trigger; an object adds options:

| Field | For | Meaning |
| --- | --- | --- |
| `trigger` | all | The trigger text (required). |
| `when` | all | A condition, see below. |
| `priority` | all | Order among candidates. Default: the registration's, else 0. |
| `repeat` | key triggers | Fire on key auto-repeat. Default `false` for commands, `true` for value steps. |
| `map` | values, continuous | Which measure drives the value. Default `y`. |
| `gain` | values, continuous | Value units per measure unit. Default 1. |
| `step` | values, discrete | Add this on each trigger (negative allowed). |
| `smooth` | values, continuous | Smoothing time constant in ms. Default 0. |

`resolveBindings(...layers)` merges and normalises (invalid entries are dropped silently); `checkBindings(layer)`
returns the warnings: malformed or unknown triggers, bad numbers, unknown fields, and **the same trigger bound to two
names with no `when`** (the message names both). `checkConfig` runs it on the `bindings` key of the config file.

> [!TIP]
> `DEFAULT_BINDINGS` is `{}`: GestureOS binds nothing by itself. Each module that ships commands (panels, layout)
> leaves the bindings to you, or exports a suggestion (`LAYOUT_BINDINGS`).

## Conditions: `when`

A string, or a list where all must hold, evaluated against `state()`:

| Item | True when |
| --- | --- |
| `focus` | `state.focus` is truthy |
| `!focus` | `state.focus` is falsy |
| `mode:edit` | `String(state.mode) === 'edit'` |
| `!mode:edit` | `String(state.mode) !== 'edit'` |

A registration may also take a function: `os.command('pick', pick, { when: (e) => !e.mods.alt })`.
`evalWhen(when, state)` is exported if you want the same rule elsewhere.

## Continuous commands

A function is a **discrete** command (tap, key, button). An object with `start` / `move` / `end` is a **continuous**
one (drag, hold-drag, a hand pinch-drag):

```ts
os.command('orbit', {
  start: (e) => !!view,                               // false = not taken: the next candidate is asked
  move: (e) => orbit(e.gesture!.dx, e.gesture!.dy),
  end: (e) => { if (e.cancelled) restoreCamera(e.data.from) },
  run: () => resetCamera(),                           // optional: a discrete trigger or os.run on the same name
})
```

The command whose `start` did not return `false` **owns the stream**: it alone gets the `move`s and the `end`
(`cancelled: true` on Escape, blur or a second finger). `e.data` is a scratch object shared by the phases of one
stream. A command with no `start` is skipped for continuous triggers.

## One taker per trigger

```mermaid
flowchart TD
  T["trigger + mods"] --> C["Candidates: every binding that matches<br/><sub>+ the implicit &lt;obj&gt;:tap → command &lt;obj&gt;</sub>"]
  C --> O["Order: more modifiers listed · priority · binding order · registration"]
  O --> W{"when true?<br/>value free?"}
  W -- no --> N["next candidate"]
  W -- yes --> R{"returns false?"}
  R -- yes --> N
  R -- no --> TK(["taken"])
  N --> W
  N -. none left .-> F(["trigger() returns false<br/>raw gesture handlers may still take it"])
```

- **Matching.** Keys need the same key and exactly the same modifiers (`Mod` resolved at match time; Shift is
  ignored for a printable symbol such as `?`, `+` or `/`). Mouse and touch need the same gesture, and every modifier the
  binding lists must be pressed. Other origins are plain text.
- **Implicit binding.** A layout button `undo:tap` calls the command named `undo` with no binding line.
- **Fallbacks.** A `doubleTap` nobody binds is offered as a `tap`, so a command bound only to `tap` does not lose a
  quick second tap. A `holdDrag` **never** falls back to `drag`.
- **Errors are contained.** A throwing handler is logged (`console.error`) and counts as "not taken"; registering a
  name twice replaces the first registration with a warning (except a `fallback` registration, which yields silently).

## Keyboard

```ts
const detach = attachKeys(window, os, {
  preventDefault: true,   // default: preventDefault when a command or value took the key
  editable: false,        // default: ignore keys typed in input, textarea, select, contenteditable
  filter: (ev) => !dialogOpen,
})
```

`attachKeys` ignores IME composition and bare modifier keys. On AZERTY a digit typed as a symbol is read from
`ev.code` (`Digit1` → `1`), so `key:1` works on every layout. A command fires on auto-repeat only with
`"repeat": true`; a value step fires on repeat unless `"repeat": false`.

## Feeding other sources

`os.trigger(text, input)` feeds any source: a hand tracker, a MIDI pad, a game controller, a network peer.

```ts
os.trigger('hand:fist', { source: 'hand', at: { x, y } })                      // discrete

os.trigger('hands:spread', { phase: 'start', id: 'both', measures: { distance: d0 } })
os.trigger('hands:spread', { phase: 'move',  id: 'both', measures: { distance: d } })
os.trigger('hands:spread', { phase: 'end',   id: 'both' })                     // continuous
```

`measures` are **absolute** (a value uses the change since `start`); `id` tells two streams apart (two hands can each
run a continuous trigger). `os.run(name, args)` calls a command directly, by name, with no trigger, which is what an
MCP tool, a menu entry or a test wants:

```ts
os.run('menu', { at: { x: 10, y: 20 }, source: 'mcp' })   // true when taken
```

## Values

A continuous setting (exploded view, opacity, zoom, volume) is a **value**. GestureOS owns its stream: a gesture, a
key, a slider and an AI agent all write through it, everything that shows it watches it, and each finished change is
one undo entry.

```ts
os.value('explode', {
  range: [0, 1],
  get: () => view.explode,
  set: (v) => { view.explode = v },
  commit: (from, to) => history.push({ explode: [from, to] }),   // once per finished change
  snap: [0, 0.5, 1],                                             // at the end, within 5 % of the range
  smooth: 120,                                                   // ms
  label: 'Exploded view',
})
os.watch('explode', (v) => { slider.value = String(v) })         // told after every set by GestureOS
os.notify('explode')                                             // after a change the app made itself (its undo)
```

```json
"explode": [
  { "trigger": "hands:spread", "map": "distance", "gain": 1.25 },
  { "trigger": "hand:pinchDrag", "map": "y", "when": "focus:explode" },
  { "trigger": "mouse:Alt+drag", "map": "y" },
  { "trigger": "key:E", "step": 0.25 },
  { "trigger": "key:Shift+E", "step": -0.25 }
]
```

| Kind of trigger | What happens |
| --- | --- |
| **Continuous** (`start` / `move` / `end`) | At `start` the value `v0` and the measure `m0` are noted. Each `move` aims for `v0 + gain × (m − m0)`, clamped; `set` is called at most once per frame and only when the value changed, eased by `smooth`. At the end the value snaps to the nearest `snap` point within `snapWithin` and `commit(v0, final)` is called once. A cancelled end puts `v0` back and commits nothing. |
| **Discrete with `step`** | The value moves by `step`, clamped, then `set` and `commit`. |
| **Discrete without `step`** | Toggle: to the top of the range if below the middle, else to the bottom. |

Pointer measures are `x` and `y` in **screen heights** (`scale()`, default `innerHeight`), up is positive, so
`gain: 1` means "a full screen height of drag covers one unit".

**One holder at a time.** While a gesture or a slider holds a value, other continuous triggers skip it, `grab` returns
`null` and `run` returns `false`. `os.holder('explode')` says who holds it (`'hands:spread'`, `'slider'`…).

```ts
// a slider in your UI
const g = os.grab('explode', 'slider')
input.oninput = () => g?.to(+input.value)       // set at once, watchers told
input.onchange = () => g?.end()                 // one commit for the whole drag (g.cancel() puts v0 back)

os.run('explode', { to: 0.5 })                  // or { by: 0.1 }, or neither to toggle
os.get('explode')                               // 0.5

const s = os.snapshot()                         // { values: { explode: 0.5, … } }: plain JSON
os.restore(s)                                   // clamped, watchers told, no commit
```

## Help tables and introspection

Build the shortcut help from the live registrations, so it never drifts from what the app really does:

```ts
for (const c of os.describe()) {
  // { name: 'menu', kind: 'command', label: 'Open the menu', triggers: ['mouse:rightClick', 'touch:hold', 'key:Shift+F10'] }
  row(c.label ?? c.name, c.triggers.map(prettyTrigger).join(' · '))
}

gestures.describe()   // raw handlers with an id: { type, id, label, priority }[]
```

`describe()` lists every registered command and value, sorted by name, with the triggers bound to it **now** (after
the user's settings). Implicit layout bindings are not listed.

> [!TIP]
> Panels come with ready-made commands (`panel.pin`, `panel.collapse`, `panel.opacity`…): see
> [Panels › panel commands](panels.md#panel-commands). The layout module has its own instance and its own bindings: see
> [Layout › commands, keys, navigation](layout.md#commands-keys-navigation).

## API reference

### `createCommands(options?)`

```ts
function createCommands(opts?: CommandsOptions): Commands

interface CommandsOptions {
  gestures?: Gestures                     // listen to it: tap, doubleTap, hold, multiTap, drag, holdDrag
  bindings?: Bindings | (() => Bindings)  // a function is read at each dispatch (live settings)
  state?: () => Record<string, unknown>   // for `when`. Default () => ({})
  priority?: number                       // priority of the handlers registered on `gestures`. Default 0
  scale?: () => number                    // px per pointer measure unit. Default innerHeight || 1000
  mac?: boolean                           // Mod = Meta. Default: detected
  now?: () => number
  ticker?: (cb: (t: number) => void) => () => void   // frames for values. Default requestAnimationFrame
}
```

### `Commands`

| Member | Description |
| --- | --- |
| `command(name, handler, opts?)` | Register a command: a function (discrete) or `{ start?, move?, end?, run? }`. Returns the unregister function. |
| `value(name, def)` | Register a value. Returns the unregister function. |
| `run(name, args?)` | Call a command, or set a value (`{ to }`, `{ by }`, or toggle). `args.source` defaults to `'api'`. Returns `true` when taken. |
| `trigger(text, input?)` | Dispatch a trigger from any source. Returns `true` when taken. |
| `key({ key, code?, mods, repeat?, native? })` | Dispatch a key (what `attachKeys` calls). |
| `grab(name, source, { actor? })` | Hold a value for a slider: `{ to(v), end(), cancel(), value }`, or `null` when held elsewhere. |
| `watch(name, fn)` | Be told `(v, ValueEvent)` after every set by GestureOS. Returns the unsubscribe function. |
| `notify(name, source?)` | Re-read `get()` and tell the watchers if it changed (source default `'app'`). |
| `get(name)` | Current value, or `undefined`. |
| `holder(name)` | Who holds a value now, or `null`. |
| `describe()` | `{ name, kind: 'command' \| 'value', label?, triggers }[]`, sorted by name. |
| `snapshot()` / `restore(s)` | Every value as plain JSON, and back (no commit). |
| `destroy()` | Unregister everything, including the handlers on `gestures`. |

### Types

```ts
type CommandSource = 'mouse' | 'touch' | 'key' | 'hand' | 'layout' | 'mcp' | 'api' | 'app' | 'restore' | (string & {})

interface CommandEvent {
  command: string                 // the command or value name
  trigger: string                 // canonical trigger, or 'run'
  source: CommandSource
  phase?: 'start' | 'move' | 'end'
  cancelled?: boolean             // on 'end'
  at?: { x: number; y: number }
  mods: Mods
  args: Record<string, unknown>   // os.run args / TriggerInput.args
  actor?: string                  // who acts; passed through, never interpreted
  gesture?: GestureEvent          // when it comes from a Gestures instance
  native?: unknown
  data: Record<string, unknown>   // scratch shared by the phases of one stream
}

type CommandHandler = (e: CommandEvent) => boolean | void          // false = not taken
interface ContinuousCommand {
  start?(e: CommandEvent): boolean | void
  move?(e: CommandEvent): void
  end?(e: CommandEvent): void
  run?(e: CommandEvent): boolean | void
}
interface CommandOptions {
  label?: string
  priority?: number
  when?: string | string[] | ((e: CommandEvent) => boolean)
  fallback?: boolean   // a default that yields silently to any other registration of the name
}

interface ValueDef {
  range: [number, number]
  get(): number
  set(v: number, e: ValueEvent): void
  commit?(from: number, to: number, e: ValueEvent): void
  snap?: number[]
  snapWithin?: number    // default 5 % of the range
  smooth?: number        // ms, for continuous bindings without their own
  label?: string
  priority?: number
  when?: string | string[]
}
interface ValueEvent { value: string; source: CommandSource; trigger: string; phase?: 'start' | 'move' | 'end'; actor?: string }

interface TriggerInput {
  source?: CommandSource             // default from the origin
  phase?: 'start' | 'move' | 'end'   // absent = discrete
  cancelled?: boolean
  id?: string | number               // stream id (two hands)
  at?: { x: number; y: number }
  mods?: Partial<Mods>
  measures?: Record<string, number>  // absolute
  args?: Record<string, unknown>
  actor?: string
  native?: unknown
}
```

### Bindings

```ts
function resolveBindings(...layers: (BindingsLayer | null | undefined)[]): Bindings
function checkBindings(layer: unknown): string[]
function normalizeTrigger(text: string): string | null
function parseTrigger(text: string): { origin: string; gesture: string; mods: string[]; key?: string } | null
function normalizeKey(key: string): string
function evalWhen(when: string | string[] | undefined, state: Record<string, unknown>): boolean

type BindingsLayer = Record<string, BindingEntry[] | null>
type BindingEntry = string | (Omit<BindingSpec, 'trigger'> & { trigger: string })
type Bindings = Record<string, BindingSpec[]>
interface BindingSpec { trigger: string; when?: string | string[]; priority?: number; map?: string; gain?: number; step?: number; smooth?: number; repeat?: boolean }

const DEFAULT_BINDINGS: Bindings          // {}
const RESERVED_ORIGINS: readonly string[] // mouse, touch, touch2…touch5, key, hand, offhand, hands
```

### `attachKeys(target, os, options?)`

```ts
function attachKeys(target: EventTarget, os: Commands, opts?: AttachKeysOptions): () => void

interface AttachKeysOptions {
  filter?: (ev: KeyboardEvent) => boolean   // false = ignore this keydown
  preventDefault?: boolean                  // default true
  editable?: boolean                        // default false
}
```

---

<div align="center">

[← Configuration](configuration.md) &nbsp;·&nbsp; [Docs home](README.md) &nbsp;·&nbsp; [Selection rectangle →](marquee.md)

</div>
