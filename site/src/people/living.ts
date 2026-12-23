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
  },
  {
    id: 'zoe',
    name: { en: 'Zoé', fr: 'Zoé' },
    place: { en: 'quiz night', fr: 'soirée quiz' },
    how: { en: 'a gamepad and a phone, one screen', fr: 'une manette et un téléphone, un seul écran' },
    input: 'gamepad',
    scene: defineAsyncComponent(() => import('../scenes/living/QuizScene.vue')),
    beats: ['ask', 'move', 'first', 'second', 'reveal'],
    rest: 'reveal',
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
  },
]
