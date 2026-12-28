import { createLayout, type Layout } from 'gesture-os/layout'
import { defineDemo } from '../define'
import { CSS, drawMenu } from '../layout-draw'

export default defineDemo({
  height: 260,
  html: (s) => `
    <div class="host" id="host">
      <p class="hint">${s.t('This button is not part of any zone: it opens the menu from code.', 'Ce bouton n’appartient à aucune zone : il ouvre le menu depuis le code.')}</p>
      <div class="row"><button type="button" class="btn" id="open"></button></div>
    </div>
    <div id="menu" hidden></div>`,
  css: CSS,
  ambient: (s) => {
    const layout: Layout = createLayout(s.root.querySelector<HTMLElement>('#host')!, {
      version: 1,
      zones: {},
      items: {
        add: { type: 'menu', icon: 'plus', label: 'Add shape', items: ['cube', 'ball'] },
        cube: { type: 'action', label: 'Cube' },
        ball: { type: 'action', label: 'Ball' },
      },
    }, { actions: { cube: () => { s.say('cube'); return true }, ball: () => { s.say('ball'); return true } } })
    drawMenu(layout, s.root.querySelector<HTMLElement>('#menu')!)
    const button = s.root.querySelector<HTMLButtonElement>('#open')!
    // A press on this button must not count as an outside press.
    button.dataset.item = 'add'
    return { layout, button }
  },
})
