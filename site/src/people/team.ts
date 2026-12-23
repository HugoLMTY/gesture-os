import { defineAsyncComponent } from 'vue'
import type { Person } from '../content'

/** 10:00: live pointers and a word next to them, for three jobs. Ada plays the moment's own scene. */
export const TEAM: [Person, ...Person[]] = [
  {
    id: 'ada',
    name: { en: 'Ada', fr: 'Ada' },
    place: { en: 'with the team', fr: 'en équipe' },
    how: { en: 'at the desk, the others remote', fr: 'au bureau, les autres à distance' },
    input: 'mouse',
    beats: ['meet', 'point', 'ping', 'talk'],
    rest: 'ping',
    actions: [
      { on: ['point', 'meet'], text: { en: 'Points at a spot: all three screens see it.', fr: 'Montre un endroit : les trois écrans le voient.' } },
      { on: ['ping', 'talk'], text: { en: 'Leaves a word next to the pointer.', fr: 'Laisse un mot à côté du curseur.' } },
    ],
  },
  {
    id: 'jade',
    name: { en: 'Jade', fr: 'Jade' },
    place: { en: 'at the help desk', fr: 'au support' },
    how: { en: 'remote, on the customer’s screen', fr: 'à distance, sur l’écran du client' },
    input: 'mouse',
    scene: defineAsyncComponent(() => import('../scenes/team/HelpScene.vue')),
    close: true,
    beats: ['stuck', 'find', 'word', 'tap', 'done'],
    rest: 'word',
    actions: [
      { on: ['find', 'stuck'], text: { en: 'Points at the right field on the customer’s screen.', fr: 'Montre le bon champ sur l’écran du client.' } },
      { on: ['word', 'tap', 'done'], text: { en: 'Leaves a word: the customer only has to tap.', fr: 'Laisse un mot : le client n’a plus qu’à toucher.' } },
    ],
  },
  {
    id: 'theo',
    name: { en: 'Théo', fr: 'Théo' },
    place: { en: 'on the building site', fr: 'sur le chantier' },
    how: { en: 'the plan in hand, the office online', fr: 'le plan dans la main, le bureau en ligne' },
    input: 'touch',
    scene: defineAsyncComponent(() => import('../scenes/team/SiteScene.vue')),
    close: true,
    beats: ['plan', 'press', 'there', 'join', 'mark'],
    rest: 'mark',
    actions: [
      { on: ['press', 'plan'], text: { en: 'Puts a finger on a wall of the plan.', fr: 'Pose le doigt sur un mur du plan.' } },
      { on: ['there', 'join', 'mark'], text: { en: 'At the office, the pointer lands on the same spot, with a word.', fr: 'Au bureau, le curseur arrive au même endroit, avec un mot.' } },
    ],
  },
]
