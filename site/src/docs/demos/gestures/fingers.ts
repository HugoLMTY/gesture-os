import { attach, createGestures } from 'gesture-os'
import { defineDemo } from '../define'

export default defineDemo({
  height: 360,
  html: (s) => `
    <div id="board">
      <p>${s.t('This one needs a touch screen. Tap with two fingers for a menu. Drag two fingers upwards for the switcher.', 'Il faut un écran tactile. Touchez avec deux doigts pour un menu. Glissez deux doigts vers le haut pour le sélecteur.')}</p>
      <div class="menu" hidden></div>
      <div class="switcher" hidden>openSwitcher()</div>
    </div>`,
  css: `
    #board { position: relative; height: 100%; overflow: hidden; display: grid; place-items: center; border: 1px dashed var(--border); border-radius: 12px; touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
    #board p { margin: 0; padding: 16px; color: var(--muted-foreground); text-align: center; }
    .menu, .switcher { position: absolute; border: 1px solid var(--border); border-radius: 12px; background: var(--card); box-shadow: 0 8px 24px #0004; }
    .menu { padding: 10px 16px; translate: -50% -50%; }
    .switcher { inset: auto 12px 12px; padding: 40px 16px; border-color: var(--primary); text-align: center; }
    .menu[hidden], .switcher[hidden] { display: none; }
  `,
  ambient: (s) => {
    const board = s.root.querySelector<HTMLElement>('#board')!
    const menu = board.querySelector<HTMLElement>('.menu')!
    const switcher = board.querySelector<HTMLElement>('.switcher')!
    const gestures = createGestures()
    attach(board, gestures)
    let timer: ReturnType<typeof setTimeout> | undefined
    const later = () => {
      clearTimeout(timer)
      timer = setTimeout(() => (menu.hidden = switcher.hidden = true), 2500)
    }
    const openMenu = (x: number, y: number) => {
      const box = board.getBoundingClientRect()
      menu.textContent = `openMenu(${Math.round(x)}, ${Math.round(y)})`
      menu.style.left = `${x - box.left}px`
      menu.style.top = `${y - box.top}px`
      menu.hidden = false
      s.say(menu.textContent)
      later()
    }
    const openSwitcher = () => {
      switcher.hidden = false
      s.say('openSwitcher()')
      later()
    }
    return { gestures, openMenu, openSwitcher }
  },
})
