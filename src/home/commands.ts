// The home screen as commands: the page commands of its Pages, plus one that shows the home (no application in front).
import { pageCommands, type PageCommandsHost } from '../pages/commands.ts'
import type { Home } from './core.ts'

export interface HomeCommandsOptions {
  /** Default `home`. */
  prefix?: string
  /** Also register the choice `<prefix>.page`. Default false. */
  choice?: boolean
}

/** Registers `<prefix>.next`, `<prefix>.prev`, `<prefix>.go` (argument `id`) through `pageCommands`, `<prefix>.show`,
 *  which brings the home back (`apps.home()`; not taken without a registry or with nothing to close), and `<prefix>.tile.close`,
 *  which closes the opened tile (not taken when none is). Returns the undo of everything. */
export function homeCommands(home: Home, commands: PageCommandsHost, { prefix = 'home', choice = false }: HomeCommandsOptions = {}): () => void {
  const offPages = pageCommands(home.pages, commands, { prefix, choice })
  const offShow = commands.command(`${prefix}.show`, () => home.apps?.home() ?? false, { label: 'Show the home screen' })
  const offTile = commands.command(`${prefix}.tile.close`, () => home.closeTile(), { label: 'Close the opened tile' })
  return () => { offPages(); offShow(); offTile() }
}
