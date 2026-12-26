import { computed, inject } from 'vue'
import { locale } from '../shell/prefs'
import { CLOCK, WHO } from './beats'

/** What a scene needs: its clock, who is chosen if its moment has people, and the language of the few words it shows. */
export function useScene() {
  const clock = inject(CLOCK)!
  const who = inject(WHO, computed(() => undefined))
  return { ...clock, who, fr: computed(() => locale.value === 'fr') }
}
