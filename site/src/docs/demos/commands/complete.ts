import { Grid3x3, Redo2, Undo2 } from '@lucide/vue'
import { provideMLayoutIcons } from 'mastok/layout'
import { defineDemo } from '../define'

type Entry = { zoom: [number, number] }

export default defineDemo({
  height: 440,
  html: (s) => `
    <p class="hint">${s.t('Drag turns the square, right click or long press opens the menu, Alt + drag up or down zooms. With a keyboard: + and -, G, Ctrl + Z (⌘ Z).', 'Glisser tourne le carré, clic droit ou appui long ouvre le menu, Alt + glisser vers le haut ou le bas zoome. Au clavier : + et -, G, Ctrl + Z (⌘ Z).')}</p>
    <div class="bar"><button type="button" data-command="undo">${s.t('Undo', 'Annuler')}</button><button type="button" data-command="redo">${s.t('Redo', 'Rétablir')}</button><button type="button" data-command="grid">${s.t('Grid', 'Grille')}</button></div>
    <div id="canvas"><div class="square"></div><div class="menu" hidden></div></div>`,
  css: `
    #demo { display: flex; flex-direction: column; gap: 8px; }
    .hint { margin: 0; color: var(--muted-foreground); font-size: 12px; }
    button { min-height: 44px; padding: 0 16px; border: 1px solid var(--border); border-radius: 10px; background: var(--card); color: var(--foreground); cursor: pointer; }
    .bar { display: flex; gap: 8px; }
    #canvas { position: relative; flex: 1; min-height: 0; display: grid; place-items: center; overflow: hidden; border: 1px dashed var(--border); border-radius: 12px; touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
    #canvas[data-grid] { background: linear-gradient(var(--border) 1px, transparent 1px) 0 0 / 24px 24px, linear-gradient(90deg, var(--border) 1px, transparent 1px) 0 0 / 24px 24px; }
    .square { width: 72px; height: 72px; border: 3px solid var(--primary); border-radius: 8px; background: var(--card); }
    .menu { position: absolute; padding: 10px 16px; border: 1px solid var(--border); border-radius: 12px; background: var(--card); box-shadow: 0 8px 24px #0004; pointer-events: none; }
    .menu[hidden] { display: none; }
  `,
  ambient: (s) => {
    const canvas = s.root.querySelector<HTMLElement>('#canvas')!
    const square = canvas.querySelector<HTMLElement>('.square')!
    const menu = canvas.querySelector<HTMLElement>('.menu')!
    const appFile = {}
    let angle = 0
    let turned = 0
    const view = {
      zoom: 1,
      grid: false,
      orbit(dx: number, _dy: number) {
        turned = dx
        view.redraw()
      },
      redraw() {
        square.style.transform = `scale(${view.zoom}) rotate(${angle + turned}deg)`
        canvas.toggleAttribute('data-grid', view.grid)
      },
    }
    for (const type of ['pointerup', 'pointercancel'] as const) {
      addEventListener(type, () => {
        angle += turned
        turned = 0
      })
    }
    const done: Entry[] = []
    const undone: Entry[] = []
    const apply = (zoom: number) => {
      view.zoom = zoom
      view.redraw()
    }
    const history2 = {
      push(entry: unknown) {
        done.push(entry as Entry)
        undone.length = 0
        s.say(`history.push(zoom ${(entry as Entry).zoom.map((z) => z.toFixed(2)).join(' → ')})`)
      },
      undo() {
        const entry = done.pop()
        if (!entry) return s.say(s.t('Nothing to undo: zoom first', 'Rien à annuler : zoomez d’abord'))
        undone.push(entry)
        apply(entry.zoom[0])
        s.say('history.undo()')
      },
      redo() {
        const entry = undone.pop()
        if (!entry) return s.say(s.t('Nothing to redo', 'Rien à rétablir'))
        done.push(entry)
        apply(entry.zoom[1])
        s.say('history.redo()')
      },
    }
    const openMenu = (at?: { x: number; y: number }) => {
      const box = canvas.getBoundingClientRect()
      menu.textContent = s.t('Menu', 'Menu')
      menu.style.left = `${(at?.x ?? box.left + box.width / 2) - box.left}px`
      menu.style.top = `${(at?.y ?? box.top + box.height / 2) - box.top}px`
      menu.hidden = false
      s.say('openMenu()')
    }
    canvas.addEventListener('pointerdown', () => (menu.hidden = true))
    return { canvas, appFile, view, history2, openMenu }
  },
  ready: (stage) => {
    // The saved settings are restored by the example before anything draws them.
    const canvas = stage.root.querySelector<HTMLElement>('#canvas')!
    const saved = JSON.parse(localStorage.getItem('view') ?? 'null') as { toggles?: { grid?: boolean } } | null
    canvas.toggleAttribute('data-grid', saved?.toggles?.grid === true)
  },
  mastok: {
    height: 440,
    html: '<p class="overlay"></p><p class="saved"></p><div data-demo-mount></div>',
    css: `
      #demo { padding: 0; display: block; overflow: hidden; }
      .overlay, .saved { position: absolute; z-index: 1; left: 16px; right: 16px; margin: 0; color: var(--muted-foreground); font-size: 12px; pointer-events: none; }
      .overlay { top: 12px; }
      .saved { top: 84px; font-family: 'IBM Plex Mono', ui-monospace, monospace; }
    `,
    ambient: (s) => {
      s.root.querySelector('.overlay')!.textContent = s.t(
        'Right click or long press opens the menu. Tap Grid, or click here and press G, + or -. On this page the view itself is a stand-in: below is what the example saves of it.',
        'Clic droit ou appui long ouvre le menu. Touchez Grid, ou cliquez ici puis tapez G, + ou -. Sur cette page la vue est factice : dessous, ce que l’exemple en sauvegarde.',
      )
      return {}
    },
    ready: (stage) => {
      const line = stage.root.querySelector('.saved')!
      const show = () => (line.textContent = `localStorage view: ${localStorage.getItem('view') ?? '—'}`)
      show()
      setInterval(show, 200)
    },
    app: (app) => {
      app.mixin({
        beforeCreate() {
          provideMLayoutIcons((name) => ({ 'undo-2': Undo2, 'redo-2': Redo2, 'grid-3x3': Grid3x3 })[name])
        },
      })
    },
  },
})
