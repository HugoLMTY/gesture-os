declare const host: HTMLElement
// ---8<---
import { createHome, createHomeStage, movedTile, type HomeKind, type HomeRules } from 'gesture-os/home'

const itemsOf = (data: unknown): string[] => {
  const items = (data as { items?: unknown } | null | undefined)?.items
  return Array.isArray(items) ? items.filter((i): i is string => typeof i === 'string') : []
}

const list: HomeKind = {
  sanitize: (data) => ({ items: itemsOf(data) }),            // run on every document read
  take: (data, id) => itemsOf(data).includes(id)             // an item leaves the page: the tile that stands for it
    ? { data: { items: itemsOf(data).filter((i) => i !== id) }, tile: { id, type: 'widget', ref: id, col: 0, row: 0, width: 1, height: 1 } }
    : null,
  put: (data, tile) => ({ items: [...itemsOf(data), tile.ref] }),   // a tile arrives on the page
}

const rules: HomeRules = { limits: { columns: 4, rows: 6 }, kinds: { list } }
const home = createHome({
  rules,
  doc: [
    { id: 'todo', kind: 'list', data: { items: ['milk', 'bread'] } },
    { id: 'main', kind: 'grid', tiles: [] },
  ],
})

createHomeStage(host, home, {
  page(el, page) {                                           // fills a page of a declared type, again when `data` changes
    el.textContent = itemsOf(page.data).join(', ')
  },
})
home.on('commit', ({ doc }) => home.setDoc(doc))

home.propose(movedTile(home.doc, 'todo', 'milk', 'main', false, rules))   // 'milk' is now a tile of 'main'
