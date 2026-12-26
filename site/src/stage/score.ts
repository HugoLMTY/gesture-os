// The arithmetic of a score (beats.ts), apart from it so that it can be tested without a page.

/** Where a score starts: its first beat, or its rest beat when nothing may move. */
export const startStep = (beats: string[], rest: string, stopped: boolean) => (stopped ? Math.max(0, beats.indexOf(rest)) : 0)

/** True from `from` to `to`, both included, `to` being the last beat when left out. */
export function within(beats: string[], step: number, from: string, to?: string) {
  const first = beats.indexOf(from)
  // A scene with several scores asks for beats that the one playing does not have: -1 would read as "since the start".
  return first >= 0 && step >= first && step <= (to ? beats.indexOf(to) : beats.length - 1)
}

/** What fetches a scene declared with `defineAsyncComponent` and not yet there; nothing for any other. */
export function loading(scene: object): (() => Promise<unknown>) | undefined {
  // Vue's own marks on an async component.
  const async = scene as { __asyncLoader?: () => Promise<unknown>; __asyncResolved?: unknown }
  return async.__asyncResolved ? undefined : async.__asyncLoader
}
