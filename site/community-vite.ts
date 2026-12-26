// `virtual:community`: the packages of the Community page, read from npm when the site is built (and once in `vite dev`).
// The build never fails because npm is away: the list is then empty, with a warning.
//   SITE_COMMUNITY=off                no request, an empty list
//   SITE_COMMUNITY_FIXTURE=file.json  reads a saved search answer instead, to preview the cards
// The same module carries `projects`, the cards of `src/community/projects/`: our own files, so a mistake in one stops
// the build. They need no network.
import { readdir, readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Plugin } from 'vite'
import { imageInfo, imageProblems, parseCard, type ProjectCard } from '../skill/card/card.mjs'
import { SEARCH_URL } from './src/community/config.ts'
import { entriesFrom, type CommunityEntry } from './src/community/npm.ts'
import { orderProjects } from './src/community/projects.ts'

const ID = 'virtual:community'
const RESOLVED = `\0${ID}`

const list = async (name: string): Promise<string[]> => JSON.parse(await readFile(new URL(`./src/community/${name}.json`, import.meta.url), 'utf8'))

async function answer(): Promise<unknown> {
  const fixture = process.env.SITE_COMMUNITY_FIXTURE
  if (fixture) return JSON.parse(await readFile(resolve(fixture), 'utf8'))
  if (process.env.SITE_COMMUNITY === 'off') return { objects: [] }
  const response = await fetch(SEARCH_URL, { signal: AbortSignal.timeout(8000) })
  if (!response.ok) throw new Error(`npm answered ${response.status}`)
  return response.json()
}

async function load(warn: (message: string) => void): Promise<CommunityEntry[]> {
  // A mistake in our own two lists does stop the build.
  const [hidden, featured] = await Promise.all([list('hidden'), list('featured')])
  try {
    return entriesFrom(await answer(), { hidden, featured })
  } catch (error) {
    warn(`community: the list is empty, npm could not be read (${error instanceof Error ? error.message : String(error)})`)
    return []
  }
}

const CARDS = fileURLToPath(new URL('./src/community/projects/', import.meta.url))
const IMAGES = fileURLToPath(new URL('./public/community/projects/', import.meta.url))
const ORDER = 'order.json'

async function json(file: string): Promise<unknown> {
  try {
    return JSON.parse(await readFile(resolve(CARDS, file), 'utf8'))
  } catch (error) {
    throw new Error(`community: projects/${file}: ${error instanceof Error ? error.message : String(error)}`)
  }
}

// The screens a card lists, held to the same rules as in the project that sent them.
async function screens(card: ProjectCard, watch: (file: string) => void): Promise<string[]> {
  const problems: string[] = []
  for (const { file } of card.images ?? []) {
    const path = resolve(IMAGES, file)
    watch(path)
    const bytes = await readFile(path).catch(() => null)
    const found = bytes ? imageProblems(imageInfo(bytes), bytes.length, file) : ['no such file']
    problems.push(...found.map((problem) => `images: site/public/community/projects/${file}: ${problem}`))
  }
  return problems
}

async function projects(watch: (file: string) => void): Promise<ProjectCard[]> {
  const files = (await readdir(CARDS)).filter((file) => file.endsWith('.json') && file !== ORDER).sort()
  const problems: string[] = []
  const cards: ProjectCard[] = []
  for (const file of files) {
    watch(resolve(CARDS, file))
    const result = parseCard(await json(file), { id: file.slice(0, -'.json'.length) })
    const wrong = result.ok ? await screens(result.card, watch) : result.errors
    problems.push(...wrong.map((error) => `projects/${file}: ${error}`))
    if (result.ok) cards.push(result.card)
  }
  if (problems.length) throw new Error(`community: a project card is wrong\n${problems.join('\n')}`)
  watch(resolve(CARDS, ORDER))
  return orderProjects(cards, (await json(ORDER)) as string[])
}

export function community(): Plugin {
  let entries: Promise<CommunityEntry[]> | undefined
  const get = (warn: (message: string) => void) => (entries ??= load(warn))
  return {
    name: 'site-community',
    async buildStart() {
      await get((message) => this.warn(message))
    },
    resolveId: (id) => (id === ID ? RESOLVED : undefined),
    async load(id) {
      if (id !== RESOLVED) return
      const cards = await projects((file) => this.addWatchFile(file))
      const packages = await get((message) => this.warn(message))
      return `export default ${JSON.stringify(packages)}\nexport const projects = ${JSON.stringify(cards)}`
    },
  }
}
