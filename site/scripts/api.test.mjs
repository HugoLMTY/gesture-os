import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { buildApi } from './api-read.mjs'

const root = new URL('../../', import.meta.url)
const pkg = JSON.parse(readFileSync(new URL('package.json', root), 'utf8'))
const api = buildApi()

const entry = (path) => api.entries.find((e) => e.path === path)
const symbol = (path, name) => {
  const found = entry(path)?.symbols.find((s) => s.name === name)
  assert.ok(found, `${path}: ${name}`)
  return found
}
const member = (s, name) => s.members.find((m) => m.name === name)
const event = (s, name) => s.events?.find((e) => e.name === name)

test('the version and the entries are those of the package', () => {
  assert.equal(api.version, pkg.version)
  const paths = Object.entries(pkg.exports).filter(([, e]) => e.default).map(([key]) => `gesture-os${key.slice(1)}`)
  assert.deepEqual(api.entries.map((e) => e.path), paths)
})

test('a function and its interface', () => {
  const create = symbol('gesture-os', 'createGestures')
  assert.equal(create.kind, 'function')
  assert.equal(create.returns, 'Gestures')
  assert.equal(create.params.length, 1)
  assert.equal(create.params[0].optional, true)
  assert.equal(create.params[0].default, '{}')

  const gestures = symbol('gesture-os', 'Gestures')
  assert.equal(gestures.kind, 'interface')
  assert.equal(member(gestures, 'on').method, true)
  assert.equal(event(gestures, 'tap').type, 'GestureEvent')
  assert.equal(event(gestures, 'holdDrag').type, 'GestureEvent')
})

test('inherited members say where they come from', () => {
  const options = symbol('gesture-os/panels', 'PanelsOptions')
  assert.deepEqual(options.extends, ['PanelsCoreOptions'])
  assert.equal(member(options, 'press').from, undefined)
  assert.equal(member(options, 'autosave').from, 'PanelsCoreOptions')
})

test('a symbol passed on by another entry says which', () => {
  assert.equal(symbol('gesture-os/handoff', 'isPeer').from, 'gesture-os/transport')
  assert.equal(symbol('gesture-os/transport', 'isPeer').from, undefined)
})

test('events: each way of declaring `on`', () => {
  // keyof a map of payloads, inherited by an interface and reached through `PanelsCore['on']`
  assert.ok(symbol('gesture-os/panels', 'PanelsCore').events.every((e) => e.type))
  assert.deepEqual(symbol('gesture-os/panels', 'Panels').events, symbol('gesture-os/panels', 'PanelsCore').events)
  // a union of literals next to a map of payloads
  assert.equal(event(symbol('gesture-os/apps', 'Apps'), 'runs').type, 'AppRun[]')
  // a union of literals
  assert.equal(event(symbol('gesture-os', 'Gauge'), 'full').type, '')
  assert.equal(event(symbol('gesture-os/panels', 'Panel'), 'move').type, 'PanelState')
  // overloads
  assert.equal(event(symbol('gesture-os/presence', 'PlaceCanvas'), 'shown').type, '{ shown: boolean }')
  // a discriminated union
  assert.match(event(symbol('gesture-os/transport', 'RelayBridge'), 'opened').type, /peer: Peer/)
  // free-form names list nothing
  assert.equal(symbol('gesture-os/transport', 'Transport').events, undefined)
})

test('comments become docs and defaults', () => {
  assert.match(member(symbol('gesture-os', 'GesturesOptions'), 'config').doc, /read at each use/)
  assert.equal(member(symbol('gesture-os/panels', 'PanelsCoreOptions'), 'autosave').default, 'true')
})

test('every symbol is complete and clean', () => {
  for (const { path, symbols } of api.entries) {
    assert.equal(new Set(symbols.map((s) => s.name)).size, symbols.length, `${path}: a name is listed twice`)
    for (const s of symbols) {
      assert.ok(s.signature, `${path}: ${s.name} has no signature`)
      assert.ok(existsSync(fileURLToPath(new URL(s.file, root))), `${s.name}: ${s.file}`)
      assert.ok(s.line > 0, s.name)
    }
  }
  const walk = (value, key) => {
    if (typeof value === 'string') {
      assert.ok(!value.includes('*/') && !value.startsWith('* '), `comment markers in ${key}: ${value}`)
      // A comment may name a dynamic import of a package; no type may be written as one.
      if (key === 'doc' || key === 'default') assert.doesNotMatch(value, /import\([^)]*\)\./)
      else assert.ok(!value.includes('import('), `import() in ${key}: ${value}`)
    } else if (value && typeof value === 'object') {
      for (const [k, v] of Object.entries(value)) walk(v, k)
    }
  }
  walk(api)
})

test('a member typed by reference is the member it names', () => {
  const panels = symbol('gesture-os/panels', 'Panels')
  const core = symbol('gesture-os/panels', 'PanelsCore')
  for (const name of ['save', 'snapshot', 'restore', 'setObstacle', 'config', 'obstacles', 'on']) {
    const own = member(panels, name)
    const source = member(core, name)
    assert.equal(own.type, source.type, name)
    assert.equal(own.method, source.method, name)
  }
  assert.equal(member(panels, 'save').method, true)
  // without a comment of its own, the referenced member's
  const ticker = (name) => member(symbol('gesture-os', name), 'ticker').doc
  assert.ok(ticker('PointerFieldOptions'))
  assert.equal(ticker('PointerFieldOptions'), ticker('GesturesOptions'))
  // its own comment wins
  assert.match(member(panels, 'setObstacle').doc, /See PanelsCore/)
  assert.ok(event(panels, 'change'))
  const referring = api.entries.flatMap((e) => e.symbols).flatMap((s) => s.members ?? [])
    .filter((m) => /^\w+\[['"][\w-]+['"]\]$/.test(m.type))
  assert.deepEqual(referring.map((m) => `${m.name}: ${m.type}`), [])
})

test('lists, fenced blocks and paragraphs keep their lines', () => {
  const layered = symbol('gesture-os/panels', 'layeredStore').doc
  assert.match(layered, /`remote`\.\n- load: [^\n]+\n- save: [^\n]+$/)
  const mark = symbol('gesture-os/panels', 'markObstacle').doc
  assert.match(mark, /unmarks it\.\n\n```ts\nconst unmark = markObstacle\([^\n]+\n```$/)
})

test('a long constant lists its keys', () => {
  const panels = symbol('gesture-os/panels', 'DEFAULT_PANELS')
  assert.equal(panels.value, undefined)
  assert.equal(member(panels, 'margin').type, '8')
  assert.equal(member(panels, 'margin').readonly, true)
  assert.match(member(panels, 'margin').doc, /^Gap /, 'documented by the constant\'s type')
  assert.match(member(symbol('gesture-os/transport', 'SOCKET_CLOSE'), 'roomFull').doc, /maxPeers/)
  assert.equal(member(symbol('gesture-os/hands', 'GOOGLE_MODELS'), 'handLandmarker').type, 'string')
  // spread keys are listed too
  assert.ok(member(symbol('gesture-os/layout', 'LAYOUT_BINDINGS'), 'layout:focus'))
  assert.equal(symbol('gesture-os/pages', 'PAGER_NO_DRAG').signature, 'const PAGER_NO_DRAG: string')
  assert.ok(symbol('gesture-os/pages', 'PAGER_NO_DRAG').value)
})

test('a long inferred return type stays out of the signature', () => {
  for (const name of ['readHand', 'createViewReader', 'createSourceBase', 'createWallReader']) {
    const found = symbol('gesture-os/hands', name)
    for (const line of [...found.signature.split('\n'), ...(found.returns ?? '').split('\n')]) {
      assert.ok(line.length <= 140, `${name}: ${line.length} characters`)
    }
  }
})
