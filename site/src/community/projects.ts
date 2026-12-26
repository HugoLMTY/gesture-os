// The project cards of the Community page ("Built with GestureOS"): what the build and the page share. Pure. The cards
// themselves are read by `skill/card/card.mjs`, the same reader a project uses on its own card.
import type { CardInput, LocalizedText, ProjectCard } from '../../../skill/card/card.mjs'
import type { MastokLocale } from 'mastok'
import { REPO } from './links.ts'

/** The listed ids first, in that order, then the others by name. A listed id with no card is a mistake. */
export function orderProjects(cards: ProjectCard[], order: string[]): ProjectCard[] {
  const missing = order.filter((id) => !cards.some((c) => c.id === id))
  if (missing.length) throw new Error(`order.json names ${missing.join(', ')}: no such card`)
  const rank = (c: ProjectCard) => (order.includes(c.id) ? order.indexOf(c.id) : order.length)
  return [...cards].sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name, 'en'))
}

/** A card's text in the page's language, else English. French spaces its punctuation: no line starts with the mark. */
export const localText = (value: LocalizedText, locale: MastokLocale): string => (value[locale] ?? value.en).replace(/ (?=[:;!?»])/g, '\u00a0')

/** The modules that have a page in `docs/`. */
const PAGES = ['gestures', 'panels', 'layout', 'hands', 'apps', 'home', 'grid', 'pages', 'presence', 'handoff', 'relay', 'view']

const LABELS: Record<string, Record<MastokLocale, string>> = {
  apps: { en: 'Applications', fr: 'Applications' },
  drag: { en: 'Drag and drop', fr: 'Glisser-déposer' },
  gestures: { en: 'Gestures', fr: 'Gestes' },
  grid: { en: 'Widget grid', fr: 'Grille de widgets' },
  handoff: { en: 'Screen to screen', fr: 'D’un écran à l’autre' },
  hands: { en: 'Hand tracking', fr: 'Suivi des mains' },
  home: { en: 'Home screen', fr: 'Écran d’accueil' },
  layout: { en: 'Layout', fr: 'Mise en page' },
  pages: { en: 'Pages', fr: 'Pages' },
  panels: { en: 'Floating panels', fr: 'Fenêtres flottantes' },
  presence: { en: 'Presence', fr: 'Présence' },
  relay: { en: 'Relay', fr: 'Relais' },
  space: { en: 'Free pages', fr: 'Pages libres' },
  transport: { en: 'Transport', fr: 'Transport' },
  view: { en: 'View navigation', fr: 'Navigation dans la vue' },
}

export const moduleLabel = (name: string, locale: MastokLocale): string => (Object.hasOwn(LABELS, name) ? LABELS[name]![locale] : name)

export const moduleDoc = (name: string): string | null => (PAGES.includes(name) ? `${REPO}/blob/main/docs/${name}.md` : null)

export const INPUT_LABELS: Record<CardInput, Record<MastokLocale, string>> = {
  mouse: { en: 'Mouse', fr: 'Souris' },
  touch: { en: 'Touch', fr: 'Tactile' },
  pen: { en: 'Pen', fr: 'Stylet' },
  keyboard: { en: 'Keyboard', fr: 'Clavier' },
  hands: { en: 'Hands, seen by a camera', fr: 'Mains, vues par une caméra' },
  phone: { en: 'Phone', fr: 'Téléphone' },
  gamepad: { en: 'Gamepad', fr: 'Manette' },
}
