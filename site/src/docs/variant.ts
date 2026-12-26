import { ref } from 'vue'

/** Which code an example card shows when it has a Mastok variant: one choice for the whole page. */
export const VARIANTS = ['core', 'mastok'] as const
export type Variant = (typeof VARIANTS)[number]

const KEY = 'gestureos-site.variant'

// Storage can be refused (private window, blocked site data): the choice then lasts the visit.
function read(): Variant {
  try {
    return localStorage.getItem(KEY) === 'mastok' ? 'mastok' : 'core'
  } catch {
    return 'core'
  }
}

export const variant = ref<Variant>(read())

export function setVariant(value: Variant) {
  variant.value = value
  try {
    localStorage.setItem(KEY, value)
  } catch {
    /* kept in memory only */
  }
}
