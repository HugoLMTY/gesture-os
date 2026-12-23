// The people of 18:00: three uses of the same block, handing over what is held on one screen to the screen next to it.
import { defineAsyncComponent } from 'vue'
import type { Person } from '../content'
import TripScene from '../scenes/TripScene.vue'

export const TRIP: [Person, ...Person[]] = [
  {
    id: 'eli',
    name: { en: 'Eli', fr: 'Eli' },
    place: { en: 'about to leave', fr: 'sur le départ' },
    how: { en: 'from tablet to phone, with a finger', fr: 'de la tablette au téléphone, au doigt' },
    input: 'touch',
    scene: TripScene,
    beats: ['plan', 'grab', 'carry', 'cross', 'arrive', 'go'],
    rest: 'carry',
  },
  {
    id: 'nour',
    name: { en: 'Nour', fr: 'Nour' },
    place: { en: 'editing a film', fr: 'au montage' },
    how: { en: 'a clip from phone to computer, with a finger', fr: 'un clip du téléphone à l’ordinateur, au doigt' },
    input: 'touch',
    scene: defineAsyncComponent(() => import('../scenes/trip/StudioScene.vue')),
    beats: ['pick', 'grab', 'cross', 'land', 'placed'],
    rest: 'cross',
  },
  {
    id: 'paco',
    name: { en: 'Paco', fr: 'Paco' },
    place: { en: 'in a meeting', fr: 'en réunion' },
    how: { en: 'from laptop to wall screen, with a mouse', fr: 'de l’ordinateur à l’écran du mur, à la souris' },
    input: 'mouse',
    scene: defineAsyncComponent(() => import('../scenes/trip/MeetingScene.vue')),
    beats: ['notes', 'grab', 'push', 'cross', 'show', 'talk'],
    rest: 'cross',
  },
]
