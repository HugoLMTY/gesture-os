import type { StoredLayouts } from 'gesture-os/panels'
interface Req { params: { scope: string }; body: unknown }
interface Res { status(code: number): { end(): void }; json(body: unknown): void }
declare const app: { get(path: string, fn: (req: Req, res: Res) => void): void; put(path: string, fn: (req: Req, res: Res) => void): void }
declare const db: Map<string, StoredLayouts>
// ---8<---
import { isValidScope, mergeLayouts, MAX_PANELS_PER_SCOPE } from 'gesture-os/panels'

app.get('/layouts/:scope', (req, res) => {
  if (!isValidScope(req.params.scope)) return res.status(400).end()
  res.json(db.get(req.params.scope) ?? {})
})

app.put('/layouts/:scope', (req, res) => {
  if (!isValidScope(req.params.scope)) return res.status(400).end()
  const stored = db.get(req.params.scope) ?? {}
  db.set(req.params.scope, mergeLayouts(stored, req.body, { maxPanels: MAX_PANELS_PER_SCOPE }))
  res.json({ ok: true })
})
