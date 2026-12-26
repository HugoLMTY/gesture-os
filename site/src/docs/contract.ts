/** What the reference is made of: what the script reads from the library's sources, and what is written by hand. */

export interface Text { en: string; fr: string }

// ---- Read from the sources: `src/generated/api.json`, written by `scripts/api.mjs`.

export type Kind = 'function' | 'const' | 'interface' | 'type' | 'class'

/** A parameter of a function, or of a method when it is worth a row. */
export interface ApiParam {
  name: string
  /** As written in the source, on one line. */
  type: string
  optional: boolean
  /** The default written in the signature (`opts = {}`), else the one its comment states ("Default true."). */
  default?: string
  doc: string
}

/** A member of an interface, of an object type or of a class: a property or a method. */
export interface ApiMember {
  name: string
  /** A property's type; a method's signature without its name: `(id: string) => Panel | undefined`. */
  type: string
  method: boolean
  optional: boolean
  readonly: boolean
  default?: string
  doc: string
  /** The interface it comes from when inherited (`extends`): `PanelCore`. */
  from?: string
}

/** One event of an `on(type, fn)`: its name and what the handler receives. */
export interface ApiEvent {
  name: string
  /** The type of the handler's argument, `''` when it takes none. */
  type: string
  doc: string
}

export interface ApiSymbol {
  name: string
  kind: Kind
  /** The comment above the declaration, as plain text with `backticks` kept. `''` when there is none. */
  doc: string
  /** The declaration as an author would read it, without a function's body, an interface's members (they are in
   *  `members`) or comments: `function createPanels(options?: PanelsOptions): Panels`, `interface Panel extends PanelCore`,
   *  `type Crossing = 'leftward' | 'shift' | …` in full, `const DEFAULT_PRESS: PressConfig`. Overloads are one per line.
   *  Kept on several lines when longer than about 100 characters. */
  signature: string
  /** Where it is declared, from the repository root: `src/panels/dom.ts`. */
  file: string
  line: number
  /** Functions. */
  params?: ApiParam[]
  /** Functions: the return type on one line. */
  returns?: string
  /** Interfaces, object types and classes: own members first, then inherited ones. */
  members?: ApiMember[]
  extends?: string[]
  /** Interfaces with an `on(type, fn)` whose names can be listed. */
  events?: ApiEvent[]
  /** Constants: the value when it is a short literal, else the object's keys with their values. */
  value?: string
  /** The entry that declares it when this one only passes it on: `gesture-os/transport` for `isPeer` seen from
   *  `gesture-os/handoff`. Absent when the symbol is this entry's own. */
  from?: string
  deprecated?: string
}

export interface ApiEntry {
  /** The import path: `gesture-os`, `gesture-os/panels`, `gesture-os/panels/vue`. */
  path: string
  /** The comment at the top of the entry's index file, `''` when there is none. */
  doc: string
  /** In the order of the exports. */
  symbols: ApiSymbol[]
}

export interface Api {
  /** The version of the package the sources belong to. */
  version: string
  entries: ApiEntry[]
}

// ---- Written by hand: one file per entry, `src/docs/modules/<id>.ts`, `export default` a `ModuleDoc`.

export type Example = {
  title?: Text
  note?: Text
} & (
  | {
      /** TypeScript, as it would be written in an app. */
      code: string
      file?: never
    }
  | {
      /** A compiled example of `docs/examples/`, by id (`grid/minimal`), with its Mastok variant when it has one. */
      file: string
      code?: never
    }
)

/** What a person adds to a symbol's page, over what the sources say. Every field is optional. */
export interface SymbolNotes {
  /** One or two sentences: what it is for. Shown instead of the source comment's first lines when given. */
  summary?: Text
  examples?: Example[]
  /** Names of other symbols, of this entry or of another (`createGestures`). */
  related?: string[]
  /** The guide of `/docs` with its anchor when it is not the module's: `gestures.md#taking-a-gesture-priorities-and-when`. */
  guide?: string
}

/** A titled part of a module, as in `docs/api.md`: "Gestures", "Virtual pointer", "Configuration". */
export interface ModuleGroup {
  title: Text
  /** Functions and constants of the group, in reading order. */
  names: string[]
  /** Its types. */
  types?: string[]
  guide?: string
}

export interface ModuleDoc {
  /** The address segment: `core` for `gesture-os`, `panels`, `panels-vue`. */
  id: string
  /** Must be an entry of api.json: `gesture-os/panels`. */
  path: string
  title: Text
  /** One or two sentences: what the module gives. */
  summary: Text
  /** What it needs besides the package: `vue ^3.5`, `@mediapipe/tasks-vision ^1.4 (optional)`. */
  needs?: Text
  /** The file of `/docs` that explains it: `panels.md`. */
  guide: string
  /** What the page walks through instead of `guide`: guides (`commands`) or single examples (`grid/vue`). See walk.ts. */
  examples?: string[]
  /** A first example for the module's page. */
  example?: Example
  /** Further examples of the module's page, for an entry whose symbols have their pages elsewhere (`gesture-os/server`). */
  more?: Example[]
  /** The names listed on the side and shown first on the module's page: the few a reader starts from. */
  featured: string[]
  /** Every export the entry owns appears in one group; what is left out falls under "Other". */
  groups: ModuleGroup[]
  notes?: Record<string, SymbolNotes>
}
