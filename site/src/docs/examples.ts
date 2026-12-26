// The compiled examples of docs/examples/, as the text a card shows. Vite only: the module files stay plain data.
import type { Example } from './contract'
import { strip } from './strip'

const files = import.meta.glob<string>('../../../docs/examples/**/*.{ts,vue}', { query: '?raw', import: 'default', eager: true })

const ROOT = '../../../docs/examples/'

function shown(path: string, kind: 'ts' | 'vue'): string | undefined {
  const source = files[ROOT + path]
  return source === undefined ? undefined : (strip(source, kind) ?? undefined)
}

export function exampleCode(example: Example): { code: string; mastok?: string } {
  if (example.file === undefined) return { code: example.code.trimEnd() }
  const code = shown(`${example.file}.ts`, 'ts')
  // modules.test.ts checks that every id has its file.
  if (code === undefined) return { code: `// Missing example: docs/examples/${example.file}.ts` }
  return { code, mastok: shown(`${example.file}.mastok.vue`, 'vue') }
}
