import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { modulesIn, parseCard, scanProject, usesFrom } from '../skill/card/card.mjs'

const full = {
  card: 1,
  id: 'my-project',
  name: 'My project',
  group: 'Suite',
  by: 'someone',
  status: 'using',
  tagline: { en: 'A thing', fr: 'Une chose' },
  description: { en: 'It does.', fr: 'Elle fait.' },
  uses: ['gestures', 'panels'],
  with: ['mastok', 'anubis-ui'],
  inputs: ['mouse', 'touch'],
  url: 'https://example.com/page',
  repository: 'https://github.com/someone/thing',
  image: 'my-project.webp',
  accent: '#E9F149',
}

const read = (over: Record<string, unknown> = {}, id?: string) => parseCard({ ...full, ...over }, { id })
const errors = (over: Record<string, unknown>, id?: string): string => {
  const result = read(over, id)
  return result.ok ? '' : result.errors.join('\n')
}

test('a full card is read as it is', () => {
  assert.deepEqual(read({}, 'my-project'), { ok: true, card: full, warnings: [] })
})

test('a bare string is the English text, and a missing fr is left missing', () => {
  const result = read({ tagline: 'A thing', description: { en: 'It does.' } })
  assert.ok(result.ok)
  assert.deepEqual(result.card.tagline, { en: 'A thing' })
  assert.deepEqual(result.card.description, { en: 'It does.' })
  assert.deepEqual(result.warnings, [])
  const half = read({ description: { en: 'It does.' } })
  assert.ok(half.ok)
  assert.match(half.warnings[0]!, /description\.fr is missing/)
})

test('text is cleaned like the npm entries, and never cut', () => {
  const result = read({ name: '  My‮  pro​ject\n ' })
  assert.ok(result.ok)
  assert.equal(result.card.name, 'My project')
  assert.match(errors({ name: 'x'.repeat(41) }), /name: 41 characters, at most 40/)
})

test('each rule is refused with a reason', () => {
  const refused: [Record<string, unknown>, RegExp, string?][] = [
    [{ card: 2 }, /newer format/],
    [{ card: '1' }, /card: must be 1/],
    [{ id: 'A' }, /id:/],
    [{ id: 'a' }, /id:/],
    [{ id: 'a--b' }, /id:/],
    [{ id: 'a'.repeat(41) }, /id:/],
    [{}, /does not match the file name/, 'other'],
    [{ name: '' }, /name: empty/],
    [{ name: undefined }, /name: required/],
    [{ group: 'x'.repeat(41) }, /group:/],
    [{ by: 3 }, /by: must be text/],
    [{ status: 'soon' }, /status:/],
    [{ tagline: { fr: 'Une chose' } }, /tagline\.en: required/],
    [{ tagline: 'x'.repeat(91) }, /tagline\.en: 91 characters, at most 90/],
    [{ tagline: { en: 'ok', de: 'x' } }, /tagline: unknown key "de"/],
    [{ description: { en: 'ok', fr: 'x'.repeat(321) } }, /description\.fr: 321 characters/],
    [{ description: undefined }, /description: required/],
    [{ uses: [] }, /uses: 1 to 16/],
    [{ uses: Array.from({ length: 17 }, (_, i) => `m${i}`) }, /uses: 1 to 16/],
    [{ uses: 'gestures' }, /uses: must be a list/],
    [{ uses: ['Panels'] }, /not a module name/],
    [{ uses: ['a'.repeat(25)] }, /not a module name/],
    [{ uses: ['vite'] }, /tooling/],
    [{ uses: ['panels', 'panels'] }, /listed twice/],
    [{ with: ['vue'] }, /with: "vue" is not one of/],
    [{ inputs: ['voice'] }, /inputs: "voice" is not one of/],
    [{ inputs: ['pen', 'pen'] }, /inputs: "pen" is listed twice/],
    [{ url: 'http://example.com' }, /url: must start with https/],
    [{ url: 'javascript:alert(1)' }, /url: must start with https/],
    [{ url: 'https://me:secret@example.com' }, /password/],
    [{ url: 'https://example.com:8443' }, /port/],
    [{ url: 'https://example.com:443/x' }, /port/],
    [{ url: `https://example.com/${'x'.repeat(200)}` }, /at most 200/],
    [{ repository: 'https://example.com/a/b' }, /repository: must be on/],
    [{ repository: 'https://github.com/' }, /must point at a repository/],
    [{ image: '../x.png' }, /image:/],
    [{ image: 'a.svg' }, /image:/],
    [{ accent: 'red' }, /accent:/],
    [{ taglin: 'x' }, /unknown key "taglin"/],
  ]
  for (const [over, reason, id] of refused) assert.match(errors(over, id), reason, JSON.stringify(over))
})

test('every problem is returned at once, and nothing throws', () => {
  const result = parseCard({ card: 1 })
  assert.ok(!result.ok)
  assert.ok(result.errors.length >= 5)
  for (const value of [null, 3, 'x', [], JSON.parse('{"__proto__": 1}')]) assert.equal(parseCard(value).ok, false)
})

test('the four ways to import are found, look-alikes are not', () => {
  const source = `
    import { a } from 'gesture-os'
    export * from "gesture-os/panels/vue"
    const b = await import('gesture-os/apps')
    const c = require("mastok/drag")
    import 'anubis-ui/style.css'
    import d from 'my-gesture-os/x'
    import e from 'gesture-os-app'
    const f = Array.from('gesture-os/grid')
    // import g from 'gesture-os/view'
  `
  const found = modulesIn(source)
  for (const specifier of ['gesture-os', 'gesture-os/panels/vue', 'gesture-os/apps', 'mastok/drag', 'anubis-ui/style.css'])
    assert.ok(found.includes(specifier), specifier)
  assert.ok(!found.some((s) => s.startsWith('my-') || s === 'gesture-os-app' || s === 'gesture-os/grid'))
})

test('specifiers become module names', () => {
  const specifiers = ['gesture-os', 'gesture-os/panels', 'gesture-os/panels/vue', 'gesture-os/vite', 'gesture-os/virtual', 'mastok', 'mastok/drag', 'mastok/float', 'anubis-ui']
  assert.deepEqual(usesFrom(specifiers), { uses: ['gestures', 'panels'], with: ['anubis-ui', 'mastok'] })
  assert.deepEqual(usesFrom(specifiers, ['.', './drag', './panels']).uses, ['drag', 'gestures', 'panels'])
})

const write = (root: string, files: Record<string, string>) => {
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, name)), { recursive: true })
    writeFileSync(join(root, name), text)
  }
}
const CLI = resolve(import.meta.dirname, '../skill/card/card.mjs')
const cli = (cwd: string, ...args: string[]) => spawnSync(process.execPath, [CLI, ...args], { cwd, encoding: 'utf8' })

test('a project is scanned and its card checked against it', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'gos-card-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  write(root, {
    'package.json': JSON.stringify({ name: '@me/Fake_App', dependencies: { 'gesture-os': '^1.0.0' }, devDependencies: { 'anubis-ui': '1' } }),
    'node_modules/gesture-os/package.json': JSON.stringify({ version: '1.2.3', exports: { '.': {}, './panels': {}, './hands': {} } }),
    'src/main.ts': "import { createGestures } from 'gesture-os'\nimport 'mastok/hands'\n",
    'src/App.vue': "<script setup>\nimport { providePanels } from 'gesture-os/panels/vue'\n</script>\n",
    'dist/out.js': "import 'gesture-os/grid'",
    'node_modules/x/index.js': "import 'gesture-os/view'",
    '.cache/x.js': "import 'gesture-os/pages'",
  })
  assert.deepEqual(scanProject(root), { name: '@me/Fake_App', version: '1.2.3', uses: ['gestures', 'hands', 'panels'], with: ['anubis-ui', 'mastok'], files: 2 })

  const scan = cli(root, 'scan')
  assert.equal(scan.status, 0)
  const draft = JSON.parse(scan.stdout)
  assert.equal(draft.id, 'fake-app')
  assert.equal(draft.status, 'using')
  assert.deepEqual(draft.uses, ['gestures', 'hands', 'panels'])
  assert.deepEqual(draft.tagline, { en: '' })

  assert.equal(cli(root, 'check').status, 1) // no card yet
  const card = (over: Record<string, unknown>) =>
    write(root, { 'gesture-os.card.json': JSON.stringify({ ...draft, tagline: 'A thing', description: 'It does.', ...over }) })
  card({})
  assert.equal(cli(root, 'check').status, 0)
  card({ uses: ['gestures', 'grid'] })
  const wrong = cli(root, 'check')
  assert.equal(wrong.status, 1)
  assert.match(wrong.stderr, /^error: uses: "grid" is listed but no file imports it$/m)
  assert.match(wrong.stderr, /^warning: uses: "panels" is imported but not listed$/m)
  card({ uses: ['grid'], status: 'planned' })
  assert.equal(cli(root, 'check').status, 0)
  write(root, { 'gesture-os.card.json': '{' })
  assert.equal(cli(root, 'check').status, 1)
  assert.equal(cli(root, 'nonsense').status, 1)
})

test('a project without the library is planned', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'gos-card-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  write(root, { 'package.json': '{"name":"later"}', 'index.js': 'export default 1' })
  const scan = cli(root, 'scan', root)
  assert.equal(scan.status, 0)
  const draft = JSON.parse(scan.stdout)
  assert.equal(draft.status, 'planned')
  assert.deepEqual(draft.uses, [])
})
