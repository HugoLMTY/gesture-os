// The live examples of the reference: what turns a file of docs/examples into a module that runs on a page.
// A file there is not runnable as written: its hidden part only `declare`s what the page around the example brings.
// Here those statements are replaced by the values a harness gives (src/docs/demos/<guide>/<name>.ts); everything else
// stays as written, on the same lines. See src/docs/demos/README.md.
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import type { Alias, Plugin } from 'vite'
import { parse } from 'vue/compiler-sfc'

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url))
const ROOT = here('../')
export const EXAMPLES = here('../docs/examples/')
export const HARNESSES = here('./src/docs/demos/')

/** `gesture-os` and every entry of the root package, on this repository's sources instead of the installed package. */
export function sourceAliases(): Alias[] {
  const exported: Record<string, { default?: string }> = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).exports
  return Object.entries(exported).flatMap(([key, target]) => {
    if (!target.default) return []
    const specifier = `gesture-os${key.slice(1)}`
    const source = target.default.replace('./dist/', 'src/').replace(/\.js$/, '.ts')
    return [{ find: new RegExp(`^${specifier}$`), replacement: join(ROOT, source) }]
  })
}

const sourceFile = (code: string) => ts.createSourceFile('example.ts', code, ts.ScriptTarget.Latest, true)

const declares = (statement: ts.Statement) =>
  ts.canHaveModifiers(statement) && !!ts.getModifiers(statement)?.some((m) => m.kind === ts.SyntaxKind.DeclareKeyword)

/** The names a script only `declare`s, with where each statement sits. Types and interfaces bring no value. */
function declarations(code: string) {
  const file = sourceFile(code)
  const names = new Set<string>()
  const spans: [number, number][] = []
  for (const statement of file.statements) {
    if (!declares(statement)) continue
    if (ts.isVariableStatement(statement)) {
      for (const d of statement.declarationList.declarations) if (ts.isIdentifier(d.name)) names.add(d.name.text)
    } else if (ts.isFunctionDeclaration(statement) || ts.isClassDeclaration(statement) || ts.isEnumDeclaration(statement)) {
      if (statement.name) names.add(statement.name.text)
    } else continue
    spans.push([statement.getStart(file), statement.end])
  }
  return { names: [...names], spans }
}

function rewrite(code: string, id: string): string {
  const { names, spans } = declarations(code)
  if (!names.length) return code
  let out = code
  for (const [from, to] of spans) out = out.slice(0, from) + out.slice(from, to).replace(/[^\n]/g, ' ') + out.slice(to)
  // On the first line, so that every line keeps its number.
  return `const { ${names.join(', ')} } = globalThis.__gosDemo.take(${JSON.stringify(id)}, ${JSON.stringify(names)}); ${out}`
}

function setupScript(source: string) {
  return parse(source).descriptor.scriptSetup
}

/** The names the harness of an example has to supply. */
export function declaredNames(source: string, kind: 'ts' | 'vue'): string[] {
  const code = kind === 'ts' ? source : (setupScript(source)?.content ?? '')
  return declarations(code).names
}

/** An example's file as a module that runs: the same text, its `declare`s taken from the harness. */
export function runnable(source: string, kind: 'ts' | 'vue', id: string): string {
  if (kind === 'ts') return rewrite(source, id)
  const script = setupScript(source)
  if (!script) return source
  const { start, end } = script.loc
  return source.slice(0, start.offset) + rewrite(script.content, id) + source.slice(end.offset)
}

// ---- harnesses, read without running them

const property = (object: ts.ObjectLiteralExpression, name: string) =>
  object.properties.find((p) => p.name && (ts.isIdentifier(p.name) || ts.isStringLiteral(p.name)) && p.name.text === name)

const valueOf = (object: ts.ObjectLiteralExpression, name: string) => {
  const found = property(object, name)
  return found && ts.isPropertyAssignment(found) ? found.initializer : undefined
}

/** The object given to `export default defineDemo({ … })`. */
function definition(source: string, where: string): ts.ObjectLiteralExpression {
  for (const statement of sourceFile(source).statements) {
    if (!ts.isExportAssignment(statement) || !ts.isCallExpression(statement.expression)) continue
    const [argument] = statement.expression.arguments
    if (argument && ts.isObjectLiteralExpression(argument)) return argument
  }
  throw new Error(`${where}: it must \`export default defineDemo({ … })\``)
}

export interface HarnessInfo {
  /** `false` when the harness says `gos: false`. */
  gos: boolean
  /** What the harness writes for `log`, when it does. */
  log?: boolean
  /** The harness calls `say`. */
  says: boolean
  height: number
  /** `false` when the harness says `mastok: false`. */
  mastok: boolean
  mastokHeight: number
}

const DEFAULT_HEIGHT = 360

/** What the reference page needs before the harness is loaded: the box has its height from the start. */
export function harnessInfo(source: string, where: string): HarnessInfo {
  const demo = definition(source, where)
  const number = (object: ts.ObjectLiteralExpression, fallback: number) => {
    if (!property(object, 'height')) return fallback
    const value = valueOf(object, 'height')
    if (!value || !ts.isNumericLiteral(value)) throw new Error(`${where}: \`height\` must be a number written as is`)
    return Number(value.text)
  }
  const height = number(demo, DEFAULT_HEIGHT)
  const mastok = valueOf(demo, 'mastok')
  const log = valueOf(demo, 'log')?.kind
  return {
    gos: valueOf(demo, 'gos')?.kind !== ts.SyntaxKind.FalseKeyword,
    ...(log === ts.SyntaxKind.TrueKeyword ? { log: true } : log === ts.SyntaxKind.FalseKeyword ? { log: false } : {}),
    says: /\.say\b|\bsay\(/.test(source),
    height,
    mastok: mastok?.kind !== ts.SyntaxKind.FalseKeyword,
    mastokHeight: mastok && ts.isObjectLiteralExpression(mastok) ? number(mastok, height) : height,
  }
}

/** The names `ambient` returns, for one variant. Each of its `return`s must be an object written out. */
export function suppliedNames(source: string, variant: 'gos' | 'mastok', where: string): string[] {
  const demo = definition(source, where)
  const mastok = valueOf(demo, 'mastok')
  const own = variant === 'mastok' && mastok && ts.isObjectLiteralExpression(mastok) ? property(mastok, 'ambient') : undefined
  const ambient = own ?? property(demo, 'ambient')
  if (!ambient) return []

  const fn = ts.isPropertyAssignment(ambient) ? ambient.initializer : ambient
  if (!ts.isMethodDeclaration(fn) && !ts.isArrowFunction(fn) && !ts.isFunctionExpression(fn)) {
    throw new Error(`${where}: write \`ambient\` as a function inside defineDemo`)
  }

  const returned: ts.Expression[] = []
  if (fn.body && !ts.isBlock(fn.body)) returned.push(fn.body)
  const visit = (node: ts.Node) => {
    if (ts.isFunctionLike(node)) return
    if (ts.isReturnStatement(node) && node.expression) returned.push(node.expression)
    ts.forEachChild(node, visit)
  }
  if (fn.body && ts.isBlock(fn.body)) ts.forEachChild(fn.body, visit)

  const sets = returned.map((expression) => {
    let value = expression
    while (ts.isParenthesizedExpression(value)) value = value.expression
    if (!ts.isObjectLiteralExpression(value) || value.properties.some(ts.isSpreadAssignment)) {
      throw new Error(`${where}: \`ambient\` must return an object with every name written out (no spread, no variable)`)
    }
    return value.properties.flatMap((p) => (p.name && (ts.isIdentifier(p.name) || ts.isStringLiteral(p.name)) ? [p.name.text] : []))
  })
  // Supplied means supplied by every `return`.
  return sets.length ? sets[0]!.filter((name) => sets.every((set) => set.includes(name))) : []
}

/** Every harness: `src/docs/demos/<guide>/<name>.ts`. */
export function listHarnesses(): { id: string; file: string }[] {
  const found: { id: string; file: string }[] = []
  for (const guide of readdirSync(HARNESSES, { withFileTypes: true })) {
    if (!guide.isDirectory()) continue
    for (const name of readdirSync(join(HARNESSES, guide.name))) {
      if (!name.endsWith('.ts') || name.endsWith('.d.ts') || name.endsWith('.test.ts')) continue
      found.push({ id: `${guide.name}/${name.slice(0, -3)}`, file: join(HARNESSES, guide.name, name) })
    }
  }
  return found.sort((a, b) => a.id.localeCompare(b.id))
}

// ---- the plugin

const INDEX = 'virtual:gos-demos'
const LOADERS = 'virtual:gos-demo-examples'

const hasMastok = (id: string, info: HarnessInfo) => info.mastok && existsSync(join(EXAMPLES, `${id}.mastok.vue`))

/** Whether a variant of a demo shows lines, so that its row is there from the start. */
export function showsLines(info: HarnessInfo, example: string): boolean {
  return info.log ?? (info.says || /\bconsole\.log\(/.test(example))
}

/** The heights and variants of the demos, for the cards of the reference page. */
function indexModule() {
  const entries = listHarnesses().map(({ id, file }) => {
    const info = harnessInfo(readFileSync(file, 'utf8'), id)
    const lines = (suffix: string) => showsLines(info, readFileSync(join(EXAMPLES, `${id}${suffix}`), 'utf8'))
    return [
      id,
      {
        ...(info.gos ? { height: info.height, log: lines('.ts') } : {}),
        ...(hasMastok(id, info) ? { mastokHeight: info.mastokHeight, mastokLog: lines('.mastok.vue') } : {}),
      },
    ]
  })
  return `export const demos = ${JSON.stringify(Object.fromEntries(entries))}`
}

/** How the stage imports each example that has a harness, and no other one. */
function loadersModule() {
  const load = (file: string) => `() => import(${JSON.stringify(join(EXAMPLES, file))})`
  const entries = listHarnesses().map(({ id, file }) => {
    const info = harnessInfo(readFileSync(file, 'utf8'), id)
    const variants = [info.gos && `gos: ${load(`${id}.ts`)}`, hasMastok(id, info) && `mastok: ${load(`${id}.mastok.vue`)}`]
    return `${JSON.stringify(id)}: { ${variants.filter(Boolean).join(', ')} }`
  })
  return `export const examples = { ${entries.join(',\n')} }`
}

export function liveExamples(): Plugin {
  return {
    name: 'site-live-examples',
    // Before the Vue plugin reads a .mastok.vue.
    enforce: 'pre',
    resolveId(id) {
      return id === INDEX || id === LOADERS ? `\0${id}` : null
    },
    load(id) {
      if (id === `\0${INDEX}`) return indexModule()
      if (id === `\0${LOADERS}`) return loadersModule()
      return null
    },
    transform(code, id) {
      // With a query it is the text for a card (`?raw`) or a part of a component already read.
      if (!id.startsWith(EXAMPLES) || !/\.(ts|vue)$/.test(id)) return null
      const name = id.slice(EXAMPLES.length).replace(/(\.mastok\.vue|\.ts|\.vue)$/, '')
      return { code: runnable(code, id.endsWith('.vue') ? 'vue' : 'ts', name), map: null }
    },
    configureServer(server) {
      const refresh = (file: string) => {
        if (!file.startsWith(HARNESSES)) return
        for (const id of [INDEX, LOADERS]) {
          const module = server.moduleGraph.getModuleById(`\0${id}`)
          if (module) server.moduleGraph.invalidateModule(module)
        }
        server.ws.send({ type: 'full-reload' })
      }
      server.watcher.on('add', refresh).on('unlink', refresh).on('change', refresh)
    },
  }
}
