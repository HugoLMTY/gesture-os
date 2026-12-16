// The home screen as commands: the page commands of its Pages, plus one that shows the home (no application in front).
import { pageCommands, type PageCommandsHost } from '../pages/commands.ts'
import type { Home } from './core.ts'

export interface HomeCommandsOptions {
  /** Default `home`. */
  prefix?: string
  /** Also register the choice `<prefix>.page`. Default false. */
  choice?: boolean
}

/** Registers `<prefix>.next`, `<prefix>.prev`, `<prefix>.go` (argument `id`) through `pageCommands`, and `<prefix>.show`,
 *  which brings the home back (`apps.home()`; not taken without a registry or with nothing to close). Returns the undo of everything. */
export function homeCommands(home: Home, commands: PageCommandsHost, { prefix = 'home', choice = false }: HomeCommandsOptions = {}): () => void {
  const offPages = pageCommands(home.pages, commands, { prefix, choice })
  const offShow = commands.command(`${prefix}.show`, () => home.apps?.home() ?? false, { label: 'Show the home screen' })
  return () => { offPages(); offShow() }
}
