// Keeps a `Space` in step with a page of kind `space` of a `Home`. No DOM. EXPERIMENTAL: see src/space/index.ts.
import type { Home } from '../home/core.ts'
import { withPage } from '../home/doc.ts'
import type { Space } from './core.ts'
import type { SpacePage } from './model.ts'

/**
 * Keeps a space in step with a page of kind `space` of a home: the page's data, the proposals, which page is shown, the
 * registry. Returns what undoes it.
 *
 * - at the call and at every `doc` of the home: `space.setPage(data of the page)`; no such page: an empty page;
 * - a `commit` of the space: `home.propose(...)` of the document with that page's `data` replaced (nothing when the page is gone);
 * - at the call and at every `view` of the home: `space.setActive(home.pages.current === pageId)`;
 * - at the call and at every `embeds` of the home: `space.setApps(home.apps)`, when it is not the registry the space has.
 *
 * Like the home, the space is controlled: whoever listens to the home's `commit` applies it with `home.setDoc`; if the host
 * refuses a proposal it calls `space.setPage(space.page)` so the rectangles kept since the drop are forgotten.
 */
export function connectSpace(space: Space, home: Home, pageId: string): () => void {
  // the data is whatever the document holds: `setPage` cleans it (nothing there is an empty page)
  const dataOf = () => home.doc.pages.find((p) => p.id === pageId)?.data as SpacePage
  const sync = () => {
    space.setPage(dataOf())
    space.setActive(home.pages.current === pageId)
    if (space.apps !== home.apps) space.setApps(home.apps)
  }
  sync()
  const offs = [
    home.on('doc', () => space.setPage(dataOf())),
    home.on('view', () => space.setActive(home.pages.current === pageId)),
    home.on('embeds', () => { if (space.apps !== home.apps) space.setApps(home.apps) }),
    space.on('commit', (e) => {
      const page = home.doc.pages.find((p) => p.id === pageId)
      if (page) home.propose(withPage(home.doc, { ...page, data: e.page }))
    }),
  ]
  return () => { for (const off of offs) off() }
}
