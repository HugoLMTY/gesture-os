import type { Component } from 'vue'
import type { Text } from './shell/i18n'
import ClassScene from './scenes/ClassScene.vue'
import KitchenScene from './scenes/KitchenScene.vue'
import LivingScene from './scenes/LivingScene.vue'
import TeamScene from './scenes/TeamScene.vue'
import TripScene from './scenes/TripScene.vue'

export interface Moment {
  hour: string
  place: Text
  title: Text
  text: Text
  scene: Component
  beats: string[]
  rest: string
  /** Drawn larger on a phone: all of it happens in the middle. */
  close?: boolean
}

/** The day, from breakfast to the evening. Every gesture here exists in gesture-os; the applications are imagined. */
export const DAY: Moment[] = [
  {
    hour: '07:30',
    place: { en: 'In the kitchen', fr: 'Dans la cuisine' },
    title: { en: 'Flour on your hands? Turn the page anyway.', fr: 'De la farine plein les mains ? Tournez quand même la page.' },
    text: {
      en: 'A sweep of the hand in the air moves the recipe on. Pinch and hold, and the timer starts. Nobody touched the screen.',
      fr: 'Un balayage de la main dans l’air, et la recette avance. Un pincement tenu, et le minuteur part. Personne n’a touché l’écran.',
    },
    scene: KitchenScene,
    beats: ['open', 'flick', 'ready', 'flick2', 'timer', 'run'],
    rest: 'run',
    close: true,
  },
  {
    hour: '10:00',
    place: { en: 'At work', fr: 'Au travail' },
    title: { en: 'Everyone around the same table, even from afar.', fr: 'Tous autour de la même table, même de loin.' },
    text: {
      en: 'Your colleagues’ pointers move live on the wall, the tablet and the phone. One points at a spot, the others follow.',
      fr: 'Les curseurs des collègues bougent en direct sur le mur, la tablette et le téléphone. L’un montre un endroit, les autres suivent.',
    },
    scene: TeamScene,
    beats: ['meet', 'ping', 'talk', 'add', 'move', 'done'],
    rest: 'ping',
  },
  {
    hour: '14:00',
    place: { en: 'In class', fr: 'En classe' },
    title: { en: 'Open your arms, the house opens too.', fr: 'Écartez les mains, la maison s’ouvre.' },
    text: {
      en: 'Two hands move apart and the model comes to pieces, floor by floor. A pinch picks one up to look at it closely.',
      fr: 'Deux mains s’écartent et la maquette se déplie, étage par étage. Un pincement en attrape un pour le regarder de près.',
    },
    scene: ClassScene,
    beats: ['whole', 'spread', 'show', 'pick', 'turn'],
    rest: 'show',
  },
  {
    hour: '18:00',
    place: { en: 'On the way out', fr: 'Sur le départ' },
    title: { en: 'Push the trip off the edge. It lands on your phone.', fr: 'Poussez le voyage hors de l’écran. Il arrive sur le téléphone.' },
    text: {
      en: 'What you were preparing on the tablet slides past its edge and carries on next door, where you left it.',
      fr: 'Ce qu’on préparait sur la tablette glisse par-dessus le bord et continue sur l’écran d’à côté, là où on l’avait laissé.',
    },
    scene: TripScene,
    beats: ['plan', 'grab', 'carry', 'cross', 'arrive', 'go'],
    rest: 'carry',
  },
  {
    hour: '21:00',
    place: { en: 'On the sofa', fr: 'Dans le canapé' },
    title: { en: 'The wall becomes the heart of the home.', fr: 'Le mur devient le cœur de la maison.' },
    text: {
      en: 'The time, the lamp, tonight’s film: large tiles you reach from the sofa, gamepad in hand. The light goes down, the film grows.',
      fr: 'L’heure, la lampe, le film du soir : de grandes tuiles qu’on atteint du canapé, manette en main. La lumière baisse, le film s’agrandit.',
    },
    scene: LivingScene,
    beats: ['home', 'right', 'aim', 'lamp', 'choose', 'film', 'watch'],
    rest: 'aim',
    close: true,
  },
]
