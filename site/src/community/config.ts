/**
 * The npm keyword that puts a package on the Community page. The one place it is written in the site: it follows the
 * library's name, so change it here (and in `examples/app-template/` and `docs/community.md`) if the library is renamed.
 */
export const KEYWORD = 'gesture-os-app'

/** npm's search, as read at build time (never from the visitor's browser). */
export const SEARCH_URL = `https://registry.npmjs.org/-/v1/search?text=keywords:${KEYWORD}&size=250`

export const MAX_ENTRIES = 60
export const MAX_NAME = 214
export const MAX_DESCRIPTION = 160
export const MAX_VERSION = 32
export const MAX_PUBLISHER = 40
