// The project card of the GestureOS Community page: the one reader of the format, the scan of a project's imports and
// the command line. No dependency, Node 18+.
//   node node_modules/gesture-os/skill/card/card.mjs scan [dir]     a draft card on stdout, nothing written
//   node node_modules/gesture-os/skill/card/card.mjs check [file]   validates gesture-os.card.json
import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

export const CARD_VERSION = 1
export const CARD_FILE = 'gesture-os.card.json'
export const STATUSES = ['using', 'planned']
export const WITH = ['mastok', 'anubis-ui']
export const INPUTS = ['mouse', 'touch', 'pen', 'keyboard', 'hands', 'phone', 'gamepad']
export const REPOSITORY_HOSTS = ['github.com', 'gitlab.com', 'codeberg.org']
export const LIMITS = Object.freeze({
  idMin: 2,
  id: 40,
  name: 40,
  group: 40,
  by: 40,
  tagline: 90,
  description: 360,
  uses: 16,
  module: 24,
  url: 200,
  files: 20000,
})

const KEYS = ['card', 'id', 'name', 'group', 'by', 'status', 'tagline', 'description', 'uses', 'with', 'inputs', 'url', 'repository', 'image', 'accent']
const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/
const MODULE = /^[a-z][a-z0-9-]*$/
const IMAGE = /^[a-z0-9-]+\.(webp|png|jpg)$/
const ACCENT = /^#[0-9a-fA-F]{6}$/
const TOOLING = ['vite', 'virtual']
// Control characters and the marks that reorder text on screen: they could make a card read as something else.
const HIDDEN_CHARACTERS = /[\u0000-\u0008\u000e-\u001f\u007f-\u009f\u200b\u200e\u200f\u202a-\u202e\u2066-\u2069]/g

const isRecord = (value) => typeof value === 'object' && value !== null && !Array.isArray(value)
const clean = (value) => value.replace(HIDDEN_CHARACTERS, '').replace(/\s+/g, ' ').trim()
const show = (value) => JSON.stringify(value) ?? String(value)

function textOf(value, field, max, errors) {
  if (typeof value !== 'string') {
    errors.push(value === undefined ? `${field}: required` : `${field}: must be text`)
    return ''
  }
  const out = clean(value)
  // By code points, so an emoji counts once.
  const length = Array.from(out).length
  if (!length) errors.push(`${field}: empty`)
  else if (length > max) errors.push(`${field}: ${length} characters, at most ${max}`)
  return out
}

function localized(value, field, max, errors) {
  if (value === undefined) {
    errors.push(`${field}: required, { "en": "…", "fr": "…" }`)
    return { en: '' }
  }
  if (typeof value === 'string') return { en: textOf(value, `${field}.en`, max, errors) }
  if (!isRecord(value)) {
    errors.push(`${field}: must be text or { "en": "…", "fr": "…" }`)
    return { en: '' }
  }
  for (const key of Object.keys(value)) if (key !== 'en' && key !== 'fr') errors.push(`${field}: unknown key ${show(key)}`)
  const out = { en: textOf(value.en, `${field}.en`, max, errors) }
  if (value.fr !== undefined) out.fr = textOf(value.fr, `${field}.fr`, max, errors)
  return out
}

function listOf(value, field, errors, accept) {
  if (!Array.isArray(value)) {
    errors.push(`${field}: must be a list`)
    return []
  }
  const out = []
  for (const item of value) {
    const problem = accept(item)
    if (problem) errors.push(`${field}: ${show(item)} ${problem}`)
    else if (out.includes(item)) errors.push(`${field}: ${show(item)} is listed twice`)
    else out.push(item)
  }
  return out
}

const subsetOf = (allowed) => (item) => (allowed.includes(item) ? '' : `is not one of ${allowed.join(', ')}`)

function moduleProblem(item) {
  if (typeof item !== 'string' || item.length > LIMITS.module || !MODULE.test(item)) return `is not a module name (lower case, at most ${LIMITS.module})`
  if (TOOLING.includes(item)) return 'is tooling and is never listed'
  return ''
}

function urlOf(value, field, errors, hosts) {
  const refuse = (why) => {
    errors.push(`${field}: ${why}`)
    return ''
  }
  if (typeof value !== 'string') return refuse('must be text')
  if (value.length > LIMITS.url) return refuse(`${value.length} characters, at most ${LIMITS.url}`)
  if (/\s/.test(value) || value !== value.replace(HIDDEN_CHARACTERS, '')) return refuse('has spaces or hidden characters')
  let url
  try {
    url = new URL(value)
  } catch {
    return refuse('is not an address')
  }
  if (url.protocol !== 'https:' || !/^https:\/\//i.test(value)) return refuse('must start with https://')
  if (url.username || url.password) return refuse('must not carry a user name or a password')
  // The parser drops ":443": the written address is looked at too.
  if (url.port || /^https:\/\/[^/?#]*:\d*([/?#]|$)/i.test(value)) return refuse('must not carry a port')
  if (hosts) {
    if (!hosts.includes(url.hostname)) return refuse(`must be on ${hosts.join(', ')}`)
    if (!url.pathname.replace(/\/+$/, '')) return refuse('must point at a repository, not at the host')
  }
  return url.href
}

/** Reads one card. Strict: every problem is returned, nothing is cut or guessed, and it never throws. */
export function parseCard(value, options = {}) {
  if (!isRecord(value)) return { ok: false, errors: ['the card must be a JSON object'] }
  if (typeof value.card === 'number' && value.card > CARD_VERSION)
    return { ok: false, errors: [`card: ${value.card} is a newer format than this tool reads (${CARD_VERSION}): update gesture-os`] }
  const errors = []
  const warnings = []
  for (const key of Object.keys(value)) if (!KEYS.includes(key)) errors.push(`unknown key ${show(key)}`)
  if (value.card !== CARD_VERSION) errors.push(`card: must be ${CARD_VERSION}`)

  const { id } = value
  if (typeof id !== 'string' || id.length < LIMITS.idMin || id.length > LIMITS.id || !ID.test(id))
    errors.push(`id: ${LIMITS.idMin} to ${LIMITS.id} lower case letters, digits and single hyphens`)
  else if (options.id !== undefined && id !== options.id) errors.push(`id: ${show(id)} does not match the file name, expected ${show(options.id)}`)

  const card = { card: CARD_VERSION, id, name: textOf(value.name, 'name', LIMITS.name, errors) }
  if (value.group !== undefined) card.group = textOf(value.group, 'group', LIMITS.group, errors)
  if (value.by !== undefined) card.by = textOf(value.by, 'by', LIMITS.by, errors)
  if (!STATUSES.includes(value.status)) errors.push(`status: must be ${STATUSES.map(show).join(' or ')}`)
  card.status = value.status
  card.tagline = localized(value.tagline, 'tagline', LIMITS.tagline, errors)
  card.description = localized(value.description, 'description', LIMITS.description, errors)
  if (Boolean(card.tagline.fr) !== Boolean(card.description.fr))
    warnings.push(`${card.tagline.fr ? 'description' : 'tagline'}.fr is missing: the French page will show English there`)

  card.uses = listOf(value.uses, 'uses', errors, moduleProblem)
  if (Array.isArray(value.uses) && (value.uses.length < 1 || value.uses.length > LIMITS.uses)) errors.push(`uses: 1 to ${LIMITS.uses} modules`)
  if (value.with !== undefined) card.with = listOf(value.with, 'with', errors, subsetOf(WITH))
  if (value.inputs !== undefined) card.inputs = listOf(value.inputs, 'inputs', errors, subsetOf(INPUTS))
  if (value.url !== undefined) card.url = urlOf(value.url, 'url', errors)
  if (value.repository !== undefined) card.repository = urlOf(value.repository, 'repository', errors, REPOSITORY_HOSTS)
  if (value.image !== undefined) {
    if (typeof value.image !== 'string' || !IMAGE.test(value.image)) errors.push('image: a bare file name such as "my-project.webp" (webp, png or jpg)')
    card.image = value.image
  }
  if (value.accent !== undefined) {
    if (typeof value.accent !== 'string' || !ACCENT.test(value.accent)) errors.push('accent: a colour written #rrggbb')
    card.accent = value.accent
  }
  return errors.length ? { ok: false, errors } : { ok: true, card, warnings }
}

const PACKAGE = /^(gesture-os|mastok|anubis-ui)(\/[^'"\n]*)?$/
// from '…' · import('…') · require('…') · import '…'
const IMPORT = /(?:\bfrom\s*|\bimport\s*\(\s*|\brequire\s*\(\s*|\bimport\s*)(['"])([^'"\n]+)\1/g

/** The specifiers of gesture-os, mastok and anubis-ui imported by one file's text, each once. */
export function modulesIn(sourceText) {
  const found = new Set()
  for (const match of String(sourceText).matchAll(IMPORT)) if (PACKAGE.test(match[2])) found.add(match[2])
  return [...found]
}

/** Module names (the `uses` of a card) and companion packages (its `with`) behind a list of specifiers. */
export function usesFrom(specifiers, gestureOsExports = []) {
  const uses = new Set()
  const companions = new Set()
  const exported = new Set(gestureOsExports)
  const add = (name) => {
    if (MODULE.test(name) && !TOOLING.includes(name)) uses.add(name)
  }
  for (const specifier of specifiers) {
    const [name, module] = specifier.split('/')
    if (name === 'gesture-os') add(module ?? 'gestures')
    else if (WITH.includes(name)) {
      companions.add(name)
      // mastok's drag, hands, presence… sit on the gesture-os module of the same name.
      if (name === 'mastok' && module && exported.has(`./${module}`)) add(module)
    }
  }
  return { uses: [...uses].sort(), with: [...companions].sort() }
}

const SOURCE = /\.(ts|tsx|mts|js|jsx|mjs|vue|svelte)$/
const SKIPPED = ['node_modules', 'dist', 'build', 'vendor', 'coverage']

function readJson(file) {
  try {
    const value = JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''))
    return isRecord(value) ? value : null
  } catch {
    return null
  }
}

// Where Node would find the installed package: the folder itself, then its parents (workspaces).
function installed(dir) {
  for (let at = dir; ; at = dirname(at)) {
    const pkg = readJson(join(at, 'node_modules', 'gesture-os', 'package.json'))
    if (pkg) return pkg
    if (dirname(at) === at) return null
  }
}

function* sources(dir) {
  let entries
  try {
    entries = readdirSync(dir, { withFileTypes: true })
  } catch {
    return
  }
  entries.sort((a, b) => (a.name < b.name ? -1 : 1))
  for (const entry of entries) {
    // A symbolic link is neither: it is never followed.
    if (entry.isDirectory()) {
      if (!entry.name.startsWith('.') && !SKIPPED.includes(entry.name)) yield* sources(join(dir, entry.name))
    } else if (entry.isFile() && SOURCE.test(entry.name)) yield join(dir, entry.name)
  }
}

/** Reads a project from the disk: what it imports of GestureOS, and with what. */
export function scanProject(dir) {
  const root = resolve(dir)
  if (!statSync(root).isDirectory()) throw new Error(`${dir} is not a folder`)
  const pkg = readJson(join(root, 'package.json')) ?? {}
  const gestureOs = installed(root)
  const specifiers = new Set()
  let files = 0
  let read = 0
  for (const file of sources(root)) {
    if (read++ >= LIMITS.files) break
    let found
    try {
      found = modulesIn(readFileSync(file, 'utf8'))
    } catch {
      continue
    }
    for (const specifier of found) specifiers.add(specifier)
    if (found.some((s) => s === 'gesture-os' || s.startsWith('gesture-os/'))) files++
  }
  const dependencies = { ...pkg.peerDependencies, ...pkg.devDependencies, ...pkg.dependencies }
  const { uses, with: imported } = usesFrom(specifiers, Object.keys(gestureOs?.exports ?? {}))
  // anubis-ui is a build tool most projects never import: a dependency on it counts.
  const companions = WITH.filter((name) => imported.includes(name) || name in dependencies).sort()
  return {
    name: typeof pkg.name === 'string' ? pkg.name : '',
    version: typeof gestureOs?.version === 'string' ? gestureOs.version : String(dependencies['gesture-os'] ?? ''),
    uses,
    with: companions,
    files,
  }
}

const slug = (value) =>
  value
    .replace(/^@[^/]*\//, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, LIMITS.id)
    .replace(/-+$/, '')

function draft(dir) {
  const found = scanProject(dir)
  const folder = basename(resolve(dir))
  const id = [slug(found.name), slug(folder), 'my-project'].find((candidate) => candidate.length >= LIMITS.idMin)
  const card = {
    card: CARD_VERSION,
    id,
    name: Array.from(found.name.replace(/^@[^/]*\//, '') || folder).slice(0, LIMITS.name).join(''),
    status: found.files ? 'using' : 'planned',
    tagline: { en: '' },
    description: { en: '' },
    uses: found.uses,
    ...(found.with.length ? { with: found.with } : {}),
  }
  return { card, found }
}

// The scan and the card side by side, for a project that says it uses the library.
function compare(card, dir) {
  const errors = []
  const warnings = []
  if (card.status !== 'using') return { errors, warnings }
  const { uses } = scanProject(dir)
  for (const name of card.uses) if (!uses.includes(name)) errors.push(`uses: ${show(name)} is listed but no file imports it`)
  for (const name of uses) if (!card.uses.includes(name)) warnings.push(`uses: ${show(name)} is imported but not listed`)
  return { errors, warnings }
}

function check(file) {
  let value
  try {
    value = JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''))
  } catch (error) {
    return { errors: [error.code === 'ENOENT' ? `${file}: no such file` : `${file}: ${error.message.replace(/\s+/g, ' ')}`], warnings: [] }
  }
  const result = parseCard(value)
  if (!result.ok) return { errors: result.errors, warnings: [] }
  const dir = dirname(resolve(file))
  // In a project: the card at its root, or any card beside a package.json.
  const inProject = basename(file) === CARD_FILE || existsSync(join(dir, 'package.json'))
  const scanned = inProject ? compare(result.card, dir) : { errors: [], warnings: [] }
  return { errors: scanned.errors, warnings: [...result.warnings, ...scanned.warnings] }
}

const USAGE = `usage: card.mjs scan [dir]     print a draft card
       card.mjs check [file]   validate ${CARD_FILE}`

function main([command, target, ...rest]) {
  if (rest.length || (command !== 'scan' && command !== 'check')) {
    console.error(USAGE)
    return 1
  }
  if (command === 'scan') {
    try {
      const { card, found } = draft(target ?? '.')
      console.log(JSON.stringify(card, null, 2))
      // On stderr: stdout stays a card that can be redirected to a file.
      console.error(`gesture-os ${found.version || 'not found'}, imported by ${found.files} file${found.files === 1 ? '' : 's'}`)
      return 0
    } catch (error) {
      console.error(`error: ${error.message}`)
      return 1
    }
  }
  const file = target ?? CARD_FILE
  const { errors, warnings } = check(file)
  for (const warning of warnings) console.error(`warning: ${warning}`)
  for (const error of errors) console.error(`error: ${error}`)
  if (errors.length) return 1
  console.log(`ok: ${file}`)
  return 0
}

const run = () => {
  try {
    return import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href
  } catch {
    return false
  }
}
if (run()) process.exitCode = main(process.argv.slice(2))
