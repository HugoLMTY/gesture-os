import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { createRequire } from 'node:module'
import { createServer } from 'node:http'
import { spawn, spawnSync } from 'node:child_process'
import { imageInfo, imageProblems, modulesIn, nextShotNumbers, parseCard, parseShotArgs, playwrightFolders, scanProject, SHOT, shotContext, shotFile, usesFrom } from '../skill/card/card.mjs'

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
  images: [
    { file: 'my-project-1.jpg', alt: { en: 'The plan', fr: 'Le plan' } },
    { file: 'my-project-2.webp', alt: { en: 'A panel' } },
  ],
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

test('a card without inputs passes with a warning', () => {
  for (const inputs of [undefined, []]) {
    const result = read({ inputs })
    assert.ok(result.ok)
    assert.equal(result.warnings.length, 1)
    assert.match(result.warnings[0]!, /^inputs: empty, say how the project is driven \(mouse, touch, pen, keyboard, hands, phone, gamepad\)$/)
  }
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
    [{ description: { en: 'ok', fr: 'x'.repeat(361) } }, /description\.fr: 361 characters/],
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
    [{ image: 'my-project.webp' }, /image: replaced by "images"/],
    [{ images: 'my-project-1.jpg' }, /images: must be a list/],
    [{ images: [] }, /images: 1 to 4/],
    [{ images: Array.from({ length: 5 }, (_, i) => ({ file: `my-project-${i + 1}.jpg`, alt: 'x' })) }, /images: 1 to 4/],
    [{ images: ['my-project-1.jpg'] }, /images\[0\]: must be/],
    [{ images: [{ file: '../my-project-1.png', alt: 'x' }] }, /images\[0\]\.file/],
    [{ images: [{ file: 'other-1.png', alt: 'x' }] }, /images\[0\]\.file/],
    [{ images: [{ file: 'my-project-0.png', alt: 'x' }] }, /images\[0\]\.file/],
    [{ images: [{ file: 'my-project-10.png', alt: 'x' }] }, /images\[0\]\.file/],
    [{ images: [{ file: 'my-project-1.svg', alt: 'x' }] }, /images\[0\]\.file/],
    [{ images: [{ file: 'my-project-1.jpg', alt: 'x' }, { file: 'my-project-1.jpg', alt: 'y' }] }, /listed twice/],
    [{ images: [{ file: 'my-project-1.jpg' }] }, /images\[0\]\.alt: required/],
    [{ images: [{ file: 'my-project-1.jpg', alt: { fr: 'x' } }] }, /images\[0\]\.alt\.en: required/],
    [{ images: [{ file: 'my-project-1.jpg', alt: 'x'.repeat(141) }] }, /alt\.en: 141 characters, at most 140/],
    [{ images: [{ file: 'my-project-1.jpg', alt: 'x', w: 1 }] }, /unknown key "w"/],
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

// Headers written by hand: only they are read.
const bytes = (...parts: (string | number[])[]) => Uint8Array.from(parts.flatMap((p) => (typeof p === 'string' ? [...p].map((c) => c.charCodeAt(0)) : p)))
const be16 = (n: number) => [n >> 8, n & 255]
const le16 = (n: number) => [n & 255, n >> 8]
const le24 = (n: number) => [n & 255, (n >> 8) & 255, n >> 16]
const png = (w: number, h: number) => bytes([0x89], 'PNG\r\n\x1a\n', [0, 0, 0, 13], 'IHDR', [0, 0], be16(w), [0, 0], be16(h), [8, 2, 0, 0, 0])
// An application segment to skip, a fill byte, then the frame header.
const jpg = (w: number, h: number, frame = 0xc0) =>
  bytes([0xff, 0xd8, 0xff, 0xe0, 0, 6, 1, 2, 3, 4, 0xff, 0xff, frame, 0, 11, 8], be16(h), be16(w), [3, 1, 2, 3])
const webp = (kind: string, body: number[]) => bytes('RIFF', [0, 0, 0, 0], 'WEBP', kind, [0, 0, 0, 0], body)
const lossy = (w: number, h: number) => webp('VP8 ', [0, 0, 0, 0x9d, 0x01, 0x2a, ...le16(w), ...le16(h)])
const lossless = (w: number, h: number) => {
  const bits = (w - 1) + (h - 1) * 0x4000
  return webp('VP8L', [0x2f, ...le16(bits & 0xffff), ...le16(Math.floor(bits / 0x10000)), 0, 0, 0, 0, 0])
}
const extended = (w: number, h: number) => webp('VP8X', [0, 0, 0, 0, ...le24(w - 1), ...le24(h - 1)])

test('the size and type of an image are read from its header', () => {
  assert.deepEqual(imageInfo(png(1920, 1200)), { type: 'png', width: 1920, height: 1200 })
  for (const frame of [0xc0, 0xc1, 0xc2]) assert.deepEqual(imageInfo(jpg(1920, 1200, frame)), { type: 'jpg', width: 1920, height: 1200 })
  for (const make of [lossy, lossless, extended]) assert.deepEqual(imageInfo(make(1920, 1200)), { type: 'webp', width: 1920, height: 1200 })
  const unreadable = [bytes(), bytes('GIF89a'), png(1920, 1200).slice(0, 20), jpg(1920, 1200).slice(0, 14), bytes([0xff, 0xd8, 0xff, 0xda, 0, 2]), bytes([0xff, 0xd8, 0xff, 0xe0, 0, 0]), png(0, 0)]
  for (const value of unreadable) assert.equal(imageInfo(value), null)
})

test('a screen that does not fit says why', () => {
  const of = (w: number, h: number, size = 1000, file = 'a-1.png') => imageProblems(imageInfo(png(w, h)), size, file).join('\n')
  assert.equal(of(1280, 800), '')
  assert.equal(of(1920, 1210), '')
  assert.match(of(1279, 800), /1279 px wide, at least 1280/)
  assert.match(of(1600, 1200), /not 16:10/)
  assert.match(of(1280, 800, 500 * 1024 + 1), /501 KB, at most 500/)
  assert.match(of(1280, 800, 1000, 'a-1.jpg'), /is a png image/)
  assert.match(imageProblems(null, 10, 'a-1.png').join('\n'), /not a readable/)
})

test('the arguments of shots are read', () => {
  assert.deepEqual(parseShotArgs(['http://localhost:1/', '--dark', '--motion', '--locale', 'fr-FR', '--wait', '10', '--selector', '.ready', '--dir', 'x', 'https://e.test/a']), {
    ok: true,
    options: { urls: ['http://localhost:1/', 'https://e.test/a'], dark: true, motion: true, locale: 'fr-FR', wait: 10, selector: '.ready', dir: 'x' },
  })
  const bare = parseShotArgs(['http://localhost:1/'])
  assert.ok(bare.ok)
  assert.deepEqual([bare.options.dark, bare.options.motion, bare.options.locale, bare.options.wait, bare.options.dir], [false, false, '', 1200, '.'])
  for (const args of [[], ['--dark'], ['localhost:5173'], ['http://x/', '--wait', 'soon'], ['http://x/', '--wait'], ['http://x/', '--dir', '--dark'], ['http://x/', '--full'], ['http://x/', '--locale'], ['http://x/', '--locale', 'french'], ['http://x/', '--locale', 'fr_FR']])
    assert.equal(parseShotArgs(args).ok, false, args.join(' '))
})

test('the settings of a screen are the ones of shots', () => {
  const plain = { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1.5, colorScheme: 'light', reducedMotion: 'reduce' }
  assert.deepEqual(shotContext(), plain)
  assert.deepEqual(shotContext({ dark: false, motion: false, locale: '' }), plain)
  assert.deepEqual(shotContext({ dark: true, motion: true, locale: 'fr-FR' }), { ...plain, colorScheme: 'dark', reducedMotion: 'no-preference', locale: 'fr-FR' })
  assert.deepEqual(shotFile(), { type: 'jpeg', quality: 80 })
})

test('screens are numbered after the ones already there', () => {
  assert.deepEqual(nextShotNumbers([], 'app', 2), { ok: true, numbers: [1, 2] })
  assert.deepEqual(nextShotNumbers(['app-2.png', 'app-4.jpg', 'app-two-9.jpg', 'other-9.jpg', 'notes.txt'], 'app', 1), { ok: true, numbers: [5] })
  assert.deepEqual(nextShotNumbers(['app-8.jpg'], 'app', 1), { ok: true, numbers: [9] })
  const full = nextShotNumbers(['app-8.jpg'], 'app', 2)
  assert.ok(!full.ok)
  assert.match(full.error, /app-8.*at most 9/)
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
  assert.deepEqual(draft.inputs, [])

  assert.equal(cli(root, 'check').status, 1) // no card yet
  const card = (over: Record<string, unknown>) =>
    write(root, { 'gesture-os.card.json': JSON.stringify({ ...draft, tagline: 'A thing', description: 'It does.', ...over }) })
  card({})
  const undriven = cli(root, 'check')
  assert.equal(undriven.status, 0)
  assert.match(undriven.stderr, /^warning: inputs: empty/m)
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

test('check reads the screens a card lists', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'gos-card-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const card = (files: string[]) =>
    write(root, {
      'gesture-os.card.json': JSON.stringify({ card: 1, id: 'app', name: 'App', status: 'planned', tagline: 'A thing', description: 'It does.', uses: ['grid'], images: files.map((file) => ({ file, alt: 'A view' })) }),
    })
  const screen = (name: string, data: Uint8Array) => {
    mkdirSync(join(root, 'gesture-os.card'), { recursive: true })
    writeFileSync(join(root, 'gesture-os.card', name), data)
  }
  screen('app-1.png', png(1920, 1200))
  card(['app-1.png'])
  assert.equal(cli(root, 'check').status, 0)
  card(['app-1.png', 'app-2.png'])
  assert.match(cli(root, 'check').stderr, /^error: images: gesture-os\.card\/app-2\.png: no such file$/m)
  screen('app-2.png', png(1600, 1200))
  assert.match(cli(root, 'check').stderr, /app-2\.png: 1600 × 1200 is not 16:10/)
  screen('app-3.jpg', png(1920, 1200))
  card(['app-3.jpg'])
  const wrong = cli(root, 'check')
  assert.equal(wrong.status, 1)
  assert.match(wrong.stderr, /app-3\.jpg: is a png image/)
  assert.match(wrong.stderr, /^warning: images: gesture-os\.card\/app-1\.png is not listed in the card$/m)
})

const playwright = () => {
  try {
    createRequire(import.meta.url)('playwright')
    return false
  } catch {
    return 'playwright is not installed here'
  }
}

test('shots takes a screen of each address', { skip: playwright() }, async (t) => {
  const root = mkdtempSync(join(tmpdir(), 'gos-card-'))
  const server = createServer((_request, response) => {
    response.setHeader('content-type', 'text/html')
    response.end('<!doctype html><title>x</title><body><h1 class="ready">A page</h1>')
  })
  t.after(() => {
    server.close()
    rmSync(root, { recursive: true, force: true })
  })
  write(root, { 'package.json': '{"name":"shot-app"}' })
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  const url = `http://127.0.0.1:${(server.address() as { port: number }).port}/`
  // Not spawnSync: this process serves the page.
  const run = (...args: string[]) =>
    new Promise<{ status: number | null; stdout: string; stderr: string }>((done) => {
      const child = spawn(process.execPath, [CLI, 'shots', ...args], { cwd: root })
      let stdout = ''
      let stderr = ''
      child.stdout.on('data', (chunk) => (stdout += chunk))
      child.stderr.on('data', (chunk) => (stderr += chunk))
      child.on('close', (status) => done({ status, stdout, stderr }))
    })
  const first = await run(url, url, '--wait', '0', '--selector', '.ready')
  assert.equal(first.status, 0, first.stderr)
  assert.match(first.stdout, /^gesture-os\.card\/shot-app-1\.jpg {2}\d+ KB\ngesture-os\.card\/shot-app-2\.jpg {2}\d+ KB\n$/)
  const shot = readFileSync(join(root, 'gesture-os.card/shot-app-1.jpg'))
  assert.deepEqual(imageInfo(shot), { type: 'jpg', width: SHOT.width * SHOT.scale, height: SHOT.height * SHOT.scale })
  const again = await run(url, '--wait', '0', '--dark')
  assert.match(again.stdout, /shot-app-3\.jpg/)
  assert.ok(!existsSync(join(root, 'gesture-os.card.json')))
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

test('shots looks for Playwright in --dir, then in the working folder', () => {
  assert.deepEqual(playwrightFolders('/tmp/scratch', '/work/project'), [resolve('/tmp/scratch'), resolve('/work/project')])
  assert.deepEqual(playwrightFolders('.', process.cwd()), [process.cwd()])
  assert.deepEqual(playwrightFolders('/work/project/', '/work/project'), [resolve('/work/project')])
})
