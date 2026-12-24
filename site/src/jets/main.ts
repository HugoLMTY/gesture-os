// Drafts, next to what is in place. Not built: `npm run dev`, then `/jets.html?layout=a` (or `b`, `c`) shows the whole
// page with an hour laid out another way: a sheet of its own, under the class `jet-a` on the root element. A draft of
// a scene goes here too: load it, then write it on its person in `DAY` before the page starts.
/** Drafts of the layout of an hour: styles only, the markup of `Day.vue` stays. */
const LAYOUTS: Record<string, () => Promise<unknown>> = {
  a: () => import('./layout-a.scss'),
  b: () => import('./layout-b.scss'),
  c: () => import('./layout-c.scss'),
}

const query = new URLSearchParams(location.search)
await import('../main')
const layout = query.get('layout')
if (layout && LAYOUTS[layout]) {
  // After the page's own sheets, so that a draft wins at equal weight.
  await LAYOUTS[layout]()
  document.documentElement.classList.add(`jet-${layout}`)
}

export {}
