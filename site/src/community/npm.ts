// Turns npm's search answer into the cards of the Community page. Pure: no Vue, no network.
// Everything in the answer is written by strangers and shown on the project's own site: nothing in it is trusted, and
// nothing here throws.
import { KEYWORD, MAX_DESCRIPTION, MAX_ENTRIES, MAX_NAME, MAX_PUBLISHER, MAX_VERSION } from './config.ts'

export interface CommunityEntry {
  name: string
  kind: 'app'
  description: string
  version: string
  /** ISO 8601, or null. */
  date: string | null
  /** The npm user who published it, or empty. */
  by: string
  /** Always built from the name. */
  npm: string
  repository: string | null
  featured: boolean
}

const NAME = /^(@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*$/
const VERSION = /^[0-9A-Za-z.+-]+$/
const DATE = /^\d{4}-\d{2}-\d{2}(T[\d:.]+(Z|[+-]\d{2}:?\d{2})?)?$/
const HOSTS = ['github.com', 'gitlab.com', 'codeberg.org']
// Control characters and the marks that reorder text on screen: they could make a card read as something else.
const HIDDEN_CHARACTERS = /[\u0000-\u0008\u000e-\u001f\u007f-\u009f\u200b\u200e\u200f\u202a-\u202e\u2066-\u2069]/g

const record = (value: unknown): Record<string, unknown> => (typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {})

const text = (value: unknown): string => (typeof value === 'string' ? value.replace(HIDDEN_CHARACTERS, '').replace(/\s+/g, ' ').trim() : '')

function cut(value: string, max: number): string {
  // By code points, so an emoji is never split in two.
  const chars = Array.from(value)
  return chars.length > max ? `${chars.slice(0, max - 1).join('').trimEnd()}…` : value
}

function dateOf(value: unknown): string | null {
  if (typeof value !== 'string' || !DATE.test(value)) return null
  const time = Date.parse(value)
  return Number.isFinite(time) ? new Date(time).toISOString() : null
}

function repositoryOf(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > 300) return null
  let url: URL
  try {
    url = new URL(value.replace(/^git\+/, ''))
  } catch {
    return null
  }
  if (url.protocol !== 'https:' || url.username || url.password || url.port || !HOSTS.includes(url.hostname)) return null
  const path = url.pathname.replace(/\/+$/, '').replace(/\.git$/, '')
  return path ? `https://${url.hostname}${path}` : null
}

function entryOf(object: unknown): CommunityEntry | null {
  const pkg = record(record(object).package)
  const name = pkg.name
  if (typeof name !== 'string' || name.length > MAX_NAME || !NAME.test(name)) return null
  // The search is fuzzy: only a package that really carries the keyword is listed.
  if (!Array.isArray(pkg.keywords) || !pkg.keywords.includes(KEYWORD)) return null
  const version = typeof pkg.version === 'string' && pkg.version.length <= MAX_VERSION && VERSION.test(pkg.version) ? pkg.version : ''
  const by = text(record(pkg.publisher).username)
  return {
    name,
    kind: 'app',
    description: cut(text(pkg.description), MAX_DESCRIPTION),
    version,
    date: dateOf(pkg.date),
    // "GitHub Actions" is what npm says for a package published by a workflow: not a person.
    by: by.length <= MAX_PUBLISHER && by !== 'GitHub Actions' ? by : '',
    npm: `https://www.npmjs.com/package/${name}`,
    repository: repositoryOf(record(pkg.links).repository),
    featured: false,
  }
}

/** Featured first, then newest first, then by name; a name appears once. */
export function entriesFrom(answer: unknown, o: { hidden: string[]; featured: string[] }): CommunityEntry[] {
  const objects = record(answer).objects
  if (!Array.isArray(objects)) return []
  const found = new Map<string, CommunityEntry>()
  for (const object of objects) {
    const entry = entryOf(object)
    if (!entry || found.has(entry.name) || o.hidden.includes(entry.name)) continue
    found.set(entry.name, { ...entry, featured: o.featured.includes(entry.name) })
  }
  const time = (e: CommunityEntry) => (e.date ? Date.parse(e.date) : -Infinity)
  return [...found.values()]
    .sort((a, b) => Number(b.featured) - Number(a.featured) || (time(a) === time(b) ? 0 : time(b) - time(a)) || a.name.localeCompare(b.name, 'en'))
    .slice(0, MAX_ENTRIES)
}
