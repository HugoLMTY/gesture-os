/**
 * From a selection to the files of a project. Pure: it runs in the page, in the tests and in the check scripts.
 * A brick brings its own files and a few lines; everything the project shares is written in files.ts.
 */
import { TSCONFIG } from './base.ts'
import { appVue, indexHtml, json, mainTs, packageJson, readme, styleCss, viteConfig, type Draft, type Made } from './files.ts'
import { resolveBricks } from './selection.ts'
import type { Brick, Context, FileLang, Project, ProjectFile, Selection } from './contract.ts'

export { formatSelection, parseSelection, resolveBricks } from './selection.ts'

const tidy = (code: string) => `${code.trimEnd()}\n`

export function compose(selection: Selection, bricks: Brick[], versions: Context['versions']): Project {
  const { ids } = resolveBricks(selection, bricks)
  const context: Context = { flavour: selection.flavour, link: selection.link, versions, has: (id) => ids.includes(id) }
  const made: Made[] = ids.map((id) => {
    const brick = bricks.find((b) => b.id === id)!
    return { brick, parts: brick[selection.flavour](context) }
  })
  const draft: Draft = { flavour: selection.flavour, link: selection.link, versions, made }

  const own = (path: string, lang: FileLang, code: string): ProjectFile => ({ path, lang, code })
  const vite = viteConfig(draft)
  const files = [
    own('package.json', 'json', packageJson(draft)),
    own('index.html', 'html', indexHtml(draft)),
    ...(vite ? [own('vite.config.ts', 'ts', vite)] : []),
    own('tsconfig.json', 'json', json(TSCONFIG)),
    own('src/main.ts', 'ts', mainTs(draft)),
    ...(selection.flavour === 'mastok' ? [own('src/App.vue', 'vue', appVue(draft))] : []),
    own('src/style.css', 'css', styleCss(draft)),
    own('README.md', 'md', readme(draft)),
    ...made.flatMap((m) => m.parts.files.map((f) => ({ ...f, from: m.brick.id }))),
  ].map((f) => ({ ...f, code: tidy(f.code) }))

  const seen = new Set<string>()
  for (const { path } of files) {
    if (seen.has(path)) throw new Error(`sandbox: two files at ${path}`)
    seen.add(path)
  }
  return { files, bricks: ids }
}
