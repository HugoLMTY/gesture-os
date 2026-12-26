declare const db: { read(user: string): Promise<unknown>; write(user: string, doc: unknown): Promise<void> }
declare function broadcast(user: string, doc: unknown): void
// ---8<---
import { sameHome, sanitizeHome, type HomeRules } from 'gesture-os/home'

export const rules: HomeRules = { limits: { columns: 4, rows: 6 }, uniqueRef: true }   // share this with the page

export async function save(user: string, body: string): Promise<boolean> {
  let raw: unknown
  try {
    raw = JSON.parse(body)
  } catch {
    return false
  }
  const next = sanitizeHome(raw, rules)                      // never throws; no DOM needed
  if (!sameHome(next, sanitizeHome(await db.read(user), rules))) {
    await db.write(user, next)
    broadcast(user, next)                                    // every screen calls home.setDoc
  }
  return true
}
