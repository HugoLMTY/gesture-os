// The system commands of the applications on the commands layer: open, close, home, next, previous and the switcher.
// The application answers first (its own `ctx.command` handlers have the default priority), the system is the fallback,
// and a trigger an application `claims` is never taken here unless it is listed in `always`. No DOM, no default bindings.
import type { Apps } from './core.ts'

/** The part of `Commands` (from `createCommands()`) that is used here. */
export interface AppCommandsHost {
  command(name: string, handler: (e: any) => boolean | void, opts?: object): () => void
  choice?(name: string, def: { options: () => readonly string[]; get(): string; set(v: string): void; label?: string; priority?: number }): () => void
}
export interface AppCommandsOptions {
  /** Default `app`. */
  prefix?: string
  /** Priority of the commands, below an application's own handlers (default `-100`). */
  priority?: number
  /** Triggers the system commands take even when the application in front claims them (a reserved exit, say). */
  always?: readonly string[]
  /** Also register the choice `<prefix>.front`: `home` and the registered applications. Default false. */
  choice?: boolean
}

/**
 * Registers `<prefix>.open` (argument `id`), `<prefix>.close` (argument `run`, default the front one), `<prefix>.home`,
 * `<prefix>.next` and `<prefix>.prev` (among the running front applications, in the order they were registered, wrapping),
 * `<prefix>.switcher` (a toggle; argument `on` to say which way) and, with `choice`, the choice `<prefix>.front`.
 *
 * A command is not taken (`false`, the next candidate is tried) when its trigger is claimed by the application in front
 * (`apps.claimed`) and is not in `always`; the `run` trigger (`os.run`, a button) is never claimed. A request the core
 * refuses (unknown id, the kiosk base, a screen with no switcher) is not taken either. Returns the undo of everything.
 */
export function appCommands(apps: Apps<any>, commands: AppCommandsHost, { prefix = 'app', priority = -100, always = [], choice = false }: AppCommandsOptions = {}): () => void {
  // What the core refused during a call: its answers are promises, its refusals are events sent at once.
  let refusals: string[] | null = null
  const offRefused = apps.on('refused', (e) => { refusals?.push(e.what) })
  const refused = (what: string, fn: () => void): boolean => {
    const mine: string[] = []
    const outer = refusals
    refusals = mine
    try { fn() } finally { refusals = outer }
    return mine.includes(what)
  }

  const blocked = (e: any): boolean => {
    const trigger = e?.trigger
    return typeof trigger === 'string' && trigger !== 'run' && apps.claimed(trigger) && !always.includes(trigger)
  }
  const cmd = (name: string, label: string, handler: (e: any) => boolean) =>
    commands.command(`${prefix}.${name}`, (e) => (blocked(e) ? false : handler(e)), { label, priority })

  /** The running applications in registration order. */
  const running = (): string[] => {
    const on = new Set(apps.runs().map((r) => r.run))
    return apps.list().map((d) => d.id).filter((id) => on.has(id))
  }
  const step = (by: 1 | -1): boolean => {
    const list = running()
    const front = apps.front()
    if (list.length === 0 || (front !== null && list.length < 2)) return false
    const at = front === null ? -1 : list.indexOf(front)
    const id = at < 0 ? (by === 1 ? list[0] : list[list.length - 1]) : list[(at + by + list.length) % list.length]
    if (!id || id === front) return false
    return !refused('open', () => { void apps.open(id) })
  }

  const off: (() => void)[] = [
    offRefused,
    cmd('open', 'Open an application', (e) => {
      const id = e?.args?.id
      return typeof id === 'string' && !refused('open', () => { void apps.open(id) })
    }),
    cmd('close', 'Close an application', (e) => {
      const run = e?.args?.run
      if (run !== undefined && typeof run !== 'string') return false
      return !refused('close', () => { void apps.close(run) })
    }),
    cmd('home', 'Home', () => apps.home()),
    cmd('next', 'Next application', () => step(1)),
    cmd('prev', 'Previous application', () => step(-1)),
    cmd('switcher', 'Application switcher', (e) => {
      const on = e?.args?.on
      return apps.setSwitcher(typeof on === 'boolean' ? on : !apps.switcher)
    }),
  ]
  if (choice && typeof commands.choice === 'function') {
    off.push(commands.choice(`${prefix}.front`, {
      options: () => ['home', ...apps.list().map((d) => d.id)],   // read at each use: follows the registry
      get: () => apps.front() ?? 'home',
      set: (v) => { if (v === 'home') apps.home(); else void apps.open(v) },
      label: 'Application',
      priority,
    }))
  }
  return () => { for (const u of off.splice(0)) u() }
}
