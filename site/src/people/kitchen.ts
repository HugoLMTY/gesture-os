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
    actions: [
      { on: ['flick', 'ready', 'flick2', 'open'], text: { en: 'Sweeps the air: the recipe moves on.', fr: 'Balaie l’air : la recette avance.' } },
      { on: ['timer', 'run'], text: { en: 'Pinches and holds: the timer starts.', fr: 'Pince et tient : le minuteur part.' } },
    ],
  },
  {
    id: 'malo',
    name: { en: 'Malo', fr: 'Malo' },
    place: { en: 'at the bike workshop', fr: 'à l’atelier vélo' },
    how: { en: 'hands covered in grease', fr: 'les mains pleines de cambouis' },
    input: 'hand',
    scene: defineAsyncComponent(() => import('../scenes/kitchen/BikeScene.vue')),
    beats: ['ready', 'sweep', 'pinch', 'grow', 'done'],
    rest: 'grow',
    actions: [
      { on: ['sweep', 'ready'], text: { en: 'Sweeps the air: the next step comes up.', fr: 'Balaie l’air : l’étape suivante s’affiche.' } },
      // The button goes to `grow`, which reads as a still; `pinch` is the way there.
      { on: ['grow', 'pinch', 'done'], text: { en: 'Pinches and holds: the part grows.', fr: 'Pince et tient : la pièce s’agrandit.' } },
    ],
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
    actions: [
      { on: ['sweep', 'back', 'sweep2', 'look'], text: { en: 'Sweeps the air: the timeline moves a century on.', fr: 'Balaie l’air : la frise passe au siècle suivant.' } },
      { on: ['card', 'read'], text: { en: 'Pinches: the object’s card opens.', fr: 'Pince : la fiche de l’objet s’ouvre.' } },
    ],
  },
]
