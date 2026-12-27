/** The files every project has, written from what its blocks bring. */
import site from '../../../package.json' with { type: 'json' }
import { STYLE, indent } from './base.ts'
import { formatSelection } from './selection.ts'
import type { Brick, Context, Contribution, Flavour, Link } from './contract.ts'

/** The guides of the version the project installs: a prerelease's are on `next`, not yet on `main`. */
const docsOf = (version: string) => `https://github.com/HugoLMTY/gesture-os/blob/${version.includes('-') ? 'next' : 'main'}/docs`
const SANDBOX = 'https://gesture-os.com/docs/#/sandbox'

export const json = (value: unknown) => JSON.stringify(value, null, 2)
const sorted = (record: Record<string, string>) => Object.fromEntries(Object.entries(record).sort(([a], [b]) => (a < b ? -1 : 1)))
const lines = (parts: (string | false | undefined)[]) => parts.filter((p): p is string => typeof p === 'string').join('\n')

const EMPTY = '<p class="empty">No block in this project yet: tick one in the sandbox and take the files again.</p>'

export interface Made {
  brick: Brick
  parts: Contribution
}

export interface Draft {
  flavour: Flavour
  link: Link
  versions: Context['versions']
  made: Made[]
}

const gather = <K extends 'imports' | 'start'>(made: Made[], key: K) => made.flatMap((m) => m.parts[key] ?? [])
const markupOf = (made: Made[], key: 'markup' | 'overlay') => made.flatMap((m) => m.parts[key] ?? []).map((text) => text.trimEnd())
const merged = (made: Made[], key: 'dependencies' | 'devDependencies' | 'scripts') =>
  Object.assign({}, ...made.map((m) => m.parts[key])) as Record<string, string>

export function packageJson({ flavour, versions, made }: Draft) {
  const mastok = flavour === 'mastok'
  const tool = (name: keyof typeof site.devDependencies) => ({ [name]: site.devDependencies[name] })
  return json({
    name: 'gesture-os-sandbox',
    private: true,
    type: 'module',
    scripts: { dev: 'vite', build: `${mastok ? 'vue-tsc' : 'tsc'} --noEmit && vite build`, ...merged(made, 'scripts') },
    dependencies: sorted({
      ...merged(made, 'dependencies'),
      'gesture-os': versions.gestureOs,
      ...(mastok && { mastok: versions.mastok, vue: site.dependencies.vue }),
    }),
    devDependencies: sorted({
      ...merged(made, 'devDependencies'),
      ...tool('typescript'),
      ...tool('vite'),
      ...(mastok && { ...tool('@vitejs/plugin-vue'), ...tool('vue-tsc') }),
    }),
  })
}

export function indexHtml({ flavour, made }: Draft) {
  const zones = markupOf(made, 'markup')
  const body =
    flavour === 'mastok'
      ? ['<div id="app"></div>']
      : [`<main class="zones">\n${indent(zones.join('\n') || EMPTY, 2)}\n</main>`, ...markupOf(made, 'overlay')]
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>GestureOS sandbox</title>
  </head>
  <body>
${indent([...body, '<script type="module" src="/src/main.ts"></script>'].join('\n'), 4)}
  </body>
</html>`
}

/** `mastok` and each of its entries the project imports: mastok ships its sources, Vite must compile them as they are. */
function mastokEntries(made: Made[]) {
  const code = made.flatMap((m) => [...(m.parts.imports ?? []), ...m.parts.files.map((f) => f.code)]).join('\n')
  return [...new Set(['mastok', ...[...code.matchAll(/from '(mastok\/[\w-]+)'/g)].map((m) => m[1]!)])].sort()
}

export function viteConfig({ flavour, made }: Draft): string | undefined {
  const mastok = flavour === 'mastok'
  const parts = made.flatMap((m) => m.parts.vite ?? [])
  const imports = [...(mastok ? ["import vue from '@vitejs/plugin-vue'"] : []), "import { defineConfig } from 'vite'", ...parts.flatMap((p) => p.imports ?? [])]
  const plugins = [...(mastok ? ['vue()'] : []), ...parts.flatMap((p) => p.plugins ?? [])]
  const options = [
    ...(mastok
      ? [`// mastok ships its sources: Vite compiles them like yours.\noptimizeDeps: { exclude: [${mastokEntries(made).map((e) => `'${e}'`).join(', ')}] }`]
      : []),
    ...parts.flatMap((p) => p.options ?? []),
  ]
  if (!plugins.length && !options.length) return undefined
  const entries = [...(plugins.length ? [`plugins: [${[...new Set(plugins)].join(', ')}]`] : []), ...new Set(options)]
  return `${[...new Set(imports)].join('\n')}

export default defineConfig({
${entries.map((e) => `${indent(e, 2)},`).join('\n')}
})`
}

export function mainTs({ flavour, made }: Draft) {
  if (flavour === 'mastok')
    return `import { createMastok } from 'mastok'
import { createApp } from 'vue'
import App from './App.vue'
import './style.css'

createApp(App).use(createMastok({ locale: 'en' })).mount('#app')`
  const imports = ["import './style.css'", ...new Set(gather(made, 'imports'))].join('\n')
  const starts = made.flatMap((m) => (m.parts.start?.length ? [m.parts.start.join('\n')] : []))
  return [imports, ...starts].join('\n\n')
}

export function appVue({ made }: Draft) {
  const imports = [...new Set(gather(made, 'imports'))]
  const zones = markupOf(made, 'markup').join('\n') || EMPTY
  const template = [`<main class="zones">\n${indent(zones, 2)}\n</main>`, ...markupOf(made, 'overlay')].join('\n')
  const script = imports.length ? `<script setup lang="ts">\n${imports.join('\n')}\n</script>\n\n` : ''
  return `${script}<template>\n${indent(template, 2)}\n</template>`
}

export const styleCss = ({ made }: Draft) => [STYLE, ...made.flatMap((m) => m.parts.css?.trim() ?? [])].join('\n\n')

export function readme({ flavour, link, versions, made }: Draft) {
  const scripts = merged(made, 'scripts')
  const address = formatSelection({ bricks: made.filter((m) => !m.brick.hidden).map((m) => m.brick.id), flavour, link })
  const tries = made.flatMap((m) => m.parts.tryIt ?? [])
  const docs = docsOf(versions.gestureOs)
  const guides = made.flatMap((m) => (m.brick.guide ? [`- [${m.brick.title.en}](${docs}/${m.brick.guide})`] : []))
  return lines([
    '# GestureOS sandbox',
    '',
    `Made on the [GestureOS sandbox](${SANDBOX}/${address}), with gesture-os ${versions.gestureOs}${flavour === 'mastok' ? ` and mastok ${versions.mastok}` : ''}.`,
    '',
    '## Run',
    '',
    '```sh',
    'npm install',
    'npm run dev',
    '```',
    ...Object.keys(scripts).map((name) => `\nIn a second terminal, the ${name}:\n\n\`\`\`sh\nnpm run ${name}\n\`\`\``),
    tries.length > 0 && `\n## Try it\n\n${tries.map((t) => `- ${t}`).join('\n')}`,
    guides.length > 0 && `\n## Guides\n\n${guides.join('\n')}`,
  ])
}
