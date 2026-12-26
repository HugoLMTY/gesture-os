import { defineDemo } from '../define'

export default defineDemo({
  height: 320,
  html: (s) => `
    <div id="canvas"><p>${s.t('Right click, long press or tap with two fingers: the same command opens the menu.', 'Clic droit, appui long ou toucher à deux doigts : la même commande ouvre le menu.')}</p><div class="menu" hidden></div></div>`,
  css: `
    #canvas { position: relative; display: grid; place-items: center; height: 100%; overflow: hidden; border: 1px dashed var(--border); border-radius: 12px; touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
    #canvas p { margin: 0; padding: 16px; color: var(--muted-foreground); text-align: center; pointer-events: none; }
    .menu { position: absolute; padding: 10px 16px; border: 1px solid var(--border); border-radius: 12px; background: var(--card); box-shadow: 0 8px 24px #0004; pointer-events: none; }
    .menu[hidden] { display: none; }
  `,
  ambient: (s) => {
    const canvas = s.root.querySelector<HTMLElement>('#canvas')!
    const menu = canvas.querySelector<HTMLElement>('.menu')!
    const openMenu = (at?: { x: number; y: number }) => {
      const box = canvas.getBoundingClientRect()
      menu.textContent = s.t('Menu', 'Menu')
      menu.style.left = `${(at?.x ?? box.left + box.width / 2) - box.left}px`
      menu.style.top = `${(at?.y ?? box.top + box.height / 2) - box.top}px`
      menu.hidden = false
      s.say(`openMenu(${at ? `${Math.round(at.x)}, ${Math.round(at.y)}` : ''})`)
    }
    canvas.addEventListener('pointerdown', () => (menu.hidden = true))
    return { canvas, openMenu }
  },
})
