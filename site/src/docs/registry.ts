import type { Api, ApiSymbol, Kind, ModuleDoc, ModuleGroup, SymbolNotes, Text } from './contract'
import { blocks, firstSentence } from './text'

export const REPOSITORY = 'https://github.com/HugoLMTY/gesture-os'
export const guideUrl = (guide: string) => `${REPOSITORY}/blob/main/docs/${guide}`
export const sourceUrl = (s: ApiSymbol) => `${REPOSITORY}/blob/main/${s.file}#L${s.line}`

// The order of the modules on the site; an entry not named here comes after, in api order.
const ORDER = [
  'core', 'vite', 'panels', 'panels-vue', 'grid', 'grid-vue', 'drag', 'pages', 'pages-vue', 'apps', 'apps-vue',
  'home', 'home-vue', 'space', 'layout', 'layout-vue', 'hands', 'view', 'transport', 'handoff', 'presence', 'relay', 'server',
]

export interface Module {
  id: string
  path: string
  title: Text
  summary: Text
  needs?: Text
  guide?: string
  examples?: string[]
  example?: ModuleDoc['example']
  more?: ModuleDoc['more']
  groups: ModuleGroup[]
  notes: Record<string, SymbolNotes>
  /** The entry's own symbols: those it only passes on have no page here. */
  own: ApiSymbol[]
  byName: Map<string, ApiSymbol>
  featured: ApiSymbol[]
  /** Featured first, then the others in api order: the order of the pager. */
  ordered: ApiSymbol[]
  /** Entries this one passes symbols on from. */
  passes: string[]
  /** Name → the entry that owns it, for each symbol this one only passes on. */
  passed: Map<string, string>
}

export interface Ref {
  module: Module
  symbol: ApiSymbol
}

// A missing api.json or module file gives a smaller reference, not a build error.
// api.json is large: it stays a file of its own, asked for at load, which everything that imports this file waits for.
const generated = import.meta.glob<string>('../generated/api.json', { eager: true, query: '?url', import: 'default' })
const written = import.meta.glob<ModuleDoc | undefined>('./modules/*.ts', { eager: true, import: 'default' })

async function load(url: string | undefined): Promise<Api> {
  const response = url ? await fetch(url).catch(() => undefined) : undefined
  const read = response?.ok ? await (response.json() as Promise<Api>).catch(() => undefined) : undefined
  return read ?? { version: '', entries: [] }
}
export const api = await load(Object.values(generated)[0])
const docs = new Map(Object.values(written).flatMap((doc) => (doc?.path ? [[doc.path, doc] as const] : [])))

export const isValue = (kind: Kind) => kind === 'function' || kind === 'const' || kind === 'class'

const slug = (path: string) => (path === 'gesture-os' ? 'core' : path.replace(/^gesture-os\//, '').replaceAll('/', '-'))
const ENTRY_POINT = /^(create|attach|provide|use|bind)/

function fallbackGroups(own: ApiSymbol[]): ModuleGroup[] {
  const named = (kinds: Kind[]) => own.filter((s) => kinds.includes(s.kind)).map((s) => s.name)
  return [
    { title: { en: 'Functions', fr: 'Fonctions' }, names: named(['function', 'class']) },
    { title: { en: 'Constants', fr: 'Constantes' }, names: named(['const']) },
    { title: { en: 'Types', fr: 'Types' }, names: [], types: named(['interface', 'type']) },
  ]
}

function build(entry: Api['entries'][number]): Module {
  const doc = docs.get(entry.path)
  const own = entry.symbols.filter((s) => !s.from)
  const byName = new Map<string, ApiSymbol>()
  for (const s of own) if (!byName.has(s.name)) byName.set(s.name, s)

  let featured = (doc?.featured ?? []).flatMap((name) => byName.get(name) ?? [])
  if (!doc) {
    const functions = own.filter((s) => s.kind === 'function')
    const starts = functions.filter((s) => ENTRY_POINT.test(s.name))
    featured = starts.length ? starts : functions.slice(0, 6)
  }
  const id = doc?.id ?? slug(entry.path)
  const about = blocks(entry.doc).find((b) => b.kind === 'text')?.lines.join(' ') ?? ''
  return {
    id,
    path: entry.path,
    title: doc?.title ?? { en: entry.path, fr: entry.path },
    summary: doc?.summary ?? { en: about, fr: about },
    needs: doc?.needs,
    guide: doc?.guide,
    examples: doc?.examples,
    example: doc?.example,
    more: doc?.more,
    groups: doc?.groups ?? fallbackGroups(own),
    notes: doc?.notes ?? {},
    own: [...byName.values()],
    byName,
    featured,
    ordered: [...new Set([...featured, ...byName.values()])],
    passes: [...new Set(entry.symbols.flatMap((s) => s.from ?? []))],
    passed: new Map(entry.symbols.flatMap((s) => (s.from ? [[s.name, s.from] as const] : []))),
  }
}

const rank = (m: Module) => (ORDER.indexOf(m.id) + 1 || ORDER.length + 1)
export const modules: Module[] = api.entries.map(build).sort((a, b) => rank(a) - rank(b))
export const moduleById = new Map(modules.map((m) => [m.id, m]))
export const moduleByPath = new Map(modules.map((m) => [m.path, m]))

const owners = new Map<string, Ref>()
for (const module of modules) for (const symbol of module.own) if (!owners.has(symbol.name)) owners.set(symbol.name, { module, symbol })

/** What a name written in `from` points to: the same module first, else the first entry that owns it. */
export function resolve(name: string, from?: Module): Ref | undefined {
  const local = from?.byName.get(name)
  return local ? { module: from!, symbol: local } : owners.get(name)
}

/** A symbol in one line: the summary written by hand, else the first sentence of its comment. */
export function describe(m: Module, s: ApiSymbol, locale: keyof Text) {
  return m.notes[s.name]?.summary?.[locale] ?? firstSentence(s.doc)
}

export const moduleHref = (m: Module) => `#/${m.id}`
export const hrefOf = (module: Module, symbol: ApiSymbol) => `#/${module.id}/${encodeURIComponent(symbol.name)}`

/** The names of the three most useful featured symbols, as an import line. */
export function moduleImport(m: Module) {
  const values = m.featured.filter((s) => isValue(s.kind))
  const picked = (values.length ? values : m.featured).slice(0, 3)
  if (!picked.length) return ''
  return `import ${values.length ? '' : 'type '}{ ${picked.map((s) => s.name).join(', ')} } from '${m.path}'`
}
export const symbolImport = (m: Module, s: ApiSymbol) => `import ${isValue(s.kind) ? '' : 'type '}{ ${s.name} } from '${m.path}'`

/** The guide of a symbol: its own, else its group's, else its module's. */
export function guideOf(m: Module, s: ApiSymbol) {
  const group = m.groups.find((g) => g.names.includes(s.name) || g.types?.includes(s.name))
  return m.notes[s.name]?.guide ?? group?.guide ?? m.guide
}

const functions: Ref[] = modules.flatMap((module) => module.own.filter((s) => s.kind === 'function').map((symbol) => ({ module, symbol })))

/** The functions that take or return a type, those of its own module first. */
export function usedBy(type: ApiSymbol, from: Module, max = 12): Ref[] {
  const word = new RegExp(`(?<![\\w$.])${type.name.replaceAll('$', '\\$')}(?![\\w$])`)
  const found = functions.filter(({ symbol }) =>
    [symbol.returns, ...(symbol.params ?? []).map((p) => p.type)].some((text) => text && word.test(text)),
  )
  return found.sort((a, b) => Number(b.module === from) - Number(a.module === from)).slice(0, max)
}
