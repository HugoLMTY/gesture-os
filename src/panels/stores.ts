// Persistence adapters for the panels layer. No DOM access at import time.
import { defaultLayout, pickLayout, sanitizeLayout, type PanelLayout } from './layout.ts'

export type StoreResult = 'saved' | 'offline'

export interface PanelStore {
  /** Saved layouts of a scope, as raw (unvalidated) data: the consumer sanitizes. May be async. */
  load(scope: string): Promise<Record<string, unknown>> | Record<string, unknown>
  /** Persists the changed panels (each entry complete). 'offline' = kept locally but not confirmed remotely. */
  save(scope: string, changed: Record<string, PanelLayout>): Promise<StoreResult>
  /** Optional fast path: a local copy that can be applied immediately, before `load` answers. */
  loadCached?(scope: string): Promise<Record<string, unknown>> | Record<string, unknown>
  /** Optional: told when a retried save finally got through (ids of the panels now confirmed). */
  onSynced?(fn: (scope: string, ids: string[]) => void): () => void
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

function defaultStorage(): Storage | undefined {
  try {
    return (globalThis as { localStorage?: Storage }).localStorage
  } catch {
    return undefined // access denied (privacy mode, sandboxed frame)
  }
}

export interface LocalStorageStoreOptions {
  /**
   * 'scoped' (default): `{ [scope]: { [panelId]: layout } }`.
   * 'flat': `{ [panelId]: layout }`, one scope only (the scope argument is ignored). Matches caches written before
   * scopes existed, such as Connect's 'strive.floating-menus.v1'.
   */
  layout?: 'scoped' | 'flat'
}

/** Stores the layouts under one localStorage key (see `LocalStorageStoreOptions.layout` for the shape). */
export function localStorageStore(key: string, storage?: Storage | LocalStorageStoreOptions, options?: LocalStorageStoreOptions): PanelStore {
  const isStorage = (v: unknown): v is Storage => typeof (v as { getItem?: unknown } | undefined)?.getItem === 'function'
  const store = isStorage(storage) ? storage : undefined
  const flat = (isStorage(storage) ? options : (storage ?? options))?.layout === 'flat'
  const read = (): Record<string, unknown> => {
    try {
      const parsed: unknown = JSON.parse((store ?? defaultStorage())?.getItem(key) ?? '{}')
      return isRecord(parsed) ? parsed : {}
    } catch {
      return {} // unavailable storage or invalid JSON: start from defaults
    }
  }
  return {
    load(scope) {
      const all = read()
      if (flat) return all
      const mine = Object.prototype.hasOwnProperty.call(all, scope) ? all[scope] : undefined
      return isRecord(mine) ? mine : {}
    },
    async save(scope, changed) {
      try {
        const target = store ?? defaultStorage()
        if (!target) return 'offline'
        const all = read()
        const prev = flat ? all : Object.prototype.hasOwnProperty.call(all, scope) ? all[scope] : undefined
        const next: Record<string, unknown> = { ...(isRecord(prev) ? prev : {}) }
        for (const [id, layout] of Object.entries(changed)) next[id] = pickLayout(layout)
        target.setItem(key, JSON.stringify(flat ? next : { ...all, [scope]: next }))
        return 'saved'
      } catch {
        return 'offline' // quota / private mode: not written
      }
    },
  }
}

export interface LayeredStoreOptions {
  /** Delay before an unconfirmed save is sent again. Default 10 000 ms. */
  retryMs?: number
  setTimeout?: (fn: () => void, ms: number) => unknown
  clearTimeout?: (handle: any) => void
}

/**
 * A fast local `cache` in front of an authoritative `remote`.
 * - load: the cache answers immediately (loadCached); `load` asks the remote, refreshes the cache with it, but a layout
 *   saved here and not yet confirmed by the remote wins over the remote answer. If the remote fails, the cache answers.
 * - save: written to the cache first, then sent to the remote; when the remote does not answer ('offline' or an error)
 *   the panels stay pending and are sent again every `retryMs`.
 */
export function layeredStore(cache: PanelStore, remote: PanelStore, o: LayeredStoreOptions = {}): PanelStore {
  const retryMs = o.retryMs ?? 10_000
  const setT = o.setTimeout ?? ((fn, ms) => globalThis.setTimeout(fn, ms))
  const clearT = o.clearTimeout ?? ((h) => globalThis.clearTimeout(h))
  /** scope -> id -> latest layout saved here and not yet confirmed remotely. */
  const pending = new Map<string, Map<string, PanelLayout>>()
  const listeners = new Set<(scope: string, ids: string[]) => void>()
  let timer: unknown
  let pushing: Promise<boolean> = Promise.resolve(true)

  const pushPending = (): Promise<boolean> => {
    pushing = pushing.then(async () => {
      let allSent = true
      for (const [scope, map] of [...pending]) {
        if (!map.size) {
          pending.delete(scope)
          continue
        }
        const sent = new Map(map)
        let result: StoreResult
        try {
          result = await remote.save(scope, Object.fromEntries(sent))
        } catch {
          result = 'offline'
        }
        if (result === 'saved') {
          // Only drop what was sent: a newer layout saved meanwhile stays pending.
          for (const [id, layout] of sent) if (map.get(id) === layout) map.delete(id)
          if (!map.size) pending.delete(scope)
          if (listeners.size) for (const fn of [...listeners]) fn(scope, [...sent.keys()])
        } else {
          allSent = false
        }
      }
      if (allSent && timer !== undefined) {
        clearT(timer) // everything got through (e.g. a manual save): no retry needed
        timer = undefined
      }
      if (!allSent && timer === undefined) {
        timer = setT(() => {
          timer = undefined
          void pushPending()
        }, retryMs)
      }
      return allSent
    })
    return pushing
  }

  return {
    loadCached: (scope) => cache.load(scope),
    async load(scope) {
      let local: Record<string, unknown> = {}
      try {
        local = await cache.load(scope)
      } catch {
        /* unreadable cache */
      }
      let fresh: Record<string, unknown>
      try {
        fresh = await remote.load(scope)
      } catch {
        return local // remote unreachable: the cache is the answer
      }
      const mine = pending.get(scope)
      const merged: Record<string, unknown> = { ...local }
      const toCache: Record<string, PanelLayout> = {}
      for (const [id, entry] of Object.entries(fresh ?? {})) {
        if (mine?.has(id)) continue // an unconfirmed local save is newer than the remote answer
        merged[id] = entry
        const clean = sanitizeLayout(entry)
        if (Object.keys(clean).length) toCache[id] = { ...defaultLayout(), ...clean }
      }
      for (const [id, layout] of mine ?? []) merged[id] = layout
      if (Object.keys(toCache).length) {
        try {
          await cache.save(scope, toCache)
        } catch {
          /* cache not written */
        }
      }
      return merged
    },
    async save(scope, changed) {
      try {
        await cache.save(scope, changed)
      } catch {
        /* cache not written: the remote still gets the data */
      }
      let map = pending.get(scope)
      if (!map) pending.set(scope, (map = new Map()))
      for (const [id, layout] of Object.entries(changed)) map.set(id, pickLayout(layout))
      return (await pushPending()) ? 'saved' : 'offline'
    },
    onSynced(fn) {
      listeners.add(fn)
      return () => { listeners.delete(fn) }
    },
  }
}
