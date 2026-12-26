// The walk through a guide on the reference page: its examples in order, each with the heading it sits under and the
// first sentence written under that heading. Read from docs/<guide>.md at build time (`virtual:gos-walks`).
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Plugin } from 'vite'
import { firstSentence } from './src/docs/text.ts'
import type { GuideWalk, WalkExample } from './src/docs/walk.ts'

export const GUIDES = fileURLToPath(new URL('../docs/', import.meta.url))

/** A heading as GitHub writes its anchor. */
const slug = (heading: string) => heading.trim().toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/\s/g, '-')

/** Markdown marks a title or a note does not keep; `backticks` stay, the page draws them as code. */
const plain = (text: string) =>
  text
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .split('`')
    .map((part, i) => (i % 2 ? part : part.replace(/\*\*|\*|<[^>]+>/g, '')))
    .join('`')
    .trim()

interface Line {
  text: string
  /** Inside a fenced block, its fences included: nothing there is a heading, a marker or prose. */
  code: boolean
}

function* lines(source: string): Generator<Line> {
  let fence = ''
  for (const text of source.replace(/\r\n/g, '\n').split('\n')) {
    const mark = /^\s*(`{3,}|~{3,})(.*)$/.exec(text)
    if (!fence && mark) {
      fence = mark[1]!
      yield { text, code: true }
    } else if (fence) {
      // Closed by the same character, at least as long, with nothing after it.
      if (mark && mark[1]!.startsWith(fence) && !mark[2]!.trim()) fence = ''
      yield { text, code: true }
    } else yield { text, code: false }
  }
}

/** A line that is not the text of a paragraph: list, table, quote, HTML, rule, image. */
const OTHER = /^\s*(?:$|[-*+] |\d+\. |\||>|<|---|!\[)/

export function readGuide(source: string): GuideWalk {
  let title = ''
  const examples: WalkExample[] = []
  const seen = new Set<string>()
  const anchors = new Map<string, number>()

  // The section under way: from a heading to the next one.
  let heading = ''
  let anchor = ''
  let ids: string[] = []
  let paragraph: string[] = []
  let written = false
  let example = false

  const close = () => {
    // A sentence that announced the code that follows ends as a sentence once that code is not there.
    const note = firstSentence(plain(paragraph.join(' '))).replace(/:$/, '.')
    ids.forEach((id, i) => examples.push({ id, heading, anchor, ...(i === 0 && note ? { note } : {}) }))
    ids = []
    paragraph = []
    written = false
    example = false
  }

  for (const { text, code } of lines(source)) {
    if (!code) {
      const title2 = /^(#{1,6})\s+(.*?)\s*#*$/.exec(text)
      if (title2) {
        close()
        heading = plain(title2[2]!)
        const base = slug(title2[2]!.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1'))
        const n = anchors.get(base) ?? 0
        anchors.set(base, n + 1)
        anchor = n ? `${base}-${n}` : base
        if (title2[1] === '#' && !title) title = heading
        continue
      }
      const marker = /^<!--\s*example:\s*(\S+)\s*-->$/.exec(text.trim())
      if (marker) {
        example = true
        if (paragraph.length) written = true
        if (!seen.has(marker[1]!)) {
          seen.add(marker[1]!)
          ids.push(marker[1]!)
        }
        continue
      }
      if (/^<!--\s*\/example\s*-->$/.test(text.trim())) {
        example = false
        continue
      }
    }
    // The note is the first paragraph of the section, wherever its examples stand.
    if (written || example) continue
    if (code || OTHER.test(text)) written = paragraph.length > 0
    else paragraph.push(text.trim())
  }
  close()
  return { title, examples }
}

export function readGuides(): Record<string, GuideWalk> {
  const files = readdirSync(GUIDES).filter((file) => file.endsWith('.md'))
  const walks = files.sort().map((file) => [file, readGuide(readFileSync(join(GUIDES, file), 'utf8'))] as const)
  return Object.fromEntries(walks.filter(([, walk]) => walk.examples.length))
}

const ID = 'virtual:gos-walks'

export function guideWalks(): Plugin {
  return {
    name: 'site-guide-walks',
    resolveId: (id) => (id === ID ? `\0${ID}` : null),
    load(id) {
      if (id !== `\0${ID}`) return null
      return `export const guides = ${JSON.stringify(readGuides())}`
    },
    configureServer(server) {
      server.watcher.add(GUIDES)
      server.watcher.on('change', (file) => {
        const module = file.startsWith(GUIDES) && file.endsWith('.md') && server.moduleGraph.getModuleById(`\0${ID}`)
        if (!module) return
        server.moduleGraph.invalidateModule(module)
        server.ws.send({ type: 'full-reload' })
      })
    },
  }
}
