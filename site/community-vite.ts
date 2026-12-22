// `virtual:community`: the packages of the Community page, read from npm when the site is built (and once in `vite dev`).
// The build never fails because npm is away: the list is then empty, with a warning.
//   SITE_COMMUNITY=off                no request, an empty list
//   SITE_COMMUNITY_FIXTURE=file.json  reads a saved search answer instead, to preview the cards
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import type { Plugin } from 'vite'
import { SEARCH_URL } from './src/community/config.ts'
import { entriesFrom, type CommunityEntry } from './src/community/npm.ts'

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
      return `export default ${JSON.stringify(await get((message) => this.warn(message)))}`
    },
  }
}
