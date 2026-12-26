import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join, relative, resolve, dirname, sep } from 'node:path'

const SRC = resolve(import.meta.dirname, '../src')
const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : e.name.endsWith('.ts') ? [join(dir, e.name)] : []))

const specifiers = (code: string): string[] => {
  const out: string[] = []
  const re = /(?:\bfrom\s+|\bimport\s*\(\s*|\bimport\s+|\brequire\s*\(\s*)(['"])([^'"\n]+)\1/g
  for (let m = re.exec(code); m; m = re.exec(code)) out.push(m[2])
  return out
}

test('browser entries never import a node: module or the server code', () => {
  const server = (f: string) => f === join(SRC, 'vite.ts') || f.startsWith(join(SRC, 'relay') + sep) || f.startsWith(join(SRC, 'server') + sep)
  const all = files(SRC)
  assert.ok(all.length > 20)
  const offenders: string[] = []
  for (const file of all) {
    if (server(file)) continue
    for (const spec of specifiers(readFileSync(file, 'utf8'))) {
      const target = spec.startsWith('.') ? resolve(dirname(file), spec) : ''
      if (spec.startsWith('node:') || (target && server(target.endsWith('.ts') ? target : target + '.ts')) || target === join(SRC, 'relay') || target === join(SRC, 'server')) {
        offenders.push(`${relative(SRC, file)} -> ${spec}`)
      }
    }
  }
  assert.deepEqual(offenders, [])
})

test('the guard sees an import (sanity check of the scanner)', () => {
  assert.deepEqual(specifiers("import { a } from 'node:fs'\nexport * from '../relay/http.ts'\nconst x = await import('node:http')"), ['node:fs', '../relay/http.ts', 'node:http'])
})

test('gesture-os/presence is scanned and stays free of Node imports', () => {
  const own = files(join(SRC, 'presence'))
  assert.ok(own.length >= 3)
  for (const file of own) {
    const specs = specifiers(readFileSync(file, 'utf8'))
    assert.deepEqual(specs.filter((s) => s.startsWith('node:') || s.includes('relay/') || s.includes('vite')), [], relative(SRC, file))
  }
})

test('gesture-os/space is scanned and imports no Node module, other DOM helper or Vue (its own ./dom.ts is the stage, which touches no DOM at import)', () => {
  const own = files(join(SRC, 'space'))
  assert.ok(own.length >= 5)
  for (const file of own) {
    const specs = specifiers(readFileSync(file, 'utf8'))
    assert.deepEqual(specs.filter((s) => s.startsWith('node:') || s.includes('relay/') || s.includes('vite') || s === 'vue' || (s.endsWith('dom.ts') && s !== './dom.ts')), [], relative(SRC, file))
    assert.deepEqual(specs.filter((s) => !s.startsWith('.')), [], relative(SRC, file))
  }
})
