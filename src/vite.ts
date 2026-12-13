import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { checkConfig } from './config.ts'

const VIRTUAL_ID = 'virtual:gesture-kit-config'
const RESOLVED_ID = '\0' + VIRTUAL_ID
const DEFAULT_FILE = 'gesture-kit.config.json'

/** Structural subset of a Vite plugin; no dependency on the `vite` package. */
export interface GestureKitPlugin {
  name: 'gesture-kit'
  configResolved(config: { root: string }): void
  resolveId(id: string): string | null
  load(this: { addWatchFile?(file: string): void; warn?(msg: string): void }, id: string): string | null
  configureServer(server: {
    watcher?: { add?(path: string): unknown; on?(event: 'add' | 'unlink', fn: (file: string) => void): unknown }
    moduleGraph?: { getModuleById(id: string): unknown; invalidateModule(mod: any): void }
    ws?: { send(payload: { type: 'full-reload'; path?: string }): void }
  }): void
  handleHotUpdate(ctx: {
    file: string
    server?: {
      ws?: { send(payload: { type: 'full-reload'; path?: string }): void }
      moduleGraph?: {
        getModuleById(id: string): unknown
        invalidateModule(mod: any): void
      }
    }
  }): [] | undefined
}

export interface GestureKitViteOptions {
  /** Config file name or path, relative to the Vite root. Default `gesture-kit.config.json`. */
  file?: string
}

export default function gestureKit(opts: GestureKitViteOptions = {}): GestureKitPlugin {
  let root = process.cwd()
  const fileName = opts.file ?? DEFAULT_FILE
  const filePath = () => resolve(root, fileName)

  return {
    name: 'gesture-kit',
    configResolved(config) {
      root = config.root
    },
    resolveId(id) {
      return id === VIRTUAL_ID ? RESOLVED_ID : null
    },
    load(id) {
      if (id !== RESOLVED_ID) return null
      const path = filePath()
      const warn = (msg: string) => {
        const text = `[gesture-kit] ${msg}`
        if (typeof this?.warn === 'function') this.warn(text)
        else console.warn(text)
      }
      let value: unknown = {}
      if (existsSync(path)) {
        // Watch only an existing file: Vite resolves watched files like imports and fails on a missing one. A file
        // created later is seen by configureServer's watcher.
        this?.addWatchFile?.(path)
        try {
          value = JSON.parse(readFileSync(path, 'utf8'))
        } catch (err) {
          warn(`${fileName} is not valid JSON, using {} (${(err as Error).message})`)
          value = {}
        }
        for (const w of checkConfig(value)) warn(`${fileName}: ${w}`)
        if (typeof value !== 'object' || value === null || Array.isArray(value)) value = {}
      }
      return `export default ${JSON.stringify(value)}`
    },
    configureServer(server) {
      // The file may not exist yet: watch its path and reload when it appears or goes away.
      server.watcher?.add?.(filePath())
      const reload = (file: string) => {
        if (resolve(file) !== filePath()) return
        const mod = server.moduleGraph?.getModuleById(RESOLVED_ID)
        if (mod) server.moduleGraph?.invalidateModule(mod)
        server.ws?.send({ type: 'full-reload' })
      }
      server.watcher?.on?.('add', reload)
      server.watcher?.on?.('unlink', reload)
    },
    handleHotUpdate(ctx) {
      if (resolve(ctx.file) !== filePath()) return undefined
      const server = ctx.server
      const mod = server?.moduleGraph?.getModuleById(RESOLVED_ID)
      if (mod) server?.moduleGraph?.invalidateModule(mod)
      server?.ws?.send({ type: 'full-reload' })
      return []
    },
  }
}
