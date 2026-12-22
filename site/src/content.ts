import type { Component } from 'vue'
import type { Text } from './shell/i18n'
import ClassScene from './scenes/ClassScene.vue'
import KitchenScene from './scenes/KitchenScene.vue'
import LivingScene from './scenes/LivingScene.vue'
import TeamScene from './scenes/TeamScene.vue'
import TripScene from './scenes/TripScene.vue'
import BenchScene from './scenes/lab/BenchScene.vue'
import CaseScene from './scenes/lab/CaseScene.vue'
import FlightScene from './scenes/lab/FlightScene.vue'
import LeakScene from './scenes/lab/LeakScene.vue'
import ToasterScene from './scenes/lab/ToasterScene.vue'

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
    title: { en: 'Halfway through the dough', fr: 'Les deux mains dans la pâte' },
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
    title: { en: 'Half the team is at home today', fr: 'La moitié de l’équipe est chez elle' },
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
    title: { en: 'So what’s behind that wall?', fr: 'Et derrière ce mur, il y a quoi ?' },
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
    title: { en: 'The train leaves in ten minutes', fr: 'Le train part dans dix minutes' },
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
    title: { en: 'Did anyone turn off the kitchen light?', fr: 'Quelqu’un a éteint la cuisine ?' },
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

/** The other day, behind a long press on an hour. Teardown is real and not released: say nothing of it that is not ready. */
export const LAB: Moment[] = [
  {
    hour: '07:30',
    place: { en: 'In the lab, still', fr: 'Au labo, toujours' },
    title: { en: 'Technically, it’s still yesterday', fr: 'Techniquement, on est encore hier' },
    text: {
      en: 'The toaster burnt the bread for the last time. Two hands pull it apart in mid-air, and three of its parts are about to get a promotion.',
      fr: 'Le grille-pain a brûlé sa dernière tartine. Deux mains le démontent en l’air, et trois de ses pièces vont prendre du galon.',
    },
    scene: ToasterScene,
    beats: ['whole', 'spread', 'show', 'pick', 'turn'],
    rest: 'show',
    close: true,
  },
  {
    hour: '10:00',
    place: { en: 'At the workbench', fr: 'À l’établi' },
    title: { en: 'It only sparked twice this time', fr: 'Seulement deux étincelles, cette fois' },
    text: {
      en: 'One wire is missing, and the bench says so before anything burns. Pinch it, pull it to its hole, and the lamp opens an eye.',
      fr: 'Il manque un fil, et l’établi prévient avant que ça brûle. On le pince, on le tire jusqu’à son trou, et la lampe ouvre l’œil.',
    },
    scene: BenchScene,
    beats: ['warn', 'grab', 'pull', 'plug', 'light', 'admire'],
    rest: 'light',
  },
  {
    hour: '14:00',
    place: { en: 'Between two coffees', fr: 'Entre deux cafés' },
    title: { en: 'It’s going to need a suit', fr: 'Il va lui falloir une armure' },
    text: {
      en: 'The case grows around the boards, to the tenth of a millimetre. No gold and red today: there was only yellow left in the printer.',
      fr: 'Le boîtier pousse autour des cartes, au dixième de millimètre. Pas de rouge et or aujourd’hui : il ne restait que du jaune dans l’imprimante.',
    },
    scene: CaseScene,
    beats: ['boards', 'shell', 'lid', 'close', 'print'],
    rest: 'lid',
    close: true,
  },
  {
    hour: '18:00',
    place: { en: 'On the balcony', fr: 'Sur le balcon' },
    title: { en: 'The neighbours have stopped asking', fr: 'Les voisins ne posent plus de questions' },
    text: {
      en: 'A push off the edge of the screen, and the controls are on the phone. First flight: eleven seconds. Second flight: it won’t come down.',
      fr: 'Une poussée hors de l’écran, et les commandes sont sur le téléphone. Premier vol : onze secondes. Deuxième vol : elle refuse de redescendre.',
    },
    scene: FlightScene,
    beats: ['plan', 'grab', 'carry', 'cross', 'arrive', 'fly', 'follow'],
    rest: 'fly',
  },
  {
    hour: '03:47',
    place: { en: 'Sent by mistake', fr: 'Envoyé par erreur' },
    title: { en: 'You weren’t supposed to see this', fr: 'Ça, personne ne devait le voir' },
    text: {
      en: 'The lamp is made up. The workbench is not: it’s called Teardown, and it isn’t out yet. Let’s keep it between us.',
      fr: 'La lampe est inventée. L’établi, non : il s’appelle Teardown, et il n’est pas encore sorti. Que ça reste entre nous.',
    },
    scene: LeakScene,
    beats: ['sealed', 'sweep', 'name', 'peek', 'cut'],
    rest: 'peek',
    close: true,
  },
]
