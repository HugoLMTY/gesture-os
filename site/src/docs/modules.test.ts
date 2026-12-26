/// <reference types="node" />
import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import type { Api, Example, ModuleDoc, SymbolNotes, Text } from './contract.ts'
import { strip } from './strip.ts'

const apiFile = new URL('../generated/api.json', import.meta.url)
const folder = new URL('./modules/', import.meta.url)
const guides = new URL('../../../docs/', import.meta.url)
const examples = new URL('examples/', guides)

const skip = existsSync(apiFile) ? false : 'src/generated/api.json is missing: run `node scripts/api.mjs` first'

const api: Api = skip ? { version: '', entries: [] } : JSON.parse(readFileSync(apiFile, 'utf8'))
/** Entry path → the names it exports, those it only passes on included. */
const exported = new Map(api.entries.map((entry) => [entry.path, new Set(entry.symbols.map((s) => s.name))]))
const everyName = new Set(api.entries.flatMap((entry) => entry.symbols.map((s) => s.name)))

const files = existsSync(folder) ? readdirSync(folder).filter((file) => file.endsWith('.ts') && !file.endsWith('.test.ts')) : []

async function load(file: string): Promise<ModuleDoc> {
  return (await import(new URL(file, folder).href)).default
}

/** A heading as GitHub writes its anchor. */
const slug = (heading: string) =>
  heading.trim().toLowerCase().replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/\s/g, '-')

/** The anchors of a guide; headings inside code blocks are not headings. A repeated heading gets `-1`, `-2`… */
function anchorsOf(source: string) {
  const anchors = new Set<string>()
  const seen = new Map<string, number>()
  let code = false
  for (const line of source.split('\n')) {
    if (line.startsWith('```')) code = !code
    const heading = !code && /^#+ (.*)/.exec(line)
    if (!heading) continue
    const anchor = slug(heading[1]!)
    const n = seen.get(anchor) ?? 0
    seen.set(anchor, n + 1)
    anchors.add(n ? `${anchor}-${n}` : anchor)
  }
  return anchors
}

function checkGuide(guide: string | undefined, where: string) {
  if (guide === undefined) return
  const [name, anchor] = guide.split('#') as [string, string?]
  assert.ok(name !== '' && existsSync(new URL(name, guides)), `${where}: no guide ${guide} in docs/`)
  if (anchor) assert.ok(anchorsOf(readFileSync(new URL(name, guides), 'utf8')).has(anchor), `${where}: no heading #${anchor} in docs/${name}`)
}

/** Every `Text` found anywhere in a value: an object with an `en` or a `fr` key. */
function checkTexts(value: unknown, where: string) {
  if (typeof value !== 'object' || value === null) return
  if ('en' in value || 'fr' in value) {
    const text = value as Text
    assert.ok(text.en?.trim(), `${where}: empty "en"`)
    assert.ok(text.fr?.trim(), `${where}: empty "fr"`)
    return
  }
  for (const [key, child] of Object.entries(value)) checkTexts(child, `${where}.${key}`)
}

/** `import { a, b as c } from 'gesture-os/…'` and `import type { … }`: each name must be exported by that entry. */
function checkImports(code: string, where: string) {
  const imports = /import\s+(?:type\s+)?(?:[\w$]+\s*,\s*)?\{([^}]*)\}\s*from\s*['"](gesture-os(?:\/[^'"]+)?)['"]/g
  for (const [, list, path] of code.matchAll(imports)) {
    const names = exported.get(path!)
    assert.ok(names, `${where}: imports from ${path}, which is not an entry`)
    for (const item of list!.split(',')) {
      const name = item.trim().replace(/^type\s+/, '').split(/\s+as\s+/)[0]!
      if (name) assert.ok(names.has(name), `${where}: ${path} does not export ${name}`)
    }
  }
}

/** A hand-written example, or the file it names, with its Mastok variant: every `gesture-os` import is checked. */
function checkExample(example: Example, where: string) {
  if (example.file === undefined) return checkImports(example.code, where)
  const ts = new URL(`${example.file}.ts`, examples)
  assert.ok(existsSync(ts), `${where}: no docs/examples/${example.file}.ts`)
  checkImports(strip(readFileSync(ts, 'utf8'), 'ts')!, where)
  const vue = new URL(`${example.file}.mastok.vue`, examples)
  if (existsSync(vue)) checkImports(strip(readFileSync(vue, 'utf8'), 'vue')!, `${where} (Mastok)`)
}

test('each module file has its own id', { skip }, async () => {
  const ids = new Set<string>()
  for (const file of files) {
    const doc = await load(file)
    assert.equal(doc.id, file.replace(/\.ts$/, ''), `${file}: id`)
    assert.ok(!ids.has(doc.id), `${file}: id ${doc.id} is used twice`)
    ids.add(doc.id)
  }
})

for (const file of files) {
  test(`module ${file}`, { skip }, async (t) => {
    const doc = await load(file)
    const entry = api.entries.find((e) => e.path === doc.path)
    assert.ok(entry, `${doc.path} is not an entry of api.json`)
    const names = exported.get(doc.path)!
    const known = (name: string, where: string) => assert.ok(names.has(name), `${where}: ${doc.path} has no symbol ${name}`)

    checkTexts(doc, file)
    checkGuide(doc.guide, file)
    if (doc.example) checkExample(doc.example, `${file} example`)
    for (const example of doc.more ?? []) checkExample(example, `${file} more`)
    for (const name of doc.featured) known(name, 'featured')

    const grouped = new Set<string>()
    for (const group of doc.groups) {
      checkGuide(group.guide, `group ${group.title.en}`)
      for (const name of [...group.names, ...(group.types ?? [])]) {
        known(name, `group ${group.title.en}`)
        assert.ok(!grouped.has(name), `${name} is in two groups`)
        grouped.add(name)
      }
    }

    const notes: Record<string, SymbolNotes> = doc.notes ?? {}
    for (const name of doc.featured) {
      assert.ok(notes[name]?.summary, `${name} is featured and has no summary`)
      assert.ok(notes[name]?.examples?.length, `${name} is featured and has no example`)
    }
    for (const [name, note] of Object.entries(notes)) {
      known(name, 'notes')
      checkGuide(note.guide, `note ${name}`)
      for (const example of note.examples ?? []) checkExample(example, `note ${name}`)
      for (const related of note.related ?? []) assert.ok(everyName.has(related), `note ${name}: no symbol ${related}`)
    }

    const missing = entry.symbols.filter((s) => !s.from && !grouped.has(s.name)).map((s) => s.name)
    if (missing.length) t.diagnostic(`${doc.path}, in no group: ${missing.join(', ')}`)
  })
}
