import { attach, attachKeys, createCommands, createGestures } from 'gesture-os'
import { defineDemo } from '../define'

export default defineDemo({
  height: 320,
  html: (s) => `
    <div id="board">${s.t('Try them here (keys after a click)', 'Essayez-les ici (touches après un clic)')}</div>
    <table><tbody id="table"></tbody></table>`,
  css: `
    #board { display: grid; place-items: center; height: 110px; margin-bottom: 12px; border: 1px dashed var(--border); border-radius: 12px; color: var(--muted-foreground); touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
    table { width: 100%; border-collapse: collapse; }
    td { padding: 8px; border-bottom: 1px solid var(--border); overflow-wrap: anywhere; }
  `,
  ambient: (s) => {
    const gestures = createGestures()
    attach(s.root.querySelector<HTMLElement>('#board')!, gestures)
    const os = createCommands({
      gestures,
      bindings: {
        menu: ['mouse:rightClick', 'key:Shift+F10'],
        undo: ['key:Mod+Z', 'touch2:tap'],
        save: ['key:Mod+S'],
      },
    })
    attachKeys(window, os)
    const run = (name: string) => () => s.say(name)
    os.command('menu', run('menu'), { label: s.t('Open the menu', 'Ouvrir le menu') })
    os.command('undo', run('undo'), { label: s.t('Undo', 'Annuler') })
    os.command('save', run('save'), { label: s.t('Save', 'Enregistrer') })
    const table = s.root.querySelector<HTMLTableElement>('table')!
    return { os, table }
  },
})
