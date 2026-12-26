// A harness: what a file of docs/examples needs around it to run on a page. One file per example,
// `demos/<guide>/<name>.ts`, `export default defineDemo({ … })`. How to write one: README.md, here.
import type { App, Component } from 'vue'

export type DemoVariant = 'gos' | 'mastok'

/** What a harness is given. */
export interface DemoStage {
  /** The element the example lives in: it fills the frame. */
  root: HTMLElement
  variant: DemoVariant
  lang: 'en' | 'fr'
  /** A text in the reader's language. */
  t: (en: string, fr: string) => string
  /** A line at the bottom of the frame: what a callback of the example was told. `console.log` shows there too. */
  say: (text: string) => void
}

export interface DemoParts {
  /** The markup the example expects on its page, in place before it runs. */
  html?: string | ((stage: DemoStage) => string)
  /** The styles the guide asks for, and what makes the demo readable. Colours from the tokens of `css/theme.css`. */
  css?: string
  /** The values of the names the hidden part of the example `declare`s: an object written out, every name in it. */
  ambient?: (stage: DemoStage) => Record<string, unknown>
  /** After the example has run (for Mastok: after it is mounted). `module` is what the example exports. */
  ready?: (stage: DemoStage, module: Record<string, unknown>) => void
  /** Height of the frame in px, written as a number (the page reads it without running this file). */
  height?: number
}

export interface MastokParts extends DemoParts {
  /** The component's props. */
  props?: Record<string, unknown>
  /** Plugins or provides the component needs around it (`createMastok` is already there). */
  app?: (app: App<Element>, stage: DemoStage) => void
}

export interface Demo extends DemoParts {
  /**
   * The `.mastok.vue` variant. It takes `css` plus its own, and `ambient`, `ready` and `height` unless it gives its
   * own. The top `html` is not used: with its own `html`, the component is mounted in its `[data-demo-mount]`.
   * `false`: the variant stays code only.
   */
  mastok?: MastokParts | false
}

export const defineDemo = (demo: Demo) => demo

export type ExampleModule = Record<string, unknown> & { default?: Component }
