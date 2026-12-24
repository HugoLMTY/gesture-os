// 07:30: bare hands, read by a camera, for a screen that cannot be touched. Three jobs, three places.
import { defineAsyncComponent } from 'vue'
import type { Person } from '../content'
import { score } from '../scenes/KitchenScene.vue'

export const KITCHEN: [Person, ...Person[]] = [
  {
    id: 'noa',
    name: { en: 'Noa', fr: 'Noa' },
    place: { en: 'in the kitchen', fr: 'en cuisine' },
    how: { en: 'both hands in the dough', fr: 'les deux mains dans la pâte' },
    input: 'hand',
    // The moment's own scene.
    ...score,
  },
  {
    id: 'malo',
    name: { en: 'Malo', fr: 'Malo' },
    place: { en: 'at the workbench', fr: 'à l’établi' },
    how: { en: 'the soldering iron still hot', fr: 'le fer à souder encore chaud' },
    input: 'hand',
    scene: defineAsyncComponent(() => import('../scenes/kitchen/BenchScene.vue')),
    // As the scene's `score` (people.test.ts checks it).
    beats: ['idle', 'reach', 'pinch', 'drag', 'drop', 'aim', 'hold', 'run', 'work', 'sweep'],
    rest: 'run',
    pace: 950,
    close: true,
  },
  {
    id: 'iris',
    name: { en: 'Iris', fr: 'Iris' },
    place: { en: 'at the museum', fr: 'au musée' },
    how: { en: 'at the display case, touching nothing', fr: 'devant la vitrine, sans rien toucher' },
    input: 'hand',
    scene: defineAsyncComponent(() => import('../scenes/kitchen/MuseumScene.vue')),
    // As the scene's `score` (people.test.ts checks it).
    beats: ['look', 'reach', 'swipe', 'again', 'swipe2', 'aim', 'pinch', 'card', 'sent', 'back'],
    rest: 'sent',
    pace: 950,
    close: true,
  },
]
