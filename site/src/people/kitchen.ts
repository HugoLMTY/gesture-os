// 07:30: bare hands, read by a camera, for a screen that cannot be touched. Three jobs, three places.
import { defineAsyncComponent } from 'vue'
import type { Person } from '../content'

export const KITCHEN: [Person, ...Person[]] = [
  {
    id: 'noa',
    name: { en: 'Noa', fr: 'Noa' },
    place: { en: 'in the kitchen', fr: 'en cuisine' },
    how: { en: 'both hands in the dough', fr: 'les deux mains dans la pâte' },
    input: 'hand',
    // The moment's own scene.
    beats: ['open', 'flick', 'ready', 'flick2', 'timer', 'run'],
    rest: 'run',
  },
  {
    id: 'malo',
    name: { en: 'Malo', fr: 'Malo' },
    place: { en: 'at the workbench', fr: 'à l’établi' },
    how: { en: 'the soldering iron still hot', fr: 'le fer à souder encore chaud' },
    input: 'hand',
    scene: defineAsyncComponent(() => import('../scenes/kitchen/BenchScene.vue')),
    beats: ['reach', 'pinch', 'drag', 'snap', 'run', 'lit'],
    rest: 'lit',
  },
  {
    id: 'iris',
    name: { en: 'Iris', fr: 'Iris' },
    place: { en: 'at the museum', fr: 'au musée' },
    how: { en: 'at the display case, touching nothing', fr: 'devant la vitrine, sans rien toucher' },
    input: 'hand',
    scene: defineAsyncComponent(() => import('../scenes/kitchen/MuseumScene.vue')),
    beats: ['look', 'sweep', 'back', 'sweep2', 'card', 'read'],
    rest: 'card',
  },
]
