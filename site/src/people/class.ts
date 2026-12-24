import { defineAsyncComponent } from 'vue'
import type { Person } from '../content'
import { score } from '../scenes/ClassScene.vue'

/** 14:00, two bare hands on an object in space: a model in class, a sky under a dome, an armchair in a shop. */
export const CLASS: [Person, ...Person[]] = [
  {
    id: 'ines',
    name: { en: 'Inès', fr: 'Inès' },
    place: { en: 'in class', fr: 'en classe' },
    how: { en: 'at the model, both hands', fr: 'devant la maquette, à deux mains' },
    input: 'hand',
    // The moment's own scene.
    ...score,
  },
  {
    id: 'lou',
    name: { en: 'Lou', fr: 'Lou' },
    place: { en: 'at the planetarium', fr: 'au planétarium' },
    how: { en: 'under the dome, both hands', fr: 'sous le dôme, à deux mains' },
    input: 'hand',
    scene: defineAsyncComponent(() => import('../scenes/class/PlanetScene.vue')),
    beats: ['sky', 'dive', 'near', 'pick', 'read'],
    rest: 'pick',
  },
  {
    id: 'come',
    name: { en: 'Côme', fr: 'Côme' },
    place: { en: 'in a shop', fr: 'en magasin' },
    how: { en: 'at the aisle screen, one hand', fr: 'devant l’écran du rayon, d’une main' },
    input: 'hand',
    scene: defineAsyncComponent(() => import('../scenes/class/ShopScene.vue')),
    beats: ['look', 'turn', 'around', 'pick', 'new'],
    rest: 'pick',
  },
]
