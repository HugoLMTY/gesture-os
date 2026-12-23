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
    place: { en: 'at the workbench', fr: 'à l’établi' },
    how: { en: 'the soldering iron still hot', fr: 'le fer à souder encore chaud' },
    input: 'hand',
    scene: defineAsyncComponent(() => import('../scenes/kitchen/BenchScene.vue')),
    beats: ['reach', 'pinch', 'drag', 'snap', 'run', 'lit'],
    rest: 'lit',
    actions: [
      // The button goes to `drag`, the part on its way: it reads as a still.
      { on: ['drag', 'pinch', 'snap', 'reach'], text: { en: 'Pinches and drags: the LED lands everywhere.', fr: 'Pince et glisse : la LED arrive partout.' } },
      { on: ['lit', 'run'], text: { en: 'Taps Run on the phone: every LED lights.', fr: 'Touche Lancer : toutes les LED s’allument.' } },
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
