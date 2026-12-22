// The project card of the GestureOS Community page: the one reader of the format, the scan of a project's imports and
// the command line. No dependency, Node 18+.
//   node node_modules/gesture-os/skill/card/card.mjs scan [dir]     a draft card on stdout, nothing written
//   node node_modules/gesture-os/skill/card/card.mjs check [file]   validates gesture-os.card.json
//   node node_modules/gesture-os/skill/card/card.mjs shots <url>…   takes its screens (needs the project's Playwright)
import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs'
import { createRequire } from 'node:module'
import { mkdir, readFile } from 'node:fs/promises'
import { basename, dirname, join, relative, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

export const CARD_VERSION = 1
export const CARD_FILE = 'gesture-os.card.json'
/** Where a project keeps the screens its card lists, beside the card. */
export const IMAGES_DIR = 'gesture-os.card'
/** How a screen is taken: 1280 × 800 at device scale 1.5, so a 1920 × 1200 JPEG. */
export const SHOT = Object.freeze({ width: 1280, height: 800, scale: 1.5, type: 'jpeg', quality: 80 })
/** What to give `browser.newContext()` so that a screen matches those of `shots`. */
export function shotContext(options = {}) {
  return {
    viewport: { width: SHOT.width, height: SHOT.height },
    deviceScaleFactor: SHOT.scale,
    colorScheme: options.dark ? 'dark' : 'light',
    reducedMotion: options.motion ? 'no-preference' : 'reduce',
    ...(options.locale ? { locale: options.locale } : {}),
  }
}
/** What to give `page.screenshot()`, with the path to add. */
export function shotFile() {
  return { type: SHOT.type, quality: SHOT.quality }
}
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
  images: 4,
  alt: 140,
  imageNumber: 9,
  imageWidth: 1280,
  imageBytes: 500 * 1024,
})

const KEYS = ['card', 'id', 'name', 'group', 'by', 'status', 'tagline', 'description', 'uses', 'with', 'inputs', 'url', 'repository', 'images', 'accent']
const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/
const MODULE = /^[a-z][a-z0-9-]*$/
// `<id>-<n>.<type>`: the id is compared with the card's own.
const IMAGE = /^([a-z0-9]+(?:-[a-z0-9]+)*)-[1-9]\.(jpg|png|webp)$/
const ACCENT = /^#[0-9a-fA-F]{6}$/
// A BCP 47 tag, loosely: a language, then subtags.
const LOCALE = /^[a-z]{2,3}(-[a-z0-9]{1,8})*$/i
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

function imagesOf(value, id, errors) {
  if (!Array.isArray(value)) {
    errors.push('images: must be a list')
    return []
  }
  if (value.length < 1 || value.length > LIMITS.images) errors.push(`images: 1 to ${LIMITS.images} images`)
  const out = []
  value.forEach((item, i) => {
    const at = `images[${i}]`
    if (!isRecord(item)) {
      errors.push(`${at}: must be { "file": "…", "alt": { "en": "…" } }`)
      return
    }
    for (const key of Object.keys(item)) if (key !== 'file' && key !== 'alt') errors.push(`${at}: unknown key ${show(key)}`)
    const { file } = item
    const name = typeof file === 'string' ? IMAGE.exec(file) : null
    if (!name || (typeof id === 'string' && name[1] !== id))
      errors.push(`${at}.file: ${show(file)} is not "${typeof id === 'string' ? id : '<id>'}-<n>" with n from 1 to ${LIMITS.imageNumber}, then .jpg, .png or .webp`)
    else if (out.some((other) => other.file === file)) errors.push(`${at}.file: ${show(file)} is listed twice`)
    out.push({ file, alt: localized(item.alt, `${at}.alt`, LIMITS.alt, errors) })
  })
  return out
}

/** The type and size of a PNG, JPEG or WebP, from its header only. `null` when it is none of them. */
export function imageInfo(bytes) {
  const u8 = (at) => bytes[at] ?? 0
  const u16 = (at) => (u8(at) << 8) | u8(at + 1)
  const u16le = (at) => u8(at) | (u8(at + 1) << 8)
  const u24le = (at) => u16le(at) | (u8(at + 2) << 16)
  const ascii = (at, text) => [...text].every((char, i) => u8(at + i) === char.charCodeAt(0))
  const info = (type, width, height) => (width > 0 && height > 0 ? { type, width, height } : null)

  if (u8(0) === 0x89 && ascii(1, 'PNG\r\n\x1a\n')) {
    if (bytes.length < 24 || !ascii(12, 'IHDR')) return null
    return info('png', u16(16) * 0x10000 + u16(18), u16(20) * 0x10000 + u16(22))
  }
  if (u8(0) === 0xff && u8(1) === 0xd8) {
    let at = 2
    while (at + 4 <= bytes.length) {
      if (u8(at) !== 0xff) return null
      const marker = u8(at + 1)
      // Fill bytes, then the markers that stand alone.
      if (marker === 0xff) at += 1
      else if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) at += 2
      // The picture's data, or its end: no frame header came before.
      else if (marker === 0xd9 || marker === 0xda) return null
      else if (marker >= 0xc0 && marker <= 0xc2) return at + 9 <= bytes.length ? info('jpg', u16(at + 7), u16(at + 5)) : null
      else {
        const length = u16(at + 2)
        if (length < 2) return null
        at += 2 + length
      }
    }
    return null
  }
  if (ascii(0, 'RIFF') && ascii(8, 'WEBP') && bytes.length >= 30) {
    if (ascii(12, 'VP8 ')) return ascii(23, '\x9d\x01\x2a') ? info('webp', u16le(26) & 0x3fff, u16le(28) & 0x3fff) : null
    if (ascii(12, 'VP8L')) {
      if (u8(20) !== 0x2f) return null
      const bits = u16le(21) + u16le(23) * 0x10000
      return info('webp', (bits & 0x3fff) + 1, ((bits >>> 14) & 0x3fff) + 1)
    }
    if (ascii(12, 'VP8X')) return info('webp', u24le(24) + 1, u24le(27) + 1)
  }
  return null
}

/** What is wrong with one screen of a card, as reasons to read. `info` is what `imageInfo` gave. */
export function imageProblems(info, byteLength, file) {
  const problems = []
  if (!info) problems.push('not a readable jpg, png or webp image')
  else {
    if (!file.endsWith(`.${info.type}`)) problems.push(`is a ${info.type} image, the extension says otherwise`)
    if (info.width < LIMITS.imageWidth) problems.push(`${info.width} px wide, at least ${LIMITS.imageWidth}`)
    if (Math.abs(info.width / info.height - 1.6) > 1.6 * 0.02) problems.push(`${info.width} × ${info.height} is not 16:10`)
  }
  if (byteLength > LIMITS.imageBytes) problems.push(`${Math.ceil(byteLength / 1024)} KB, at most ${LIMITS.imageBytes / 1024}`)
  return problems
}

/** Reads one card. Strict: every problem is returned, nothing is cut or guessed, and it never throws. */
export function parseCard(value, options = {}) {
  if (!isRecord(value)) return { ok: false, errors: ['the card must be a JSON object'] }
  if (typeof value.card === 'number' && value.card > CARD_VERSION)
    return { ok: false, errors: [`card: ${value.card} is a newer format than this tool reads (${CARD_VERSION}): update gesture-os`] }
  const errors = []
  const warnings = []
  for (const key of Object.keys(value))
    if (key === 'image') errors.push('image: replaced by "images"')
    else if (!KEYS.includes(key)) errors.push(`unknown key ${show(key)}`)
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
  if (value.inputs === undefined || (Array.isArray(value.inputs) && !value.inputs.length))
    warnings.push(`inputs: empty, say how the project is driven (${INPUTS.join(', ')})`)
  if (value.url !== undefined) card.url = urlOf(value.url, 'url', errors)
  if (value.repository !== undefined) card.repository = urlOf(value.repository, 'repository', errors, REPOSITORY_HOSTS)
  if (value.images !== undefined) card.images = imagesOf(value.images, typeof id === 'string' && ID.test(id) ? id : undefined, errors)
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
    inputs: [],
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

// The screens beside the card: each listed one must be there and fit, and nothing else should lie around.
function screens(card, dir) {
  const errors = []
  const warnings = []
  const listed = (card.images ?? []).map((image) => image.file)
  for (const name of listed) {
    let bytes
    try {
      bytes = readFileSync(join(dir, IMAGES_DIR, name))
    } catch (error) {
      errors.push(`images: ${IMAGES_DIR}/${name}: ${error.code === 'ENOENT' ? 'no such file' : error.code}`)
      continue
    }
    for (const problem of imageProblems(imageInfo(bytes), bytes.length, name)) errors.push(`images: ${IMAGES_DIR}/${name}: ${problem}`)
  }
  for (const name of filesIn(join(dir, IMAGES_DIR))) if (!listed.includes(name)) warnings.push(`images: ${IMAGES_DIR}/${name} is not listed in the card`)
  return { errors, warnings }
}

function filesIn(dir) {
  try {
    return readdirSync(dir)
      .filter((name) => !name.startsWith('.'))
      .sort()
  } catch {
    return []
  }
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
  const images = inProject ? screens(result.card, dir) : { errors: [], warnings: [] }
  return { errors: [...scanned.errors, ...images.errors], warnings: [...result.warnings, ...scanned.warnings, ...images.warnings] }
}

/** The arguments of `shots`, read: the addresses and the options. */
export function parseShotArgs(args) {
  const options = { urls: [], dark: false, motion: false, locale: '', wait: 1200, selector: '', dir: '.' }
  const fail = (error) => ({ ok: false, error })
  for (let i = 0; i < args.length; i++) {
    const arg = args[i]
    if (arg === '--dark') options.dark = true
    else if (arg === '--motion') options.motion = true
    else if (arg === '--wait' || arg === '--selector' || arg === '--dir' || arg === '--locale') {
      const value = args[++i]
      if (value === undefined || value === '' || value.startsWith('--')) return fail(`${arg} needs a value`)
      if (arg === '--wait') {
        if (!/^\d+$/.test(value)) return fail(`--wait: ${show(value)} is not a number of milliseconds`)
        options.wait = Number(value)
      } else if (arg === '--locale' && !LOCALE.test(value)) return fail(`--locale: ${show(value)} is not a language tag such as fr-FR`)
      else options[arg.slice(2)] = value
    } else if (arg.startsWith('--')) return fail(`unknown option ${arg}`)
    else if (!/^(https?|file):\/\//i.test(arg) || !URL.canParse(arg)) return fail(`${show(arg)} is not an address such as http://localhost:5173/`)
    else options.urls.push(arg)
  }
  return options.urls.length ? { ok: true, options } : fail('give at least one address')
}

/** The numbers of the next `count` screens of a card, after the highest one among `names`. */
export function nextShotNumbers(names, id, count) {
  let last = 0
  for (const name of names) {
    const match = IMAGE.exec(name)
    if (match && match[1] === id) last = Math.max(last, Number(name.charAt(id.length + 1)))
  }
  if (last + count > LIMITS.imageNumber)
    return { ok: false, error: `${IMAGES_DIR}/ goes up to ${id}-${last}: no number left for ${count} more (at most ${LIMITS.imageNumber}), delete some first` }
  return { ok: true, numbers: Array.from({ length: count }, (_, i) => last + 1 + i) }
}

// The id the files are named after: the card's when there is one, else the draft's.
function shotId(dir) {
  const file = join(dir, CARD_FILE)
  if (!existsSync(file)) return draft(dir).card.id
  const id = readJson(file)?.id
  if (typeof id !== 'string' || id.length < LIMITS.idMin || id.length > LIMITS.id || !ID.test(id))
    throw new Error(`${file} has no valid id: run check`)
  return id
}

/** The folders whose Playwright `shots` tries, in order: `dir`, then `cwd` when it is another one. */
export function playwrightFolders(dir, cwd) {
  return [...new Set([resolve(dir), resolve(cwd)])]
}

// The project's own Playwright, else one that this process can import. This tool ships none.
async function chromiumOf(dir) {
  for (const folder of playwrightFolders(dir, process.cwd())) {
    try {
      return createRequire(join(folder, 'package.json'))('playwright').chromium
    } catch {
      // not in this one: the next
    }
  }
  try {
    const found = await import('playwright')
    return found.chromium ?? found.default?.chromium
  } catch {
    return undefined
  }
}

async function shots(args) {
  const read = parseShotArgs(args)
  if (!read.ok) {
    console.error(`error: ${read.error}`)
    console.error(USAGE)
    return 1
  }
  const { urls, wait, selector, dir } = read.options
  let browser
  try {
    if (!statSync(dir).isDirectory()) throw new Error(`${dir} is not a folder`)
    const id = shotId(dir)
    const folder = join(dir, IMAGES_DIR)
    const next = nextShotNumbers(filesIn(folder), id, urls.length)
    if (!next.ok) throw new Error(next.error)
    const chromium = await chromiumOf(dir)
    if (!chromium) {
      console.error('error: Playwright is not in this project: npm i -D playwright, then npx playwright install chromium')
      console.error(`or take the screens by hand: ${SHOT.width} × ${SHOT.height} at device scale ${SHOT.scale}, JPEG ${SHOT.quality}, in ${IMAGES_DIR}/${id}-<n>.jpg`)
      return 1
    }
    browser = await chromium.launch()
    const context = await browser.newContext(shotContext(read.options))
    await mkdir(folder, { recursive: true })
    let status = 0
    for (const [i, url] of urls.entries()) {
      const name = `${id}-${next.numbers[i]}.jpg`
      const path = join(folder, name)
      const page = await context.newPage()
      await page.goto(url, { waitUntil: 'load' })
      if (selector) await page.waitForSelector(selector)
      await page.waitForTimeout(wait)
      await page.screenshot({ path, ...shotFile(read.options) })
      await page.close()
      const bytes = await readFile(path)
      const problems = imageProblems(imageInfo(bytes), bytes.length, name)
      if (problems.length) status = 1
      console.log([`${relative('.', path)}  ${Math.ceil(bytes.length / 1024)} KB`, ...problems].join('  '))
    }
    return status
  } catch (error) {
    // Playwright's messages run over many lines: the first one says what happened.
    console.error(`error: ${error.message.split('\n')[0]}`)
    if (/Executable doesn't exist/.test(error.message)) console.error('get the browser with: npx playwright install chromium')
    return 1
  } finally {
    await browser?.close()
  }
}

const USAGE = `usage: card.mjs scan [dir]     print a draft card
       card.mjs check [file]   validate ${CARD_FILE}
       card.mjs shots <url>…   take its screens into ${IMAGES_DIR}/
                               [--dark] [--locale <tag>] [--motion] [--wait <ms>]
                               [--selector <css>] [--dir <project>]`

async function main([command, ...args]) {
  if (command === 'shots') return shots(args)
  const [target, ...rest] = args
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
if (run()) process.exitCode = await main(process.argv.slice(2))
