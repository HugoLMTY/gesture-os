import { defineDemo } from '../define'

export default defineDemo({
  height: 340,
  html: (s) => `
    <p class="hint">${s.t('Press the pill and drag it out of the tray. It leaves the page at the press, yet the tray keeps receiving the pointer, anywhere on the screen.', 'Appuyez sur la pastille et sortez-la du plateau. Elle quitte la page à l’appui, mais le plateau continue de recevoir le pointeur, partout à l’écran.')}</p>
    <div id="tray"><span id="pill">${s.t('Pill', 'Pastille')}</span></div>
    <div class="ghost" hidden></div>`,
  css: `
    .hint { margin: 0 0 8px; color: var(--muted-foreground); font-size: 12px; }
    #tray { display: flex; align-items: center; justify-content: center; height: 72px; border: 1px dashed var(--border); border-radius: 12px; touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
    #pill, .ghost, .dropped { display: inline-grid; place-items: center; min-width: 96px; height: 44px; padding: 0 16px; border-radius: 999px; background: var(--primary); color: var(--primary-foreground); }
    #pill { cursor: grab; }
    .ghost, .dropped { position: fixed; z-index: 2; translate: -50% -50%; pointer-events: none; }
    .ghost[hidden] { display: none; }
  `,
  ambient: (s) => {
    const tray = s.root.querySelector<HTMLElement>('#tray')!
    const pill = s.root.querySelector<HTMLElement>('#pill')!
    const ghost = s.root.querySelector<HTMLElement>('.ghost')!
    ghost.textContent = pill.textContent
    const follow = (x: number, y: number) => {
      ghost.hidden = false
      ghost.style.left = `${x}px`
      ghost.style.top = `${y}px`
    }
    const drop = (x: number, y: number) => {
      ghost.hidden = true
      s.root.querySelector('.dropped')?.remove()
      const left = s.root.appendChild(document.createElement('span'))
      left.className = 'dropped'
      left.textContent = pill.textContent
      left.style.left = `${x}px`
      left.style.top = `${y}px`
      tray.append(pill)                         // back for another go
      s.say(`drop(${Math.round(x)}, ${Math.round(y)})`)
    }
    return { tray, pill, follow, drop }
  },
})
