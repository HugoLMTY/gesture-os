import { defineAsyncComponent } from 'vue'
import type { Person } from '../content'
import { score } from '../scenes/TeamScene.vue'

/** 10:00: live pointers and a word next to them, for three jobs. Ada plays the moment's own scene. */
export const TEAM: [Person, ...Person[]] = [
  {
    id: 'ada',
    name: { en: 'Ada', fr: 'Ada' },
    place: { en: 'with the team', fr: 'en équipe' },
    how: { en: 'at the desk, the others remote', fr: 'au bureau, les autres à distance' },
    input: 'mouse',
    // The moment's own scene.
    ...score,
  },
  {
    id: 'jade',
    name: { en: 'Jade', fr: 'Jade' },
    place: { en: 'at the help desk', fr: 'au support' },
    how: { en: 'remote, on the customer’s screen', fr: 'à distance, sur l’écran du client' },
    input: 'mouse',
    scene: defineAsyncComponent(() => import('../scenes/team/HelpScene.vue')),
    // As the scene's `score` (people.test.ts checks it).
    beats: ['stuck', 'miss', 'point', 'here', 'tap', 'pick', 'filled', 'send', 'done', 'back'],
    rest: 'here',
    pace: 950,
    close: true,
  },
  {
    id: 'theo',
    name: { en: 'Théo', fr: 'Théo' },
    place: { en: 'on the building site', fr: 'sur le chantier' },
    how: { en: 'the plan in hand, the office online', fr: 'le plan dans la main, le bureau en ligne' },
    input: 'touch',
    scene: defineAsyncComponent(() => import('../scenes/team/SiteScene.vue')),
    // As the scene's `score` (people.test.ts checks it).
    beats: ['walk', 'press', 'mark', 'follow', 'arrive', 'drag', 'drop', 'ok', 'done', 'next'],
    rest: 'done',
    pace: 950,
    close: true,
  },
]
