import { attach, createGestures } from 'gesture-os'
import { defineDemo } from '../define'

export default defineDemo({
  height: 380,
  html: (s) => `
    <div id="board">${s.t('Try them here: tap, hold, drag', 'Essayez-les ici : toucher, maintenir, glisser')}</div>
    <ul id="table"></ul>`,
  css: `
    #board { display: grid; place-items: center; height: 120px; margin-bottom: 12px; border: 1px dashed var(--border); border-radius: 12px; color: var(--muted-foreground); touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
    #table { margin: 0; padding-left: 20px; line-height: 1.8; }
  `,
  ambient: (s) => {
    const gestures = createGestures()
    attach(s.root.querySelector<HTMLElement>('#board')!, gestures)
    const run = (name: string) => () => {
      s.say(name)
      return true
    }
    gestures.on('tap', run('tap: select'), { id: 'select', label: s.t('Tap: select', 'Toucher : sélectionner') })
    gestures.on('tap', run('tap: menu'), { id: 'menu', label: s.t('Right click: menu', 'Clic droit : menu'), priority: 10, when: { button: 'right' } })
    gestures.on('hold', run('hold: menu'), { id: 'menu.hold', label: s.t('Long press: menu', 'Appui long : menu') })
    gestures.on('drag', run('drag: pan'), { id: 'view.pan', label: s.t('Drag: pan the view', 'Glisser : déplacer la vue') })
    // No `id`: this one is not listed.
    gestures.on('tap', () => false)
    const table = s.root.querySelector<HTMLElement>('#table')!
    return { gestures, table }
  },
})
