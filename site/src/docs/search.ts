import { computed, ref } from 'vue'
import type { ApiSymbol } from './contract'
import { locale } from '../shell/prefs'
import { kindName, t } from './i18n'
import { describe, modules, type Module, type Ref } from './registry'

export const query = ref('')

const PER_MODULE = 12

export const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

// Rebuilt only when the language changes: some 950 symbols, too many to fold on every key.
const index = computed(() => {
  const l = t.value
  return modules.flatMap((module) =>
    module.own.map((symbol) => ({
      module,
      symbol,
      name: plain(symbol.name),
      text: plain(`${symbol.name} ${module.path} ${symbol.kind} ${kindName(symbol.kind, l)} ${describe(module, symbol, locale.value)}`),
    })),
  )
})

/** Lower is better: exact name, name starts with, name contains, the rest. */
const score = (name: string, q: string) => (name === q ? 0 : name.startsWith(q) ? 1 : name.includes(q) ? 2 : 3)

const scored = computed(() => {
  const q = plain(query.value.trim())
  if (!q) return []
  return index.value
    .filter((item) => item.text.includes(q))
    .map((item) => ({ ...item, score: score(item.name, q) }))
})

export interface Hits {
  module: Module
  symbols: ApiSymbol[]
  more: number
}

export const results = computed<Hits[]>(() =>
  modules.flatMap((module) => {
    const hits = scored.value.filter((h) => h.module === module).sort((a, b) => a.score - b.score)
    if (!hits.length) return []
    return [{ module, symbols: hits.slice(0, PER_MODULE).map((h) => h.symbol), more: hits.length - PER_MODULE }]
  }),
)

export const bestMatch = computed<Ref | undefined>(() =>
  scored.value.reduce<(typeof scored.value)[number] | undefined>((best, hit) => (!best || hit.score < best.score ? hit : best), undefined),
)
