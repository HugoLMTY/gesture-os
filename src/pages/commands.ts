// Pages as commands: next, previous, go to one, and a choice of page. No DOM, no default bindings.
import type { Pages } from './core.ts'

/** The part of `Commands` (from `createCommands()`) that is used here. */
export interface PageCommandsHost {
  command(name: string, handler: (e: any) => boolean | void, opts?: object): () => void
  choice?(name: string, def: { options: () => readonly string[]; get(): string; set(v: string): void; label?: string }): () => void
}
export interface PageCommandsOptions {
  /** Default `pages`. */
  prefix?: string
  /** Also register the choice `<prefix>.page` (its options are the shown pages). Default false. */
  choice?: boolean
}

/** Registers `<prefix>.next`, `<prefix>.prev`, `<prefix>.go` (argument `id`) and, with `choice: true`, the choice
 *  `<prefix>.page`. A command that cannot move (no next page, unknown id) is not taken. Returns the unregister function. */
export function pageCommands(pages: Pages, commands: PageCommandsHost, { prefix = 'pages', choice = false }: PageCommandsOptions = {}): () => void {
  const off: (() => void)[] = [
    commands.command(`${prefix}.next`, () => pages.next(), { label: 'Next page' }),
    commands.command(`${prefix}.prev`, () => pages.prev(), { label: 'Previous page' }),
    commands.command(`${prefix}.go`, (e) => {
      const id = e?.args?.id
      return typeof id === 'string' ? pages.go(id) : false
    }, { label: 'Go to a page' }),
  ]
  if (choice && typeof commands.choice === 'function') {
    off.push(commands.choice(`${prefix}.page`, {
      options: () => pages.list.map((p) => p.id),   // read at each use: follows the live list
      get: () => pages.current ?? '',
      set: (v) => { pages.go(v) },
      label: 'Page',
    }))
  }
  return () => { for (const u of off) u() }
}
