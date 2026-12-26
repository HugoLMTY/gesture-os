import { attach, createGestures } from 'gesture-os'
import { defineDemo } from '../define'

export default defineDemo({
  height: 320,
  html: (s) => `
    <div id="board"><p>${s.t('Tap to select. Press, wait a moment without moving, then release for the menu.', 'Touchez pour sélectionner. Appuyez, attendez un instant sans bouger, puis relâchez pour le menu.')}</p></div>`,
  css: `
    #board { position: relative; height: 100%; overflow: hidden; border: 1px dashed var(--border); border-radius: 12px; touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; cursor: pointer; }
    #board p { margin: 0; padding: 8px 12px; color: var(--muted-foreground); font-size: 12px; pointer-events: none; }
    .dot { position: absolute; width: 20px; height: 20px; margin: -10px 0 0 -10px; border-radius: 50%; background: var(--primary); pointer-events: none; }
    .menu { position: absolute; padding: 10px 16px; border: 1px solid var(--border); border-radius: 12px; background: var(--card); box-shadow: 0 8px 24px #0004; pointer-events: none; }
  `,
  ambient: (s) => {
    const board = s.root.querySelector<HTMLElement>('#board')!
    const gestures = createGestures()
    attach(board, gestures)
    const put = (className: string, x: number, y: number) => {
      board.querySelector(`.${className}`)?.remove()
      const el = board.appendChild(document.createElement('span'))
      el.className = className
      const box = board.getBoundingClientRect()
      el.style.left = `${x - box.left - board.clientLeft}px`
      el.style.top = `${y - box.top - board.clientTop}px`
      return el
    }
    const select = (x: number, y: number) => {
      board.querySelector('.menu')?.remove()
      put('dot', x, y)
      s.say(`select(${Math.round(x)}, ${Math.round(y)})`)
    }
    const openMenu = (x: number, y: number) => {
      put('menu', x, y).textContent = s.t('Menu', 'Menu')
      s.say(`openMenu(${Math.round(x)}, ${Math.round(y)})`)
    }
    return { gestures, select, openMenu }
  },
})
