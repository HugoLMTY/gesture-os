/**
 * The sandbox: blocks ticked on the page become a small Vite project where each one is installed, created and wired to
 * something to try. This file is the shape every brick and the composer agree on. Nothing here touches the DOM.
 */
import type { Text } from '../contract'

/** How the project is written: plain TypeScript on gesture-os alone, or Vue 3 with Mastok's components. */
export type Flavour = 'core' | 'mastok'

/** What carries messages between screens: the tabs of one browser, or a relay server other devices can reach. */
export type Link = 'tabs' | 'relay'

/** The families of the docs' index (docs/README.md), in its order. */
export type Family = 'input' | 'commands' | 'surfaces' | 'screens'

export interface Selection {
  /** Ids of the ticked bricks. What they need is added by the composer. */
  bricks: string[]
  flavour: Flavour
  link: Link
}

/** What a brick may ask about the project it is written into. */
export interface Context {
  flavour: Flavour
  link: Link
  /** Is this brick in the project, ticked or needed. */
  has(id: string): boolean
  /** The versions written in package.json: the ones this site is built with. */
  versions: { gestureOs: string; mastok: string }
}

export type FileLang = 'ts' | 'vue' | 'html' | 'css' | 'json' | 'js' | 'md'

export interface ProjectFile {
  /** From the project's root, with `/`: `src/presence.ts`. */
  path: string
  code: string
  lang: FileLang
  /** The brick that wrote it; absent for the files every project has. */
  from?: string
}

/** Pieces of vite.config.ts, as source text. */
export interface ViteParts {
  /** Whole import lines. */
  imports?: string[]
  /** Entries of `plugins: […]`: `vue()`. */
  plugins?: string[]
  /** Top-level entries of the config object, each a `key: value` on one or several lines, without the final comma. */
  options?: string[]
}

/**
 * What one brick adds to a project, for one flavour.
 *
 * A brick keeps its code in a file of its own (`src/<id>.ts`, or `src/zones/<Name>.vue` with Mastok) that exports one
 * thing to call or to draw. The shared files only name it: one import and one call in `src/main.ts`, one tag in
 * `src/App.vue`. A reader who wants the brick out removes its file and those lines.
 */
export interface Contribution {
  /** Its own files, whole. */
  files: ProjectFile[]
  /** package.json. gesture-os (and vue, mastok with Mastok) are already there. */
  dependencies?: Record<string, string>
  devDependencies?: Record<string, string>
  scripts?: Record<string, string>
  /** Import lines of the entry file: `src/main.ts` (core), `<script setup>` of `src/App.vue` (mastok). */
  imports?: string[]
  /** core: statements of `src/main.ts`, after the imports, in brick order. */
  start?: string[]
  /**
   * Where it shows. core: markup put inside `<main class="zones">` of index.html, one `<section class="zone" id="…">`.
   * mastok: markup put inside `<main class="zones">` of App.vue's template, usually its one component tag.
   */
  markup?: string
  /** Markup that must sit outside the zones, right under the body (core) or the template's root (mastok). Rare. */
  overlay?: string
  /** Rules appended to `src/style.css`. Only what the brick's own markup needs; it reads the project's variables. */
  css?: string
  vite?: ViteParts
  /** Lines of the project's README, under "Try it": one short sentence each, in English, saying what to do and see. */
  tryIt?: string[]
}

export interface Brick {
  /** Also its place in the address (`#/sandbox/presence+handoff`): lower case letters and `-`. */
  id: string
  title: Text
  /** One sentence: what the project will be able to do with it. */
  summary: Text
  family: Family
  /** The id of its page in the reference (`#/presence`), when it has one. */
  module?: string
  /** Its guide in docs/, as the reference names it: `presence.md`, `handoff.md#sticky-notes`. */
  guide?: string
  /** Ids of bricks it cannot work without. A visible one is ticked with it and stays ticked. */
  needs?: string[]
  /** Not offered on the page: only there when another brick needs it (the link between screens). */
  hidden?: boolean
  /** Ticked when the page opens with no selection in its address. */
  preset?: boolean
  core(context: Context): Contribution
  /** With Mastok: its components where Mastok has them, else the same gesture-os calls inside a Vue component. */
  mastok(context: Context): Contribution
}

/** The order of the bricks on the page and in the project; a brick not named here comes after, by id. */
export const ORDER = ['link', 'gestures', 'commands', 'drag', 'hands', 'panels', 'grid', 'layout', 'pages', 'presence', 'handoff', 'notes']

export const FAMILIES: { id: Family; title: Text }[] = [
  { id: 'input', title: { en: 'Input', fr: 'Entrées' } },
  { id: 'commands', title: { en: 'Commands', fr: 'Commandes' } },
  { id: 'surfaces', title: { en: 'Surfaces', fr: 'Surfaces' } },
  { id: 'screens', title: { en: 'Screens', fr: 'Écrans' } },
]

export interface Project {
  /** In the order they are listed: the project's files first, then each brick's. */
  files: ProjectFile[]
  /** Ids of the bricks in it, needed ones included, in order. */
  bricks: string[]
}
