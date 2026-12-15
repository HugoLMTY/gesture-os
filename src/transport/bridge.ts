// What the two ends of a bridge agree on about a code: the relay makes it, the app's screens read it. Pure; no Node API.

/** No 0/O/1/I/L: a code read aloud or typed from a screen is not mistaken. 31 characters. */
export const BRIDGE_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
export const BRIDGE_CODE_LENGTH = 6

/** The canonical form of what a person typed (upper case, no spaces or dashes), or null when it cannot be a code. */
export function normalizeBridgeCode(text: unknown): string | null {
  if (typeof text !== 'string' || text.length > 64) return null
  const code = text.toUpperCase().replace(/[\s-]+/g, '')
  if (code.length !== BRIDGE_CODE_LENGTH) return null
  for (const ch of code) if (!BRIDGE_CODE_ALPHABET.includes(ch)) return null
  return code
}
