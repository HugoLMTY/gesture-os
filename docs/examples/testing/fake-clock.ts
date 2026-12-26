// ---8<---
// test/fake-clock.ts
/** A clock you move by hand, with timers that fire in order. */
export function fakeClock() {
  let now = 0
  let nextId = 0
  const timers = new Map<number, { at: number; fn: () => void }>()
  return {
    now: () => now,
    setTimer: (fn: () => void, ms: number) => { const id = ++nextId; timers.set(id, { at: now + ms, fn }); return id },
    clearTimer: (id: unknown) => { timers.delete(id as number) },
    /** Moves the clock forward by `ms`, firing every timer that falls due, in order. */
    advance(ms: number) {
      const end = now + ms
      for (;;) {
        const due = [...timers].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at)[0]
        if (!due) break
        timers.delete(due[0])
        now = Math.max(now, due[1].at)
        due[1].fn()
      }
      now = end
    },
  }
}
