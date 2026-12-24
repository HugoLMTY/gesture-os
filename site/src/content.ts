import { defineAsyncComponent, type Component } from 'vue'
import { CLASS } from './people/class'
import { KITCHEN } from './people/kitchen'
import { LIVING } from './people/living'
import { TEAM } from './people/team'
import { TRIP } from './people/trip'
import ClassScene from './scenes/ClassScene.vue'
import KitchenScene from './scenes/KitchenScene.vue'
import LivingScene from './scenes/LivingScene.vue'
import TeamScene from './scenes/TeamScene.vue'
import TripScene from './scenes/TripScene.vue'
import { score as apartScore } from './scenes/lab/score/apart'
import { score as benchScore } from './scenes/lab/score/bench'
import { score as sendScore } from './scenes/lab/score/send'
import { score as caseScore } from './scenes/lab/score/case'
import { score as revealScore } from './scenes/lab/score/reveal'
import { score as leakScore } from './scenes/lab/score/leak'
import type { Text } from './shell/i18n'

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
  /** How long a move of their scene lasts, in ms, when it has a rhythm of its own (`Stage`). */
  pace?: number
}

export interface Moment {
  hour: string
  place: Text
  title: Text
  text: Text
  scene: Component
  beats: string[]
  rest: string
  /** How long a move of its scene lasts, in ms, when it has a rhythm of its own (`Stage`). */
  pace?: number
  /** Drawn larger on a phone: all of it happens in the middle. */
  close?: boolean
  /** When given, their beats are played instead of the moment's: the first is chosen on load. */
  people?: Person[]
}

/** The day, from breakfast to the evening. Every gesture here exists in gesture-os; the applications are imagined. */
export const DAY: Moment[] = [
  {
    hour: '07:30',
    place: { en: 'In the kitchen', fr: 'Dans la cuisine' },
    title: { en: 'Halfway through the dough', fr: 'Les deux mains dans la pâte' },
    text: {
      en: 'Flour up to the wrists is no time to touch a tablet. So you wave the recipe on to its next step, and pinch the air to start the timer.',
      fr: 'Les doigts pleins de farine, pas question de toucher la tablette. Alors on fait signe à la recette de passer à la suite, et on pince l’air pour lancer le minuteur.',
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
      en: 'Office wall, tablet or phone, it makes no difference: everyone’s pointer wanders over the same page. When someone has something to show, the others are already looking at it.',
      fr: 'Mur du bureau, tablette ou téléphone, peu importe : le curseur de chacun se promène sur la même page. Quand quelqu’un veut montrer quelque chose, les autres le regardent déjà.',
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
      en: 'To find out, you open the model the way you would part a curtain, with both hands, and the floors come apart. Then you pick one up between two fingers and take a closer look.',
      fr: 'Pour le savoir, on ouvre la maquette comme on écarterait un rideau, des deux mains, et les étages se séparent. Il n’y a plus qu’à en attraper un du bout des doigts pour aller voir de près.',
    },
    scene: ClassScene,
    beats: CLASS[0].beats,
    rest: CLASS[0].rest,
    people: CLASS,
  },
  {
    hour: '18:00',
    place: { en: 'On the way out', fr: 'Sur le départ' },
    title: { en: 'The train leaves in ten minutes', fr: 'Le train part dans dix minutes' },
    text: {
      en: 'No time to send yourself a link. You push what you were working on past the edge of the screen and find it on the next one, right where you left off.',
      fr: 'Pas le temps de s’envoyer un lien. Ce qu’on préparait, on le pousse par-dessus le bord de l’écran et on le retrouve sur celui d’à côté, exactement où on en était.',
    },
    scene: TripScene,
    beats: TRIP[0].beats,
    rest: TRIP[0].rest,
    people: TRIP,
  },
  {
    hour: '21:00',
    place: { en: 'On the sofa', fr: 'Dans le canapé' },
    title: { en: 'Did anyone turn off the kitchen light?', fr: 'Quelqu’un a éteint la cuisine ?' },
    text: {
      en: 'Nobody is getting up to check. From the sofa, gamepad in hand, you hop from the clock to the lamp to tonight’s film: the light goes down and the film takes over the screen.',
      fr: 'Personne ne se lèvera pour vérifier. Depuis le canapé, manette en main, on passe de l’heure à la lampe, puis au film du soir : la lumière baisse et le film prend toute la place.',
    },
    scene: LivingScene,
    beats: LIVING[0].beats,
    rest: LIVING[0].rest,
    close: true,
    people: LIVING,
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
    title: { en: 'Nobody went to bed', fr: 'Personne n’est allé se coucher' },
    text: {
      en: 'A perfectly ordinary pair of glasses, honest. Film it with the phone and there it is on the big screen: pinch it with both hands, pull, and it opens into seven pieces. There is even a little room inside the arm, goodness knows what for.',
      fr: 'Une paire de lunettes tout à fait banale, promis. On la filme au téléphone, et la voilà sur le grand écran : il n’y a plus qu’à la pincer des deux mains et à tirer pour qu’elle s’ouvre en sept morceaux. Il y a même un peu de place dans la branche, on se demande bien pour quoi.',
    },
    scene: lazy(() => import('./scenes/lab/ApartScene.vue')),
    ...apartScore,
  },
  {
    hour: '10:00',
    place: { en: 'At the workbench', fr: 'À l’établi' },
    title: { en: 'It only sparked twice this time', fr: 'Seulement deux étincelles, cette fois' },
    text: {
      en: 'Progress: the bench spotted the forgotten wire before the smell of burning did. All that was left was to take it under a fingertip and walk it to its hole, and the light came on.',
      fr: 'Il y a du progrès : l’établi a repéré le fil oublié avant l’odeur de brûlé. Il restait à le prendre du bout du doigt et à le conduire jusqu’à son trou pour que la lampe s’allume.',
    },
    scene: lazy(() => import('./scenes/lab/BenchScene.vue')),
    ...benchScore,
  },
  {
    hour: '14:00',
    place: { en: 'Between two coffees', fr: 'Entre deux cafés' },
    title: { en: 'Will that even fit on a nose?', fr: 'Et ça tiendra sur un nez, ça ?' },
    text: {
      en: 'Only one way to find out: push the circuit off the tablet, catch it with the phone and set it down on the table, life size. Walk around it all you like, it stays where you put it.',
      fr: 'Une seule façon de le savoir : pousser le circuit hors de la tablette, le rattraper avec le téléphone et le poser sur la table, à sa vraie taille. On peut tourner autour autant qu’on veut, il reste où on l’a mis.',
    },
    scene: lazy(() => import('./scenes/lab/SendScene.vue')),
    ...sendScore,
  },
  {
    hour: '16:30',
    place: { en: 'Next door, in the foundry', fr: 'À côté, à la fonderie' },
    title: { en: 'It’s going to need a suit', fr: 'Il va lui falloir une armure' },
    text: {
      en: 'The board sticks out, of course. One click on Fit, and Foundry stretches the case by itself until everything is in. Red and gold will have to wait: there was only yellow left in the printer.',
      fr: 'La carte dépasse, évidemment. Un clic sur Ajuster, et Foundry rallonge le boîtier tout seul jusqu’à ce que tout rentre. Pour le rouge et or, il faudra repasser : il ne restait que du jaune dans l’imprimante.',
    },
    scene: lazy(() => import('./scenes/lab/CaseScene.vue')),
    ...caseScore,
  },
  {
    hour: '21:00',
    place: { en: 'Curtains drawn', fr: 'Rideaux tirés' },
    title: { en: 'It’s finished, and that’s all we’ll say', fr: 'C’est fini, et on n’en dira pas plus' },
    text: {
      en: 'Curtains drawn, you admire it on the big screen from the sofa: one stick to turn it, one trigger to open it into pieces. What is it for? It’s all on the labels, you only have to read them.',
      fr: 'Rideaux tirés, on l’admire en grand depuis le canapé : un stick pour la faire tourner, une gâchette pour l’ouvrir en morceaux. À quoi ça sert ? Tout est écrit sur les étiquettes, il suffit de les lire.',
    },
    scene: lazy(() => import('./scenes/lab/RevealScene.vue')),
    ...revealScore,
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
    ...leakScore,
  },
]
