/// <reference types="node" />
import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { posix } from 'node:path'
import { compose, formatSelection, parseSelection, resolveBricks } from './compose.ts'
import type { Brick, Contribution, Flavour, Link, Project, Selection } from './contract.ts'
import { ORDER } from './contract.ts'

const folder = new URL('./bricks/', import.meta.url)
const real: Brick[] = await Promise.all(
  readdirSync(folder)
    .filter((file) => file.endsWith('.ts') && !file.endsWith('.test.ts'))
    .map(async (file) => (await import(new URL(file, folder).href)).default as Brick),
)
const guides = new URL('../../../../docs/', import.meta.url)
const versions = { gestureOs: '1.2.3', mastok: '4.5.6' }
const select = (bricks: string[], flavour: Flavour = 'core', link: Link = 'tabs'): Selection => ({ bricks, flavour, link })

const text = { en: 'x', fr: 'x' }
function fake(id: string, needs?: string[], extra: Partial<Brick> = {}, parts: Partial<Contribution> = {}): Brick {
  const make = () => ({ files: [{ path: `src/${id}.ts`, code: `export const ${id.replaceAll('-', '')} = 1`, lang: 'ts' as const, from: id }], ...parts })
  return { id, title: text, summary: text, family: 'input', needs, core: make, mastok: make, ...extra }
}
const file = (project: Project, path: string) => project.files.find((f) => f.path === path)?.code
const pkg = (project: Project) => JSON.parse(file(project, 'package.json')!)

test('needs are resolved transitively, unknown ids dropped, cycles survive', () => {
  const bricks = [fake('a', ['b']), fake('b', ['c']), fake('c', ['a', 'gone'])]
  assert.deepEqual(resolveBricks(select(['a', 'nope']), bricks).ids, ['a', 'b', 'c'])
})

test('order follows ORDER, the unknown ones after by id', () => {
  const bricks = [fake('zz'), fake('notes'), fake('aa'), fake('gestures'), fake('link')]
  assert.deepEqual(compose(select(['zz', 'notes', 'aa', 'link', 'gestures']), bricks, versions).bricks, ['link', 'gestures', 'notes', 'aa', 'zz'])
  assert.deepEqual(ORDER.slice(0, 2), ['link', 'gestures'])
})

test('a visible brick needed by another is held, a hidden one is not listed', () => {
  const bricks = [fake('a', ['b', 'h']), fake('b'), fake('h', undefined, { hidden: true })]
  const { held } = resolveBricks(select(['a', 'b']), bricks)
  assert.deepEqual([...held], [['b', ['a']]])
})

test('two bricks writing the same path is an error', () => {
  const clash = fake('b', undefined, {}, { files: [{ path: 'src/a.ts', code: '', lang: 'ts' }] })
  assert.throws(() => compose(select(['a', 'b']), [fake('a'), clash], versions), /src\/a\.ts/)
})

test('vite.config.ts only when something needs it', () => {
  assert.equal(file(compose(select(['a']), [fake('a')], versions), 'vite.config.ts'), undefined)
  const proxied = fake('a', undefined, {}, { vite: { options: ["server: { port: 1 }"] } })
  assert.match(file(compose(select(['a']), [proxied], versions), 'vite.config.ts')!, /server: \{ port: 1 \},/)
  const mastok = file(compose(select([], 'mastok'), [], versions), 'vite.config.ts')!
  assert.match(mastok, /plugins: \[vue\(\)\]/)
  assert.match(mastok, /optimizeDeps: \{ exclude: \['mastok'\] \}/)
})

test('every mastok entry a project imports is excluded from pre-bundling', () => {
  const brick = fake('a', undefined, {}, { imports: ["import { MPresence } from 'mastok/presence'"] })
  assert.match(file(compose(select(['a'], 'mastok'), [brick], versions), 'vite.config.ts')!, /exclude: \['mastok', 'mastok\/presence'\]/)
})

test('versions are exact, the tools’ ranges are the site’s, dependencies sorted', () => {
  const site = JSON.parse(readFileSync(new URL('../../../package.json', import.meta.url), 'utf8'))
  const brick = fake('a', undefined, {}, { dependencies: { zed: '1', abc: '2' }, scripts: { relay: 'node server.mjs' } })
  const core = pkg(compose(select(['a']), [brick], versions))
  assert.deepEqual(Object.keys(core.dependencies), ['abc', 'gesture-os', 'zed'])
  assert.equal(core.dependencies['gesture-os'], '1.2.3')
  assert.equal(core.devDependencies.vite, site.devDependencies.vite)
  assert.equal(core.devDependencies.typescript, site.devDependencies.typescript)
  assert.deepEqual(core.scripts, { dev: 'vite', build: 'tsc --noEmit && vite build', relay: 'node server.mjs' })
  const mastok = pkg(compose(select([], 'mastok'), [], versions))
  assert.deepEqual(mastok.dependencies, { 'gesture-os': '1.2.3', mastok: '4.5.6', vue: '^3.5.0' })
  assert.equal(mastok.devDependencies['vue-tsc'], site.devDependencies['vue-tsc'])
  assert.equal(mastok.devDependencies['@vitejs/plugin-vue'], site.devDependencies['@vitejs/plugin-vue'])
})

test('the guides are those of the branch the installed version is on', () => {
  const brick = fake('a', undefined, { guide: 'drag.md' })
  const guide = (gestureOs: string) => file(compose(select(['a']), [brick], { ...versions, gestureOs }), 'README.md')!
  assert.match(guide('0.9.0-rc.17'), /\/blob\/next\/docs\/drag\.md\)/)
  assert.match(guide('0.9.0'), /\/blob\/main\/docs\/drag\.md\)/)
})

test('an empty selection is a page with one sentence', () => {
  const core = compose(select([]), real, versions)
  assert.deepEqual(core.bricks, [])
  assert.match(file(core, 'index.html')!, /<p class="empty">/)
  assert.equal(file(core, 'src/main.ts'), "import './style.css'\n")
  assert.match(file(compose(select([], 'mastok'), real, versions), 'src/App.vue')!, /<p class="empty">/)
})

test('the address round-trips and ignores what it does not know', () => {
  for (const s of [select(['presence', 'handoff']), select(['presence'], 'mastok'), select(['presence'], 'core', 'relay'), select(['a'], 'mastok', 'relay'), select([])])
    assert.deepEqual(parseSelection(formatSelection(s)), s)
  assert.equal(formatSelection(select(['presence', 'handoff'])), 'presence+handoff')
  assert.equal(formatSelection(select(['presence'], 'mastok', 'relay')), 'presence~mastok~relay')
  assert.deepEqual(parseSelection('presence++Bad!+x~nothing~relay'), select(['presence', 'x'], 'core', 'relay'))
})

// ---- the real bricks, in every combination

const visible = real.filter((b) => !b.hidden).map((b) => b.id)
const sets = [[], ...visible.map((id) => [id]), ...visible.flatMap((a, i) => visible.slice(i + 1).map((b) => [a, b])), visible]
const projects = sets.flatMap((ids) =>
  (['core', 'mastok'] as const).flatMap((flavour) =>
    (['tabs', 'relay'] as const).map((link) => ({ name: formatSelection(select(ids, flavour, link)), project: compose(select(ids, flavour, link), real, versions), flavour })),
  ),
)

test('output is deterministic, one final newline, no tab', () => {
  for (const { name, project } of projects) {
    for (const f of project.files) {
      assert.ok(f.code.endsWith('\n') && !f.code.endsWith('\n\n'), `${name} ${f.path}: newline`)
      assert.ok(!f.code.includes('\t'), `${name} ${f.path}: tab`)
    }
  }
  assert.deepEqual(compose(select(visible, 'mastok', 'relay'), real, versions), compose(select([...visible].reverse(), 'mastok', 'relay'), real, versions))
})

test('JSON files parse and no path is used twice', () => {
  for (const { name, project } of projects) {
    for (const f of project.files) if (f.lang === 'json') assert.doesNotThrow(() => JSON.parse(f.code), `${name} ${f.path}`)
    const paths = project.files.map((f) => f.path)
    assert.equal(new Set(paths).size, paths.length, name)
  }
})

test('every import points at a file of the project or a package of package.json', () => {
  for (const { name, project } of projects) {
    const paths = new Set(project.files.map((f) => f.path))
    const manifest = pkg(project)
    const packages = new Set([...Object.keys(manifest.dependencies), ...Object.keys(manifest.devDependencies)])
    for (const f of project.files) {
      if (!['ts', 'vue', 'js'].includes(f.lang)) continue
      for (const [, from, bare] of f.code.matchAll(/\bfrom\s+'([^']+)'|^\s*import\s+'([^']+)'/gm)) {
        const spec = from ?? bare
        if (!spec || spec.startsWith('node:')) continue
        if (spec.startsWith('.')) {
          const at = posix.join(posix.dirname(f.path), spec)
          assert.ok(paths.has(at) || paths.has(`${at}.ts`), `${name} ${f.path}: ${spec}`)
        } else assert.ok(packages.has(spec.split('/').slice(0, spec.startsWith('@') ? 2 : 1).join('/')), `${name} ${f.path}: ${spec} is not in package.json`)
      }
    }
  }
})

test('each brick: a lower case id, both texts, an existing guide, needs that exist', () => {
  for (const brick of real) {
    assert.match(brick.id, /^[a-z-]+$/)
    assert.ok(ORDER.includes(brick.id), `${brick.id} is not in ORDER`)
    for (const t of [brick.title, brick.summary]) assert.ok(t.en && t.fr, brick.id)
    if (brick.guide) assert.ok(existsSync(new URL(brick.guide.split('#')[0]!, guides)), `${brick.id}: ${brick.guide}`)
    for (const need of brick.needs ?? []) assert.ok(real.some((b) => b.id === need), `${brick.id} needs ${need}`)
  }
})
