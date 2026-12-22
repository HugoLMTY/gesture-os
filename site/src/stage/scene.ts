import { computed, inject } from 'vue'
import { locale } from '../shell/prefs'
import { CLOCK } from './beats'

/** What a scene needs: its clock, and the language of the few words it shows. */
export function useScene() {
  const clock = inject(CLOCK)!
  return { ...clock, fr: computed(() => locale.value === 'fr') }
}
