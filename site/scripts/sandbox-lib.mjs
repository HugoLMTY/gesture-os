// What the two sandbox scripts share: the bricks read from disk, and a composed project written to a folder.
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { compose } from '../src/docs/sandbox/compose.ts'

export const site = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const manifest = JSON.parse(readFileSync(join(site, 'package.json'), 'utf8'))
export const versions = { gestureOs: manifest.dependencies['gesture-os'], mastok: manifest.dependencies.mastok }

const folder = join(site, 'src/docs/sandbox/bricks')
export const bricks = await Promise.all(
  readdirSync(folder)
    .filter((name) => name.endsWith('.ts'))
    .sort()
    .map(async (name) => (await import(join(folder, name))).default),
)

/** A folder name for a selection. */
export const slug = ({ bricks: ids, flavour, link }) => `${ids.join('_') || 'none'}.${flavour}.${link}`

/** Where projects are written: inside the site, so that their imports resolve to its node_modules. */
export function outFolder(name) {
  const out = resolve(site, name)
  const inside = relative(site, out)
  if (!inside || inside.startsWith('..')) throw new Error(`sandbox: --out must be a folder inside ${site}`)
  rmSync(out, { recursive: true, force: true })
  mkdirSync(out, { recursive: true })
  return out
}

export function writeProject(dir, selection) {
  const project = compose(selection, bricks, versions)
  for (const file of project.files) {
    mkdirSync(dirname(join(dir, file.path)), { recursive: true })
    writeFileSync(join(dir, file.path), file.code)
  }
  return project
}
