import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { checkLayout, createLayoutCore, parseLayout, type LayoutView } from '../src/layout/index.ts'

const dir = new URL('./fixtures/layout/', import.meta.url)
const files = readdirSync(dir).filter((f) => f.endsWith('.json'))
const load = (f: string): unknown => JSON.parse(readFileSync(new URL(f, dir), 'utf8'))

test('the fixtures exist', () => {
  assert.deepEqual(files.sort(), ['connect.json', 'teardown.json'])
})

for (const f of files) {
  test(`${f}: no error, no warning`, () => {
    const r = checkLayout(load(f))
    assert.deepEqual(r.errors, [])
    assert.deepEqual(r.warnings, [])
  })

  test(`${f}: every mode renders, wide and narrow, with a sane view`, () => {
    const spec = parseLayout(load(f))
    const state = new Proxy({} as Record<string, unknown>, { get: () => true })   // every condition holds
    for (const narrow of [false, true]) {
      for (const mode of [null, ...Object.keys(spec.modes)]) {
        const layout = createLayoutCore(spec, { state: () => state, narrow, mode })
        const v: LayoutView = layout.view()
        assert.equal(v.narrow, narrow)
        assert.deepEqual(v.zones.map((z) => z.id), Object.keys(spec.zones))
        const seen = new Set<string>()
        for (const z of v.zones) {
          const items = z.entries.flatMap((e) => (e.type === 'item' ? [e.item] : e.type === 'group' ? e.items : []))
          const first = z.entries[0]; const last = z.entries.at(-1)
          if (first) assert.notEqual(first.type, 'separator', `${z.id} does not start with a separator`)
          if (last) assert.notEqual(last.type, 'separator', `${z.id} does not end with a separator`)
          for (const i of items) {
            assert.ok(!seen.has(i.id), `${i.id} is shown once (${f}, ${mode}, narrow ${narrow})`)
            seen.add(i.id)
            assert.ok(i.label.length > 0)
          }
        }
        layout.destroy()
      }
    }
  })

  test(`${f}: a snapshot round trips through JSON`, () => {
    const a = createLayoutCore(load(f))
    const b = createLayoutCore(load(f))
    b.restore(JSON.parse(JSON.stringify(a.snapshot())))
    assert.deepEqual(b.snapshot(), a.snapshot())
  })
}

test('teardown: the bench mode swaps the dock and the rail; the launcher starts collapsed; panels are a sheet when narrow', () => {
  const state = new Proxy({} as Record<string, unknown>, { get: () => true })
  const wide = createLayoutCore(load('teardown.json'), { state: () => state, narrow: false })
  const ids = (v: LayoutView, z: string) => v.zones.find((x) => x.id === z)!.entries.flatMap((e) => (e.type === 'item' ? [e.item.id] : e.type === 'group' ? e.items.map((i) => i.id) : []))
  const before = ids(wide.view(), 'bottom')
  wide.setMode('banc')
  assert.notDeepEqual(ids(wide.view(), 'bottom'), before)
  assert.deepEqual(ids(wide.view(), 'bottom'), ['wire', 'pinnames', 'frame'])
  assert.equal(wide.view().zones.find((z) => z.id === 'stack')!.collapsed, true)
  const narrow = createLayoutCore(load('teardown.json'), { state: () => state, narrow: true })
  assert.equal(narrow.view().zones.find((z) => z.id === 'float')!.kind, 'sheet')
})
