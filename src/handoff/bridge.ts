// Helpers for the screens of a bridge between two accounts (the code, as text or as a QR the app draws). No QR here.
import { normalizeBridgeCode } from '../transport/bridge.ts'

const PARAM = 'gos-bridge'

/** A link to show as a QR: `<baseUrl>#gos-bridge=<code>`. The page that opens it reads the code with `readBridgeCode(location.href)`. */
export function bridgeLink(baseUrl: string, code: string): string {
  const clean = normalizeBridgeCode(code)
  if (clean === null) throw new TypeError('bridgeLink: not a bridge code')
  return `${baseUrl.split('#')[0]}#${PARAM}=${clean}`
}

/**
 * The code in what a person typed or scanned: the code itself (any case, with spaces or dashes: `abc 234`), or a
 * link made by `bridgeLink` (the code may also sit in the query string). Null when there is none.
 */
export function readBridgeCode(urlOrText: string): string | null {
  if (typeof urlOrText !== 'string') return null
  const text = urlOrText.trim()
  const m = new RegExp(`[#?&]${PARAM}=([^&#\\s]*)`).exec(text)
  if (m) { try { return normalizeBridgeCode(decodeURIComponent(m[1])) } catch { return null } }
  return normalizeBridgeCode(text)
}
