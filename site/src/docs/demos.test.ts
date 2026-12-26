/// <reference types="node" />
// The live examples: every harness has its example and gives it every name it `declare`s, so that a demo cannot fail on
// a reader's page for a name. What the plugin does to the files is checked here too.
import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { EXAMPLES, declaredNames, harnessInfo, listHarnesses, runnable, sourceAliases, suppliedNames } from '../../examples-vite.ts'

const harnesses = listHarnesses()

test('there are harnesses', () => assert.ok(harnesses.length > 0))

for (const { id, file } of harnesses) {
  test(`live example ${id}`, () => {
    const harness = readFileSync(file, 'utf8')
    const info = harnessInfo(harness, id)
    assert.ok(existsSync(join(EXAMPLES, `${id}.ts`)), `no docs/examples/${id}.ts for this harness`)
    const vue = join(EXAMPLES, `${id}.mastok.vue`)
    const variants = [['gos', join(EXAMPLES, `${id}.ts`), 'ts'] as const, ...(info.mastok && existsSync(vue) ? [['mastok', vue, 'vue'] as const] : [])]
    for (const [variant, path, kind] of variants) {
      const source = readFileSync(path, 'utf8')
      const given = suppliedNames(harness, variant, id)
      const missing = declaredNames(source, kind).filter((name) => !given.includes(name))
      assert.deepEqual(missing, [], `${id} (${variant}): the harness does not supply these declared names`)
      // The rewritten file keeps every line where it was.
      assert.equal(runnable(source, kind, id).split('\n').length, source.split('\n').length)
    }
  })
}

test('a declared name is taken from the harness, the rest is kept', () => {
  const source = "import type { X } from 'y'\ndeclare const a: X\ndeclare function b(\n  n: number,\n): void\nconst c = 1\n// ---8<---\nb(a)\n"
  const out = runnable(source, 'ts', 'g/n')
  assert.match(out, /^const \{ a, b \} = globalThis\.__gosDemo\.take\("g\/n", \["a","b"\]\); import type/)
  assert.doesNotMatch(out, /declare/)
  assert.match(out, /\nconst c = 1\n\/\/ ---8<---\nb\(a\)\n$/)
  const vue = '<script setup lang="ts">\ndeclare const a: number\n// ---8<---\nlog(a)\n</script>\n<template><p /></template>\n'
  assert.match(runnable(vue, 'vue', 'g/n'), /<script setup lang="ts">const \{ a \} = /)
  assert.deepEqual(declaredNames(vue, 'vue'), ['a'])
})

test('a name missing from a harness is seen', () => {
  const harness = 'export default defineDemo({ ambient: (s) => { if (s) return { a: 1, b: 2 }; return { a: 1 } } })'
  assert.deepEqual(suppliedNames(harness, 'gos', 'g/n'), ['a'])
  assert.throws(() => suppliedNames('export default defineDemo({ ambient: () => ({ ...all }) })', 'gos', 'g/n'), /written out/)
})

test('every entry of the package is aliased to a source that exists', () => {
  const aliases = sourceAliases()
  assert.ok(aliases.length > 10)
  for (const { replacement } of aliases) assert.ok(existsSync(replacement), replacement)
})
