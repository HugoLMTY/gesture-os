import { computed } from 'vue'
import { locale } from './prefs'

export interface Text { en: string; fr: string }

const en = {
  language: 'Language',
  toLight: 'Switch to the light theme',
  toDark: 'Switch to the dark theme',
  pause: 'Pause the animations',
  play: 'Play the animations',
  demoError: 'This demo stopped on an error.',
}

const fr: typeof en = {
  language: 'Langue',
  toLight: 'Passer au thème clair',
  toDark: 'Passer au thème sombre',
  pause: 'Mettre les animations en pause',
  play: 'Lancer les animations',
  demoError: 'Cette démo s’est arrêtée sur une erreur.',
}

export const t = computed(() => (locale.value === 'fr' ? fr : en))
export const tr = (text: Text) => text[locale.value]
