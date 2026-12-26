declare const widget: HTMLElement
declare function logIdle(page: string, ms: number): void
// ---8<---
import { createPages } from 'gesture-os/pages'

const pages = createPages({
  pages: [{ id: 'home' }, { id: 'music' }],
  config: { idleMs: 60_000, idlePage: 'home' },         // back to 'home' after a minute without activity
})

// go, next, prev, a new list, a drag and a press the pager sees all count; report the rest yourself
widget.addEventListener('pointerdown', () => pages.touch())

pages.on('idle', ({ page, idleFor }) => logIdle(page, idleFor))   // after its `change`
