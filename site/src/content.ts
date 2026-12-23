import { defineAsyncComponent, type Component } from 'vue'
import { KITCHEN } from './people/kitchen'
import type { Text } from './shell/i18n'
import ClassScene from './scenes/ClassScene.vue'
import KitchenScene from './scenes/KitchenScene.vue'
import LivingScene from './scenes/LivingScene.vue'
import TeamScene from './scenes/TeamScene.vue'
import TripScene from './scenes/TripScene.vue'

/** What a person holds: it picks the icon of their button. */
export type Input = 'mouse' | 'touch' | 'pen' | 'gamepad' | 'hand'

/** Someone of a moment. Choosing them plays their loop of beats in their scene, or in the moment's. */
export interface Person {
  /** What the scene reads with `useScene().who`. */
  id: string
  name: Text
  /** Where they are, one to three words: on their button, after the name. */
  place: Text
  /** With what, or what they are doing: the line under the buttons. It does not repeat the place. */
  how: Text
  input: Input
  /** A scene of their own, which may be async (`defineAsyncComponent`). */
  scene?: Component
  /** `close` for their scene, when it differs from the moment's. */
  close?: boolean
  beats: string[]
  rest: string
  /** One to three. `on`: the beats during which the action is the one being done; pressing it goes to the first. */
  actions: { on: string[]; text: Text }[]
}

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
  /** When given, their beats are played instead of the moment's: the first is chosen on load. */
  people?: Person[]
}

const TEAM: [Person, ...Person[]] = [
  {
    id: 'ada',
    name: { en: 'Ada', fr: 'Ada' },
    place: { en: 'at the desk', fr: 'au bureau' },
    how: { en: 'with a mouse', fr: 'à la souris' },
    input: 'mouse',
    beats: ['meet', 'point', 'ping', 'talk'],
    rest: 'ping',
    actions: [
      { on: ['point', 'meet'], text: { en: 'Points at a spot: all three screens see it.', fr: 'Montre un endroit : les trois écrans le voient.' } },
      { on: ['ping', 'talk'], text: { en: 'Leaves a word next to the pointer.', fr: 'Laisse un mot à côté du curseur.' } },
    ],
  },
  {
    id: 'lin',
    name: { en: 'Lin', fr: 'Lin' },
    place: { en: 'at the wall', fr: 'devant le mur' },
    how: { en: 'with a pen', fr: 'au stylet' },
    input: 'pen',
    beats: ['free', 'take', 'carry', 'echo'],
    rest: 'echo',
    actions: [
      { on: ['take', 'carry', 'free'], text: { en: 'Picks up a note and moves it.', fr: 'Attrape une note et la déplace.' } },
      { on: ['echo'], text: { en: 'The note moves on the two other screens.', fr: 'La note bouge chez les deux autres.' } },
    ],
  },
  {
    id: 'sam',
    name: { en: 'Sam', fr: 'Sam' },
    place: { en: 'on the train', fr: 'dans le train' },
    how: { en: 'with a finger', fr: 'au doigt' },
    input: 'touch',
    beats: ['free', 'press', 'added', 'shared'],
    rest: 'shared',
    actions: [
      { on: ['press', 'added', 'free'], text: { en: 'A long press: one more note.', fr: 'Un appui long : une note de plus.' } },
      { on: ['shared'], text: { en: 'It shows up on the wall and the tablet.', fr: 'Elle apparaît sur le mur et la tablette.' } },
    ],
  },
]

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
    beats: KITCHEN[0].beats,
    rest: KITCHEN[0].rest,
    close: true,
    people: KITCHEN,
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
    beats: TEAM[0].beats,
    rest: TEAM[0].rest,
    people: TEAM,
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

/** The scenes in three dimensions weigh more than the page: they only come with the hidden day. */
const lazy = (load: () => Promise<{ default: Component }>) => defineAsyncComponent(load)
/** Fetches them before they are shown. */
export const fetchLab = () => void import('./scenes/lab/ApartScene.vue').catch(() => undefined)

/** The other day, behind a long press on an hour. Teardown, Foundry and Aperture are real and not released: say nothing more of them. */
export const LAB: Moment[] = [
  {
    hour: '07:30',
    place: { en: 'In the lab, still', fr: 'Au labo, toujours' },
    title: { en: 'Technically, it’s still yesterday', fr: 'Techniquement, on est encore hier' },
    text: {
      en: 'An ordinary pair of glasses. Pinch it with both hands and pull: it comes apart. One hand is enough to turn it over.',
      fr: 'Une paire de lunettes tout à fait banale. On la pince à deux mains, on écarte, et elle se démonte. Une seule main suffit pour la retourner.',
    },
    scene: lazy(() => import('./scenes/lab/ApartScene.vue')),
    beats: ['whole', 'grab', 'spread', 'show', 'drag', 'turn', 'look'],
    rest: 'show',
    close: true,
  },
  {
    hour: '10:00',
    place: { en: 'At the workbench', fr: 'À l’établi' },
    title: { en: 'It only sparked twice this time', fr: 'Seulement deux étincelles, cette fois' },
    text: {
      en: 'The bench has seen the missing wire before anything burns. Hold a finger on it, drag it to its hole, and the light comes on.',
      fr: 'L’établi a vu le fil qui manque avant que ça brûle. On garde le doigt dessus, on le glisse jusqu’à son trou, et la lumière s’allume.',
    },
    scene: lazy(() => import('./scenes/lab/BenchScene.vue')),
    beats: ['warn', 'grab', 'pull', 'plug', 'light', 'admire'],
    rest: 'light',
    close: true,
  },
  {
    hour: '14:00',
    place: { en: 'Between two coffees', fr: 'Entre deux cafés' },
    title: { en: 'Will that even fit on a nose?', fr: 'Et ça tiendra sur un nez, ça ?' },
    text: {
      en: 'Push the circuit off the tablet: it lands on the phone, then on the table, life size. Walk around it, it stays put.',
      fr: 'On pousse le circuit hors de la tablette : il arrive sur le téléphone, puis sur la table, en taille réelle. On tourne autour, il ne bouge pas.',
    },
    scene: lazy(() => import('./scenes/lab/SendScene.vue')),
    beats: ['plan', 'grab', 'carry', 'cross', 'arrive', 'place', 'walk', 'near'],
    rest: 'place',
    close: true,
  },
  {
    hour: '16:30',
    place: { en: 'Next door, in the foundry', fr: 'À côté, à la fonderie' },
    title: { en: 'It’s going to need a suit', fr: 'Il va lui falloir une armure' },
    text: {
      en: 'The board sticks out? Pull the case with the mouse, and it stops where everything fits. No red and gold today: there was only yellow left in the printer.',
      fr: 'La carte dépasse ? On tire le boîtier à la souris, et il s’arrête là où tout rentre. Pas de rouge et or aujourd’hui : il ne restait que du jaune dans l’imprimante.',
    },
    scene: lazy(() => import('./scenes/lab/CaseScene.vue')),
    beats: ['short', 'grab', 'fit', 'close', 'print'],
    rest: 'fit',
    close: true,
  },
  {
    hour: '21:00',
    place: { en: 'Curtains drawn', fr: 'Rideaux tirés' },
    title: { en: 'The neighbours have stopped asking', fr: 'Les voisins ne posent plus de questions' },
    text: {
      en: 'It’s finished, and it turns on the big screen from the sofa. What does it do? Lovely weather for the season, isn’t it?',
      fr: 'C’est fini, et ça tourne en grand depuis le canapé, à la manette. À quoi ça sert ? Il fait doux pour la saison, non ?',
    },
    scene: lazy(() => import('./scenes/lab/RevealScene.vue')),
    beats: ['rest', 'left', 'right', 'lit', 'tags'],
    rest: 'tags',
    close: true,
  },
  {
    hour: '03:47',
    place: { en: 'Sent by mistake', fr: 'Envoyé par erreur' },
    title: { en: 'You weren’t supposed to see this', fr: 'Ça, personne ne devait le voir' },
    text: {
      en: 'Three files, none of them out yet. Teardown is the workbench, Foundry makes the cases. As for Aperture, you didn’t read that name here.',
      fr: 'Trois dossiers, et rien n’est encore sorti. Teardown, c’est l’établi, et Foundry fait les boîtiers. Quant à Aperture, vous n’avez pas lu ce nom ici.',
    },
    scene: lazy(() => import('./scenes/lab/LeakScene.vue')),
    beats: ['sealed', 'teardown', 'sweep1', 'foundry', 'sweep2', 'last', 'stay', 'cut'],
    rest: 'last',
    close: true,
  },
]
