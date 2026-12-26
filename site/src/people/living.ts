import { defineAsyncComponent } from 'vue'
import type { Person } from '../content'
import LivingScene, { score } from '../scenes/LivingScene.vue'

/** 21:00: one large screen driven with a gamepad, in three places. */
export const LIVING: [Person, ...Person[]] = [
  {
    id: 'sacha',
    name: { en: 'Sacha', fr: 'Sacha' },
    place: { en: 'on the sofa', fr: 'dans le canapé' },
    how: { en: 'gamepad in hand', fr: 'la manette dans les mains' },
    input: 'gamepad',
    scene: LivingScene,
    ...score,
  },
  {
    id: 'zoe',
    name: { en: 'Zoé', fr: 'Zoé' },
    place: { en: 'quiz night', fr: 'soirée quiz' },
    how: { en: 'a gamepad and a phone, one screen', fr: 'une manette et un téléphone, un seul écran' },
    input: 'gamepad',
    scene: defineAsyncComponent(() => import('../scenes/living/QuizScene.vue')),
    // As the scene's `score` (people.test.ts checks it).
    beats: ['ask', 'move', 'think', 'pick', 'lockA', 'lockB', 'reveal', 'party', 'next', 'move2', 'lock2', 'reveal2', 'party2'],
    rest: 'party',
    pace: 950,
    close: true,
  },
  {
    id: 'kim',
    name: { en: 'Kim', fr: 'Kim' },
    place: { en: 'at the team stand-up', fr: 'au point d’équipe' },
    how: { en: 'the gamepad goes from hand to hand', fr: 'la manette passe de main en main' },
    input: 'gamepad',
    scene: defineAsyncComponent(() => import('../scenes/living/BoardScene.vue')),
    // As the scene's `score` (people.test.ts checks it).
    beats: ['up', 'open', 'live', 'back', 'give', 'take', 'down', 'look', 'tick', 'shut', 'home'],
    rest: 'give',
    pace: 950,
    close: true,
  },
]
