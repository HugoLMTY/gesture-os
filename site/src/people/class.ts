import { defineAsyncComponent } from 'vue'
import type { Person } from '../content'

/** 14:00, two bare hands on an object in space: a model in class, a sky under a dome, an armchair in a shop. */
export const CLASS: [Person, ...Person[]] = [
  {
    id: 'ines',
    name: { en: 'Inès', fr: 'Inès' },
    place: { en: 'in class', fr: 'en classe' },
    how: { en: 'at the model, both hands', fr: 'devant la maquette, à deux mains' },
    input: 'hand',
    beats: ['whole', 'spread', 'show', 'pick', 'turn'],
    rest: 'show',
    actions: [
      { on: ['spread', 'show', 'whole'], text: { en: 'Moves both hands apart: the model comes to pieces.', fr: 'Écarte les deux mains : la maquette se déplie.' } },
      { on: ['pick', 'turn'], text: { en: 'Pinches a floor to look at it closely.', fr: 'Pince un étage pour le regarder de près.' } },
    ],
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
    actions: [
      { on: ['dive', 'near', 'sky'], text: { en: 'Moves both hands apart: the sky comes closer.', fr: 'Écarte les deux mains : le ciel se rapproche.' } },
      { on: ['pick', 'read'], text: { en: 'Pinches a planet: its card opens.', fr: 'Pince une planète : sa fiche s’ouvre.' } },
    ],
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
    actions: [
      { on: ['turn', 'around', 'look'], text: { en: 'Turns the wrist: the armchair turns.', fr: 'Tourne le poignet : le fauteuil pivote.' } },
      { on: ['pick', 'new'], text: { en: 'Pinches a colour: the fabric changes.', fr: 'Pince une couleur : le tissu change.' } },
    ],
  },
]
