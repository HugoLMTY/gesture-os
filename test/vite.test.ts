import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import gestureOS from '../src/vite.ts'

const ID = 'virtual:gesture-os-config'

function setup(json?: string) {
  const root = mkdtempSync(join(tmpdir(), 'gk-'))
  const file = join(root, 'gesture-os.config.json')
  if (json !== undefined) writeFileSync(file, json)
  const plugin = gestureOS()
  plugin.configResolved({ root })
  const watched: string[] = []
  const warnings: string[] = []
  const ctx = { addWatchFile: (f: string) => void watched.push(f), warn: (m: string) => void warnings.push(m) }
  const load = () => plugin.load.call(ctx, '\0' + ID)
  return { root, file, plugin, watched, warnings, load, done: () => rmSync(root, { recursive: true, force: true }) }
}

test('plugin name and id resolution', () => {
  const s = setup()
  assert.equal(s.plugin.name, 'gesture-os')
  assert.equal(s.plugin.resolveId(ID), '\0' + ID)
  assert.equal(s.plugin.resolveId('other'), null)
  assert.equal(s.plugin.load.call({}, 'other'), null)
  s.done()
})

test('loads the JSON as default export and watches the file', () => {
  const s = setup('{"press":{"holdMs":250}}')
  const code = s.load()
  assert.equal(code, 'export default {"press":{"holdMs":250}}')
  assert.deepEqual(s.watched, [s.file])
  assert.deepEqual(s.warnings, [])
  s.done()
})

test('missing file gives {} and is not watched (Vite would fail to resolve it)', () => {
  const s = setup()
  assert.equal(s.load(), 'export default {}')
  assert.deepEqual(s.watched, [])
  assert.deepEqual(s.warnings, [])
  s.done()
})

test('invalid JSON warns and gives {}', () => {
  const s = setup('{ nope')
  assert.equal(s.load(), 'export default {}')
  assert.equal(s.warnings.length, 1)
  assert.match(s.warnings[0]!, /not valid JSON/)
  s.done()
})

test('config warnings are logged, content kept', () => {
  const s = setup('{"press":{"holdMs":-1,"x":2}}')
  assert.equal(s.load(), 'export default {"press":{"holdMs":-1,"x":2}}')
  assert.equal(s.warnings.length, 2)
  s.done()
})

test('non-object JSON becomes {}', () => {
  const s = setup('[1,2]')
  assert.equal(s.load(), 'export default {}')
  assert.equal(s.warnings.length, 1)
  s.done()
})

test('custom file option', () => {
  const root = mkdtempSync(join(tmpdir(), 'gk-'))
  writeFileSync(join(root, 'custom.json'), '{"press":{"tapPx":9}}')
  const plugin = gestureOS({ file: 'custom.json' })
  plugin.configResolved({ root })
  assert.equal(plugin.load.call({}, '\0' + ID), 'export default {"press":{"tapPx":9}}')
  rmSync(root, { recursive: true, force: true })
})

test('handleHotUpdate reloads fully on change of the config file only', () => {
  const s = setup('{}')
  const sent: unknown[] = []
  const invalidated: unknown[] = []
  const mod = { id: 'm' }
  const server = {
    ws: { send: (p: unknown) => void sent.push(p) },
    moduleGraph: { getModuleById: (id: string) => (id === '\0' + ID ? mod : undefined), invalidateModule: (m: unknown) => void invalidated.push(m) },
  }
  assert.equal(s.plugin.handleHotUpdate({ file: join(s.root, 'other.json'), server }), undefined)
  assert.deepEqual(sent, [])
  assert.deepEqual(s.plugin.handleHotUpdate({ file: s.file, server }), [])
  assert.deepEqual(sent, [{ type: 'full-reload' }])
  assert.deepEqual(invalidated, [mod])
  s.done()
})

test('configureServer watches the path and reloads when the file is added or removed', () => {
  const s = setup()
  const added: string[] = []
  const on: Record<string, (f: string) => void> = {}
  const sent: unknown[] = []
  const invalidated: unknown[] = []
  const mod = { id: 'm' }
  s.plugin.configureServer({
    watcher: { add: (p: string) => void added.push(p), on: (ev: 'add' | 'unlink', fn: (f: string) => void) => void (on[ev] = fn) },
    moduleGraph: { getModuleById: () => mod, invalidateModule: (m: unknown) => void invalidated.push(m) },
    ws: { send: (p: unknown) => void sent.push(p) },
  })
  assert.deepEqual(added, [s.file])
  on.add!(s.file + '.other')
  assert.equal(sent.length, 0)
  on.add!(s.file)
  on.unlink!(s.file)
  assert.deepEqual(sent, [{ type: 'full-reload' }, { type: 'full-reload' }])
  assert.deepEqual(invalidated, [mod, mod])
  s.done()
})

test('panels in the config file: no warning, passed through the virtual module', () => {
  const root = mkdtempSync(join(tmpdir(), 'gesture-os-'))
  writeFileSync(join(root, 'gesture-os.config.json'), JSON.stringify({ panels: { snapPx: 1 } }))
  const plugin = gestureOS()
  plugin.configResolved({ root })
  const warnings: string[] = []
  const out = plugin.load.call({ warn: (m: string) => warnings.push(m) }, '\0virtual:gesture-os-config')
  assert.deepEqual(warnings, [])
  assert.equal(out, 'export default {"panels":{"snapPx":1}}')
})

test('the plugin warns about a typo inside a block section', () => {
  const s = setup(JSON.stringify({ hands: { dominnant: 'left' }, view: { dragg: 'pan' } }))
  try {
    s.load()
    assert.equal(s.warnings.length, 2)
    assert.match(s.warnings.join('\n'), /hands\.dominnant/)
    assert.match(s.warnings.join('\n'), /view\.dragg/)
  } finally { s.done() }
})

// Checked by `npm run typecheck`: the virtual module declares every section, `view` included.
type VirtualConfig = (typeof import('virtual:gesture-os-config'))['default']
const declared: (keyof VirtualConfig)[] = ['press', 'marquee', 'bindings', 'panels', 'grid', 'pages', 'hands', 'view']
test('virtual.d.ts declares every top-level section', () => assert.equal(declared.length, 8))
