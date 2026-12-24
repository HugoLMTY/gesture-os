// Drafts, next to what is in place. Not built: `npm run dev`, then `/jets.html` shows the whole page with each draft
// playing instead of its person's scene. `?only=bench` loads a single one and chooses its person. `?layout=a` (or `b`,
// `c`) also lays an hour out another way: a sheet of its own, under the class `jet-a` on the root element.
import type { Component } from 'vue'
import { DAY } from '../content'

/** What a draft exports next to its component. `pace`: how long a move lasts, in ms (the scene then rests 200 ms). */
export interface JetScore {
  beats: string[]
  rest: string
  pace?: number
  /** On a phone, drawn larger: only the band from x = 140 to 860 is seen. */
  close?: boolean
}
type Jet = { default: Component; score: JetScore }

/** A draft: the moment's rank in the day, the person's rank in the moment, the scene, its sheet. */
const JETS: Record<string, [moment: number, person: number, load: () => Promise<Jet>, styles: () => Promise<unknown>]> = {
  bench: [0, 1, () => import('./BenchJet.vue'), () => import('./bench.scss')],
  museum: [0, 2, () => import('./MuseumJet.vue'), () => import('./museum.scss')],
  help: [1, 1, () => import('./HelpJet.vue'), () => import('./help.scss')],
  site: [1, 2, () => import('./SiteJet.vue'), () => import('./site.scss')],
  planet: [2, 1, () => import('./PlanetJet.vue'), () => import('./planet.scss')],
  shop: [2, 2, () => import('./ShopJet.vue'), () => import('./shop.scss')],
  studio: [3, 1, () => import('./StudioJet.vue'), () => import('./studio.scss')],
  meeting: [3, 2, () => import('./MeetingJet.vue'), () => import('./meeting.scss')],
  quiz: [4, 1, () => import('./QuizJet.vue'), () => import('./quiz.scss')],
  board: [4, 2, () => import('./BoardJet.vue'), () => import('./board.scss')],
}

/** Drafts of the layout of an hour: styles only, the markup of `Day.vue` stays. */
const LAYOUTS: Record<string, () => Promise<unknown>> = {
  a: () => import('./layout-a.scss'),
  b: () => import('./layout-b.scss'),
  c: () => import('./layout-c.scss'),
}

const query = new URLSearchParams(location.search)
const only = query.get('only')
for (const [name, [moment, person, load, styles]] of Object.entries(JETS)) {
  if (only && only !== name) continue
  const [{ default: scene, score }] = await Promise.all([load(), styles()])
  Object.assign(DAY[moment]!.people![person]!, { scene, beats: score.beats, rest: score.rest, pace: score.pace ?? 950, close: !!score.close })
}
await import('../main')
if (only && JETS[only]) {
  // Their person is the one chosen, so the draft is what plays.
  const [moment, person] = JETS[only]
  document.querySelectorAll<HTMLElement>('.d-moment')[moment]?.querySelectorAll<HTMLElement>('.d-people__who button')[person]?.click()
}
const layout = query.get('layout')
if (layout && LAYOUTS[layout]) {
  // After the page's own sheets, so that a draft wins at equal weight.
  await LAYOUTS[layout]()
  document.documentElement.classList.add(`jet-${layout}`)
}
