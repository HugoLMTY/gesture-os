import { defineDemo } from '../define'

export default defineDemo({
  height: 240,
  html: (s) => `
    <div class="lamp">${s.t('Lamp', 'Lampe')}</div>
    <div class="cursor"></div>
    <p class="hint">${s.t('No mouse needed: the code moves a cursor of its own to (120, 80), presses and releases. The lamp it taps lights up. Reset runs it again.', 'Aucune souris : le code place son propre curseur en (120, 80), appuie et relâche. La lampe touchée s’allume. Réinitialiser le relance.')}</p>`,
  css: `
    .lamp { position: fixed; left: 70px; top: 58px; display: grid; place-items: center; width: 100px; height: 44px; border: 2px solid var(--border); border-radius: 12px; background: var(--card); }
    .lamp[data-on] { border-color: var(--primary); background: var(--primary); color: var(--primary-foreground); }
    .cursor { position: fixed; left: 120px; top: 80px; width: 14px; height: 14px; margin: -7px 0 0 -7px; border: 2px solid var(--foreground); border-radius: 50%; }
    .hint { position: absolute; left: 16px; right: 16px; top: 130px; margin: 0; color: var(--muted-foreground); font-size: 12px; }
  `,
  ambient: (s) => {
    const lamp = s.root.querySelector<HTMLElement>('.lamp')!
    const objectAt = (x: number, y: number) => {
      const box = lamp.getBoundingClientRect()
      return x >= box.left && x <= box.right && y >= box.top && y <= box.bottom ? 'lamp' : null
    }
    const use = (id: unknown) => {
      lamp.toggleAttribute('data-on', true)
      s.say(`use(${JSON.stringify(id)})`)
    }
    return { objectAt, use }
  },
})
