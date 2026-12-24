// The people of 18:00: three uses of the same block, handing over what is held on one screen to the screen next to it.
import { defineAsyncComponent } from 'vue'
import type { Person } from '../content'
import TripScene, { score } from '../scenes/TripScene.vue'

export const TRIP: [Person, ...Person[]] = [
  {
    id: 'eli',
    name: { en: 'Eli', fr: 'Eli' },
    place: { en: 'about to leave', fr: 'sur le départ' },
    how: { en: 'from tablet to phone, with a finger', fr: 'de la tablette au téléphone, au doigt' },
    input: 'touch',
    scene: TripScene,
    ...score,
  },
  {
    id: 'nour',
    name: { en: 'Nour', fr: 'Nour' },
    place: { en: 'at the studio', fr: 'au studio' },
    how: { en: 'from phone to computer, with a finger', fr: 'du téléphone à l’ordinateur, au doigt' },
    input: 'touch',
    scene: defineAsyncComponent(() => import('../scenes/trip/StudioScene.vue')),
    // As the scene's `score` (people.test.ts checks it).
    beats: ['roll', 'tone', 'press', 'lift', 'drag', 'cross', 'land', 'reframe', 'kept', 'next'],
    rest: 'cross',
    pace: 950,
  },
  {
    id: 'paco',
    name: { en: 'Paco', fr: 'Paco' },
    place: { en: 'in a meeting', fr: 'en réunion' },
    how: { en: 'from laptop to wall screen, with a mouse', fr: 'de l’ordinateur à l’écran du mur, à la souris' },
    input: 'mouse',
    scene: defineAsyncComponent(() => import('../scenes/trip/MeetingScene.vue')),
    // As the scene's `score` (people.test.ts checks it).
    beats: ['pick', 'grab', 'drag', 'cross', 'land', 'ask', 'tap', 'answer', 'recall', 'down'],
    rest: 'cross',
    pace: 950,
  },
]
