// Writes src/generated/api.json (type Api of src/docs/contract.ts) from the library's own sources.
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildApi } from './api-read.mjs'

const out = join(dirname(fileURLToPath(import.meta.url)), '../src/generated/api.json')
const api = buildApi()
mkdirSync(dirname(out), { recursive: true })
writeFileSync(out, `${JSON.stringify(api, null, 1)}\n`)

const symbols = api.entries.flatMap((e) => e.symbols)
const documented = symbols.filter((s) => s.doc).length
console.log(`api.json: ${api.entries.length} entries, ${symbols.length} symbols, ${Math.round((100 * documented) / symbols.length)}% with a comment`)
