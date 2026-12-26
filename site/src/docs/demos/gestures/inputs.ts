import { attach, createGestures } from 'gesture-os'
import { defineDemo } from '../define'

export default defineDemo({
  height: 360,
  html: (s) => `
    <p class="hint">${s.t('Right click: a menu. Mouse or pen drag: a selection rectangle (Shift adds). Finger drag: the board scrolls.', 'Clic droit : un menu. Glisser à la souris ou au stylet : un rectangle de sélection (Maj ajoute). Glisser au doigt : le plateau défile.')}</p>
    <div id="board"><div id="world"></div><div class="band" hidden></div><div class="menu" hidden></div></div>`,
  css: `
    #demo { display: flex; flex-direction: column; gap: 8px; }
    .hint { margin: 0; color: var(--muted-foreground); font-size: 12px; }
    #board { position: relative; flex: 1; min-height: 0; overflow: hidden; border: 1px dashed var(--border); border-radius: 12px; touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
    #world { position: absolute; inset: 0; }
    #world span { position: absolute; display: grid; place-items: center; width: 56px; height: 44px; border: 2px solid var(--border); border-radius: 10px; background: var(--card); }
    .band { position: absolute; border: 1px solid var(--primary); background: color-mix(in srgb, var(--primary) 14%, transparent); pointer-events: none; }
    .menu { position: absolute; padding: 10px 16px; border: 1px solid var(--border); border-radius: 12px; background: var(--card); box-shadow: 0 8px 24px #0004; pointer-events: none; }
    .band[hidden], .menu[hidden] { display: none; }
  `,
  ambient: (s) => {
    const board = s.root.querySelector<HTMLElement>('#board')!
    const world = board.querySelector<HTMLElement>('#world')!
    const band = board.querySelector<HTMLElement>('.band')!
    const menu = board.querySelector<HTMLElement>('.menu')!
    for (let i = 0; i < 20; i++) {
      const tile = world.appendChild(document.createElement('span'))
      tile.textContent = String(i + 1)
      tile.style.left = `${16 + (i % 4) * 84}px`
      tile.style.top = `${16 + Math.floor(i / 4) * 68}px`
    }
    const gestures = createGestures()
    attach(board, gestures)
    const local = (x: number, y: number) => {
      const box = board.getBoundingClientRect()
      return { x: x - box.left - board.clientLeft, y: y - box.top - board.clientTop }
    }
    let scrolled = { x: 0, y: 0 }
    let shown = scrolled
    const openMenu = (x: number, y: number) => {
      const at = local(x, y)
      menu.textContent = s.t('Menu', 'Menu')
      menu.style.left = `${at.x}px`
      menu.style.top = `${at.y}px`
      menu.hidden = false
      s.say(`openMenu(${Math.round(x)}, ${Math.round(y)})`)
    }
    const selectBox = (x0: number, y0: number, x: number, y: number, add: boolean) => {
      const a = local(x0, y0)
      const b = local(x, y)
      band.hidden = false
      Object.assign(band.style, { left: `${Math.min(a.x, b.x)}px`, top: `${Math.min(a.y, b.y)}px`, width: `${Math.abs(b.x - a.x)}px`, height: `${Math.abs(b.y - a.y)}px` })
      s.say(`selectBox(…, add: ${add})`)
    }
    const scrollBoard = (dx: number, dy: number) => {
      shown = { x: scrolled.x + dx, y: scrolled.y + dy }
      world.style.translate = `${shown.x}px ${shown.y}px`
      s.say(`scrollBoard(${Math.round(dx)}, ${Math.round(dy)})`)
    }
    addEventListener('pointerdown', () => (menu.hidden = true), true)
    for (const type of ['pointerup', 'pointercancel'] as const) {
      addEventListener(type, () => {
        band.hidden = true
        scrolled = shown
      })
    }
    return { gestures, openMenu, selectBox, scrollBoard }
  },
})
