import { defineAsyncComponent } from 'vue'
import type { Person } from '../content'
import LivingScene from '../scenes/LivingScene.vue'

/** 21:00: one large screen driven with a gamepad, in three places. */
export const LIVING: [Person, ...Person[]] = [
  {
    id: 'sacha',
    name: { en: 'Sacha', fr: 'Sacha' },
    place: { en: 'on the sofa', fr: 'dans le canapé' },
    how: { en: 'gamepad in hand', fr: 'la manette dans les mains' },
    input: 'gamepad',
    scene: LivingScene,
    beats: ['home', 'right', 'aim', 'lamp', 'choose', 'film', 'watch'],
    rest: 'aim',
    actions: [
      { on: ['right', 'aim', 'home'], text: { en: 'Pushes the cross: the selection moves.', fr: 'Pousse la croix : la sélection avance.' } },
      { on: ['film', 'watch', 'lamp', 'choose'], text: { en: 'Presses: the lamp goes off, the film starts.', fr: 'Appuie : la lampe s’éteint, le film démarre.' } },
    ],
  },
  {
    id: 'zoe',
    name: { en: 'Zoé', fr: 'Zoé' },
    place: { en: 'quiz night', fr: 'soirée quiz' },
    how: { en: 'two gamepads, a colour each', fr: 'deux manettes, chacune sa couleur' },
    input: 'gamepad',
    scene: defineAsyncComponent(() => import('../scenes/living/QuizScene.vue')),
    beats: ['ask', 'move', 'first', 'second', 'reveal'],
    rest: 'reveal',
    actions: [
      { on: ['move', 'ask'], text: { en: 'Two gamepads: a selection each.', fr: 'Deux manettes : chacune a sa sélection.' } },
      { on: ['first', 'second', 'reveal'], text: { en: 'Presses: the answer is taken, the score goes up.', fr: 'Appuie : la réponse est prise, le score monte.' } },
    ],
  },
  {
    id: 'kim',
    name: { en: 'Kim', fr: 'Kim' },
    place: { en: 'at the team stand-up', fr: 'au point d’équipe' },
    how: { en: 'the gamepad goes from hand to hand', fr: 'la manette passe de main en main' },
    input: 'gamepad',
    scene: defineAsyncComponent(() => import('../scenes/living/BoardScene.vue')),
    beats: ['right', 'down', 'left', 'up', 'open', 'back'],
    rest: 'up',
    actions: [
      { on: ['down', 'right', 'left', 'up'], text: { en: 'Pushes the cross: the selection goes from chart to chart.', fr: 'Pousse la croix : la sélection va de graphique en graphique.' } },
      { on: ['open', 'back'], text: { en: 'Presses: the chart takes the whole screen.', fr: 'Appuie : le graphique prend tout l’écran.' } },
    ],
  },
]
