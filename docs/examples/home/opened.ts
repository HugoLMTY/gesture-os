import type { Home } from 'gesture-os/home'
declare const home: Home
declare const host: HTMLElement
// ---8<---
import { createHomeStage } from 'gesture-os/home'

const stage = createHomeStage(host, home)                    // it marks the opened tile with data-gos-opened

host.addEventListener('contextmenu', (e) => {
  const tile = (e.target as Element).closest('[data-gos-home-tile]')
  const page = home.pages.current
  if (!tile || !page) return
  e.preventDefault()
  home.openTile(page, tile.getAttribute('data-gos-home-tile')!)   // false: refused
})
host.addEventListener('pointerdown', () => home.touchTile())      // in use: the idle close starts again
addEventListener('keydown', (e) => { if (e.key === 'Escape') home.closeTile() })

home.on('opened', ({ opened, previous, why }) => {
  if (previous) stage.tileEl(previous.page, previous.tile.id)?.replaceChildren(previous.tile.ref)
  if (opened) stage.tileEl(opened.page, opened.tile.id)?.replaceChildren(`${opened.tile.ref}: details`)
  else console.log('closed because', why)
})
