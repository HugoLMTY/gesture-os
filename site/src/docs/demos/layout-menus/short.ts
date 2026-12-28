import { createLayout, type Layout } from 'gesture-os/layout'
import { defineDemo } from '../define'
import { CSS, drawMenu } from '../layout-draw'

export default defineDemo({
  height: 280,
  html: (s) => `
    <div class="host" id="wrap">
      <p class="hint">${s.t('The buttons of the side bar show the short names. Press “Add”.', 'Les boutons de la barre de côté affichent les noms courts. Appuyez sur « Add ».')}</p>
      <nav data-zone="side" id="host"></nav>
    </div>
    <div id="menu" hidden></div>`,
  css: CSS,
  ambient: (s) => {
    const host = s.root.querySelector<HTMLElement>('#host')!
    const layout: Layout = createLayout(s.root.querySelector<HTMLElement>('#wrap')!, {
      version: 1,
      zones: { side: { kind: 'rail', items: ['add', 'layers'] } },
      items: {
        add: { type: 'menu', icon: 'plus', label: 'Add shape', short: 'Add', items: ['cube', 'ball'] },
        layers: { type: 'action', icon: 'layers', label: 'Show layers', short: 'Layers' },
        cube: { type: 'action', label: 'Cube' },
        ball: { type: 'action', label: 'Ball' },
      },
    }, { actions: { cube: () => { s.say('cube'); return true }, ball: () => { s.say('ball'); return true }, layers: () => { s.say('layers'); return true } } })
    drawMenu(layout, s.root.querySelector<HTMLElement>('#menu')!)
    // The example draws its own buttons: mark “Add”, so that a press on it is not an outside press.
    new MutationObserver(() => {
      for (const button of host.children) if (button.textContent === 'Add') button.setAttribute('data-item', 'add')
    }).observe(host, { childList: true })
    return { host, layout }
  },
})
