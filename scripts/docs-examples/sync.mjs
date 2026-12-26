// Writes the marked code blocks of the guides from the files of docs/examples.
//   node scripts/docs-examples/sync.mjs           rewrites them
//   node scripts/docs-examples/sync.mjs --check   changes nothing, fails when one is stale
//
// A marked block, which this script owns from the first line to the last:
//   <!-- example: grid/minimal -->
//   …
//   <!-- /example -->
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { readExample } from './read.mjs'

export const GUIDES = fileURLToPath(new URL('../../docs/', import.meta.url))

const OPEN = /^<!-- example: (\S+) -->$/
const CLOSE = '<!-- /example -->'

export function block({ id, code, mastok }) {
  const lines = [`<!-- example: ${id} -->`, '```ts', code, '```']
  if (mastok !== undefined) {
    lines.push('<details>', '<summary>With Mastok</summary>', '', '```vue', mastok, '```', '', '</details>')
  }
  lines.push(CLOSE)
  return lines.join('\n')
}

/** The markdown with every marked block written again, and the ids of those blocks. */
export function sync(markdown, read = readExample) {
  const lines = markdown.split('\n')
  const out = []
  const ids = []
  for (let i = 0; i < lines.length; i++) {
    const id = OPEN.exec(lines[i])?.[1]
    if (!id) {
      out.push(lines[i])
      continue
    }
    const end = lines.indexOf(CLOSE, i + 1)
    if (end < 0 || lines.slice(i + 1, end).some((line) => OPEN.test(line))) throw new Error(`example ${id}: no ${CLOSE}`)
    ids.push(id)
    out.push(block(read(id)))
    i = end
  }
  return { text: out.join('\n'), ids }
}

function main(check) {
  const stale = []
  let blocks = 0
  for (const file of readdirSync(GUIDES).filter((name) => name.endsWith('.md'))) {
    const path = resolve(GUIDES, file)
    const markdown = readFileSync(path, 'utf8')
    const { text, ids } = sync(markdown)
    blocks += ids.length
    if (text === markdown) continue
    stale.push(`docs/${file}`)
    if (!check) writeFileSync(path, text)
  }
  if (!stale.length) console.log(`${blocks} example blocks, all up to date`)
  else if (!check) console.log(`written: ${stale.join(', ')}`)
  else {
    console.error(`stale examples in ${stale.join(', ')}: run \`npm run docs:examples\``)
    process.exitCode = 1
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main(process.argv.includes('--check'))
}
