import { ref, watch } from 'vue'
import { resolveLocale, type MastokLocale } from 'mastok'

export type Theme = 'light' | 'dark'

// Storage can be refused (private window, blocked site data): the choice then lasts the visit.
function read<T extends string>(key: string, allowed: readonly T[]): T | null {
  try {
    const value = localStorage.getItem(`gestureos-site.${key}`) as T | null
    return value && allowed.includes(value) ? value : null
  } catch {
    return null
  }
}

function save(key: string, value: string) {
  try {
    localStorage.setItem(`gestureos-site.${key}`, value)
  } catch {
    /* kept in memory only */
  }
}

export const locale = ref<MastokLocale>(read('locale', ['en', 'fr']) ?? resolveLocale('auto'))
export const theme = ref<Theme>(read('theme', ['light', 'dark']) ?? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'))

watch(locale, (value) => (document.documentElement.lang = value), { immediate: true })
watch(
  theme,
  (value) => {
    document.body.classList.toggle('body--light', value === 'light')
    document.body.classList.toggle('body--dark', value === 'dark')
  },
  { immediate: true },
)

// Only an explicit choice is stored: until then the browser's settings keep ruling.
export function setLocale(value: MastokLocale) {
  locale.value = value
  save('locale', value)
}

export function setTheme(value: Theme) {
  theme.value = value
  save('theme', value)
}
