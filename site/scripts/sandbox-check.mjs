// Type-checks what the sandbox gives: every brick alone, every pair and all of them, with and without Mastok, with each
// link where it matters, against this repository's gesture-os sources. Part of `npm run typecheck`.
//
//   node scripts/sandbox-check.mjs [--only presence,gestures] [--out .sandbox-check]
import { spawnSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { parseArgs } from 'node:util'
import { resolveBricks } from '../src/docs/sandbox/compose.ts'
import { bricks, outFolder, site, slug, writeProject } from './sandbox-lib.mjs'

const { values } = parseArgs({ options: { only: { type: 'string' }, out: { type: 'string', default: '.sandbox-check' } } })

let visible = bricks.filter((b) => !b.hidden).map((b) => b.id)
if (values.only) {
  const wanted = values.only.split(',')
  const unknown = wanted.filter((id) => !bricks.some((b) => b.id === id))
  if (unknown.length) throw new Error(`sandbox: no brick named ${unknown.join(', ')}`)
  const { ids } = resolveBricks({ bricks: wanted, flavour: 'core', link: 'tabs' }, bricks)
  visible = visible.filter((id) => ids.includes(id))
}

const sets = [...visible.map((id) => [id]), ...visible.flatMap((a, i) => visible.slice(i + 1).map((b) => [a, b])), visible]
const projects = new Map()
for (const set of sets)
  for (const flavour of ['core', 'mastok']) {
    const linked = resolveBricks({ bricks: set, flavour, link: 'tabs' }, bricks).ids.includes('link')
    for (const link of linked ? ['tabs', 'relay'] : ['tabs']) {
      const selection = { bricks: set, flavour, link }
      projects.set(slug(selection), selection)
    }
  }

const out = outFolder(values.out)
for (const [name, selection] of projects) writeProject(join(out, name), selection)

// The paths and `strictTemplates` of the examples' config: gesture-os from ../src, mastok and vue from node_modules.
writeFileSync(
  join(out, 'tsconfig.json'),
  JSON.stringify({
    extends: relative(out, join(site, 'tsconfig.examples.json')),
    include: ['./*/src', './*/vite.config.ts', relative(out, join(site, '../virtual.d.ts'))],
  }),
)

const run = spawnSync(process.execPath, [join(site, 'node_modules/vue-tsc/bin/vue-tsc.js'), '--noEmit', '-p', join(out, 'tsconfig.json')], {
  cwd: out,
  encoding: 'utf8',
})
if (run.status !== 0) {
  // vue-tsc names each file from the folder it runs in: the first part of the path is the project.
  console.error(run.stdout + run.stderr)
  const failed = [...projects.keys()].filter((name) => run.stdout.includes(`${name}/`))
  console.error(`sandbox-check: failed in ${failed.join(', ') || 'the shared config (see above)'}`)
  process.exit(1)
}
console.log(`sandbox-check: ${projects.size} projects type-check`)
