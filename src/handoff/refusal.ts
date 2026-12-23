// A refusal a `hydrate` foresees ("too many here", "not wanted"): the core nacks it like any failure, but it is not an
// error of the screen that refuses, so it is not logged there. Internal: not exported by the entry. Marked with a
// registered symbol rather than a class, so that two copies of the library still understand each other.
const REFUSAL = Symbol.for('gesture-os.handoff.refusal')

export const refusal = (message: string): Error => Object.assign(new Error(message), { [REFUSAL]: true })
export const isRefusal = (err: unknown): boolean => typeof err === 'object' && err !== null && (err as { [REFUSAL]?: unknown })[REFUSAL] === true
