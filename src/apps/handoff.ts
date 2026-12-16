// A run as a handoff view, with structural types only: nothing here imports `gesture-os/handoff`, so a host registers
// `appView(apps, run)` where a `HandoffView` is expected and the two layers stay independent. No DOM.
import type { AppRun, Apps } from './core.ts'

/** What `gesture-os/handoff` asks of a view (its `HandoffView`), minus the contexts this view does not need. */
export interface AppViewLike {
  /** `app:<id>` */
  kind: string
  /** `{ app, state }`: the application's id and what its instance gives from `snapshot()` (absent when it has none). */
  serialize(): unknown
  /** Opens the application in the content, with its state (a run that already has an instance keeps its own). Never rejects. */
  hydrate(content: unknown): Promise<void>
  /** The thumbnail kept for the run (a `data:image/…` URL of at most 64 KB), else `null`. */
  preview(): string | null
  /** Closes the run (the base application of a kiosk cannot be closed). */
  close(): void
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

/** The view of a run for a handoff, or `null` when there is no such run. */
export function appView(apps: Apps<any>, run: string): AppViewLike | null {
  const find = (): AppRun | undefined => [...apps.runs(), ...apps.embeds()].find((r) => r.run === run)
  const first = find()
  if (!first) return null
  const app = first.app
  return {
    kind: `app:${app}`,
    serialize() {
      const now = find()
      // `snapshot()` covers the front runs; an embed has no state to give.
      const state = now && now.role === 'front' ? apps.snapshot().runs.find((r) => r.app === now.app)?.state : undefined
      return state === undefined ? { app } : { app, state }
    },
    async hydrate(content) {
      const id = isRecord(content) && typeof content.app === 'string' && apps.get(content.app) ? content.app : app
      const state = isRecord(content) ? content.state : undefined
      try { await apps.open(id, state === undefined ? undefined : { state }) } catch { /* the core reports it as an event */ }
    },
    preview: () => find()?.thumbnail ?? null,
    close() { void apps.close(run) },
  }
}
