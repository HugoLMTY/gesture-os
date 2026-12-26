import type { Apps } from 'gesture-os/apps'
declare const apps: Apps
declare const viewport: HTMLElement
declare const track: HTMLElement                        // inside `viewport`: one child per page, in order
declare const dots: HTMLElement
declare const settings: unknown                         // the app's JSON config
declare function renderPage(id: string): HTMLElement
// ---8<---
import { attachKeys, createCommands } from 'gesture-os'
import { attachPager, createPages, pageCommands, resolvePagesConfig, type PageDef } from 'gesture-os/pages'

const LIST: PageDef[] = [{ id: 'home', name: 'Home' }, { id: 'music', name: 'Music' }, { id: 'photos', name: 'Photos' }]
const pages = createPages({ pages: LIST, config: resolvePagesConfig(settings), apps })
const cleanup: (() => void)[] = [attachPager(viewport, pages, { grab: '[data-pages-grab]' })]

// only on a list change: a canvas or a video in a page is not rebuilt at every move
const build = () => {
  track.replaceChildren(...pages.list.map((p) => renderPage(p.id)))
  dots.replaceChildren(...pages.list.map((p) => {
    const dot = document.createElement('button')
    dot.textContent = p.name ?? p.id
    dot.onclick = () => pages.go(p.id)
    return dot
  }))
}
const move = () => {
  track.style.transform = `translateX(${-(pages.index + pages.drag.offset) * 100}%)`
  track.style.transition = pages.drag.active ? 'none' : 'transform 300ms'
  ;Array.from(dots.children).forEach((dot, i) => dot.toggleAttribute('data-current', i === pages.index))
  ;Array.from(track.children).forEach((page, i) => page.toggleAttribute('inert', i !== pages.index))
}

build()
const saved = localStorage.getItem('pages')
if (saved) pages.restore(JSON.parse(saved))
move()

pages.on('list', () => { build(); move() })
pages.on('drag', move)
pages.on('change', () => {
  move()
  localStorage.setItem('pages', JSON.stringify(pages.snapshot()))
})

const os = createCommands({ bindings: { 'pages.next': ['key:ArrowRight'], 'pages.prev': ['key:ArrowLeft'] } })
cleanup.push(pageCommands(pages, os), attachKeys(window, os))

export function stop() {
  for (const off of cleanup) off()
  pages.destroy()
}
