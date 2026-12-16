// A run as a handoff view, with structural types only: nothing here imports `gesture-os/handoff`, so a host registers
// `appView(apps, run)` where a `HandoffView` is expected and the two layers stay independent. No DOM.
import type { AppRun, Apps } from './core.ts'

/** What `gesture-os/handoff` asks of a view (its `HandoffView`), minus the contexts this view does not need. */
export interface AppViewLike {
  /** `app:<id>` */
  kind: string
  /** `{ app, state }`: the application's id and what its instance gives from `snapshot()` (absent when it has none). */
  serialize(): unknown
  /** Opens the application with the state of the content (a run that already has an instance keeps its own). Never rejects. */
  hydrate(content: unknown): Promise<void>
  /** The thumbnail kept for the run (a `data:image/…` URL of at most 64 KB), else `null`. */
  preview(): string | null
  /** Closes the run (the base application of a kiosk cannot be closed). */
  close(): void
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

/**
 * The view of a front application or of an embed for a handoff. `run` is a run (`<id>` in front, `<id>@<key>` for an
 * embed) or the id of a registered application that is not running: a screen registers that one to receive the
 * application (`hydrate` opens it). `null` when it is neither.
 */
export function appView(apps: Apps<any>, run: string): AppViewLike | null {
  const find = (): AppRun | undefined => [...apps.runs(), ...apps.embeds()].find((r) => r.run === run)
  const app = find()?.app ?? (apps.get(run) ? run : null)
  if (app === null) return null
  return {
    kind: `app:${app}`,
    serialize() {
      const now = find()
      // `snapshot()` covers the front runs; an embed has no state to give.
      const state = now && now.role === 'front' ? apps.snapshot().runs.find((r) => r.app === now.app)?.state : undefined
      return state === undefined ? { app } : { app, state }
    },
    async hydrate(content) {
      // The kind already says which application: the `app` of the content is not read.
      const state = isRecord(content) ? content.state : undefined
      try { await apps.open(app, state === undefined ? undefined : { state }) } catch { /* the core reports it as an event */ }
    },
    preview: () => find()?.thumbnail ?? null,
    close() { if (find()) void apps.close(run) },
  }
}
