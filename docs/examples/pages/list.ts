declare const tabs: HTMLElement
// ---8<---
import { createPages, type PageDef } from 'gesture-os/pages'

const drafts: PageDef = { id: 'drafts', name: 'Drafts', on: false }      // in `all`, not in `list`
const pages = createPages({ pages: [{ id: 'home', name: 'Home' }, { id: 'music', name: 'Music' }, drafts] })

const draw = () => tabs.replaceChildren(...pages.list.map((page) => {
  const button = document.createElement('button')
  button.textContent = page.name ?? page.id
  button.ariaCurrent = page.id === pages.current ? 'page' : null
  button.onclick = () => pages.go(page.id)
  return button
}))
pages.on('list', draw)                                  // pages added, removed, renamed, shown, hidden
pages.on('change', draw)
draw()

// always the whole list again; when the current page goes, the one now at its rank takes over
pages.setPages(pages.all.map((page) => ({ ...page, on: page.id !== 'home' })))
pages.current                                           // 'music'
