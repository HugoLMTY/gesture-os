import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { listExamples, readExample, strip } from '../scripts/docs-examples/read.mjs'
import { GUIDES, block, sync } from '../scripts/docs-examples/sync.mjs'
import { strip as siteStrip } from '../site/src/docs/strip.ts'

const root = new URL('../', import.meta.url)
const guides = readdirSync(GUIDES).filter((file) => file.endsWith('.md'))
const modules = new URL('site/src/docs/modules/', root)

const CASES: [kind: 'ts' | 'vue', source: string, shown: string | null][] = [
  ['ts', 'declare const a: number\n// ---8<---\nuse(a)\n', 'use(a)'],
  ['ts', '// ---8<---\nuse()\n\n\n', 'use()'],
  ['ts', 'a\r\n// ---8<---\r\nb\r\nc\r\n', 'b\nc'],
  ['ts', 'use()\n', null],
  ['vue', '<script setup lang="ts">\nconst hidden = 1\n// ---8<---\nconst a = 2\n</script>\n\n<template />\n', '<script setup lang="ts">\nconst a = 2\n</script>\n\n<template />'],
  ['vue', '<script setup lang="ts">\nconst a = 2\n</script>\n', '<script setup lang="ts">\nconst a = 2\n</script>'],
  ['vue', '// ---8<---\n<script setup lang="ts">\n</script>\n', null],
]

test('the hidden part of an example is cut the same way for the guides and for the site', () => {
  for (const [kind, source, shown] of CASES) {
    assert.equal(strip(source, kind), shown, JSON.stringify(source))
    assert.equal(siteStrip(source, kind), shown, JSON.stringify(source))
  }
})

test('every example has its marker, and a Mastok variant has its plain one', () => {
  const examples = listExamples()
  assert.ok(examples.length >= 33)
  for (const { id, ts } of examples) {
    assert.ok(ts, `docs/examples/${id}.mastok.vue has no ${id}.ts beside it`)
    assert.ok(readExample(id).code, `${id} shows nothing`)
  }
})

test('every id used by a guide or by the site has its file', () => {
  const known = new Set(listExamples().map((example) => example.id))
  for (const file of guides) {
    for (const [, id] of readFileSync(new URL(`docs/${file}`, root), 'utf8').matchAll(/^<!-- example: (\S+) -->$/gm)) {
      assert.ok(known.has(id!), `docs/${file}: no example ${id}`)
    }
  }
  if (!existsSync(modules)) return
  for (const file of readdirSync(modules)) {
    for (const [, id] of readFileSync(new URL(file, modules), 'utf8').matchAll(/\bfile: '([a-z-]+\/[a-z-]+)'/g)) {
      assert.ok(known.has(id!), `site/src/docs/modules/${file}: no example ${id}`)
    }
  }
})

test('the marked blocks of the guides are those of the files (npm run docs:examples)', () => {
  for (const file of guides) {
    const markdown = readFileSync(new URL(`docs/${file}`, root), 'utf8')
    assert.equal(sync(markdown).text, markdown, `docs/${file} is stale`)
  }
})

test('a marked block is rewritten whole, and must be closed', () => {
  const read = (id: string) => ({ id, code: 'const a = 1', mastok: '<template />' })
  const written = sync('before\n<!-- example: a/b -->\nold\n<!-- /example -->\nafter', read)
  assert.deepEqual(written.ids, ['a/b'])
  assert.equal(written.text, `before\n${block(read('a/b'))}\nafter`)
  assert.throws(() => sync('<!-- example: a/b -->\nold', read), /no <!-- \/example -->/)
})

test('the examples are compiled against the sources of every entry of the package', () => {
  const pkg = JSON.parse(readFileSync(new URL('package.json', root), 'utf8'))
  const expected = Object.fromEntries(
    Object.entries(pkg.exports as Record<string, { types: string }>)
      .filter(([, target]) => target.types.startsWith('./dist/'))
      .map(([key, target]) => [`gesture-os${key.slice(1)}`, target.types.replace('./dist/', 'src/').replace('.d.ts', '.ts')]),
  )
  for (const [config, prefix] of [['tsconfig.examples.json', './'], ['site/tsconfig.examples.json', '../']] as const) {
    // tsconfig files hold comments on their own lines only.
    const { paths } = JSON.parse(readFileSync(new URL(config, root), 'utf8').replace(/^\s*\/\/.*$/gm, '')).compilerOptions
    for (const [name, source] of Object.entries(expected)) assert.deepEqual(paths[name], [prefix + source], `${config}: ${name}`)
  }
})
