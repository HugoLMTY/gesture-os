// Drafts of the day's scenes, next to the ones in place. Not built: `npm run dev`, then `/jets.html` shows the whole
// page with the first person of each hour playing their draft. `?only=kitchen` loads a single one.
import type { Component } from 'vue'
import { DAY } from '../content'

/** What a draft exports next to its component. `pace`: how long a move lasts, in ms (the scene then rests 200 ms). */
export interface JetScore {
  beats: string[]
  rest: string
  pace?: number
}
type Jet = { default: Component; score: JetScore }

/** In the order of the day. */
const JETS: Record<string, [load: () => Promise<Jet>, styles: () => Promise<unknown>]> = {
  kitchen: [() => import('./KitchenJet.vue'), () => import('./kitchen.scss')],
  team: [() => import('./TeamJet.vue'), () => import('./team.scss')],
  class: [() => import('./ClassJet.vue'), () => import('./class.scss')],
  trip: [() => import('./TripJet.vue'), () => import('./trip.scss')],
  living: [() => import('./LivingJet.vue'), () => import('./living.scss')],
}

const only = new URLSearchParams(location.search).get('only')
for (const [i, [name, [load, styles]]] of Object.entries(JETS).entries()) {
  if (only && only !== name) continue
  const [{ default: scene, score }] = await Promise.all([load(), styles()])
  const play = { scene, beats: score.beats, rest: score.rest, pace: score.pace ?? 950 }
  Object.assign(DAY[i]!, play)
  Object.assign(DAY[i]!.people![0]!, play)
}
await import('../main')
