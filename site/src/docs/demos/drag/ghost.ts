import { defineDemo, type DemoStage } from '../define'
import { base, card, folder, states } from './lib/style'

const hint = (t: DemoStage['t']) =>
  t(
    'Drag a card: a small chip follows the pointer. Hold it near the top or bottom edge of the list, and the list scrolls to the folders.',
    'Glissez une carte : une petite étiquette suit le pointeur. Près du bord haut ou bas de la liste, la liste défile jusqu’aux dossiers.',
  )

const chip = `.chip { display: inline-block; padding: 8px 14px; border: 1px solid var(--primary); border-radius: 999px; background: var(--card); font-size: 13px; }
  [data-gos-ghost].chip { border-radius: 999px; }`

const names = ['Rose', 'Zebra', 'Lion', 'Daisy', 'Otter', 'Tulip', 'Panda', 'Iris', 'Koala', 'Lily', 'Heron', 'Fern']

export default defineDemo({
  height: 420,
  html: (s) => `
    <div class="demo">
      <p class="hint">${hint(s.t)}</p>
      <ul id="list">
        <li data-gos-drop data-id="lessons">Lessons</li>
        ${names.map((n) => `<li data-gos-drag data-id="${n}">${n}</li>`).join('')}
        <li data-gos-drop data-id="archive">Archive</li>
      </ul>
    </div>`,
  css: `
    ${base}
    #list { flex: 1; min-height: 0; overflow-y: auto; touch-action: pan-y; }
    #list li { margin-bottom: 8px; }
    [data-gos-drag] { ${card} }
    li[data-gos-drop] { ${folder} }
    ${chip}
    ${states}
  `,
  ambient: (s) => {
    const list = s.root.querySelector<HTMLElement>('#list')!
    const move = (id: string, into: string) => {
      list.querySelector(`[data-gos-drag][data-id="${id}"]`)!.remove()
      s.say(`move(${id}, ${into})`)
    }
    return { list, move }
  },
  mastok: {
    height: 320,
    html: (s) => `<div class="demo"><p class="hint">${s.t('Drag the card onto the folder: your own chip follows the pointer.', 'Glissez la carte sur le dossier : votre propre étiquette suit le pointeur.')}</p><div data-demo-mount></div></div>`,
    ambient: (s) => ({ move: (id: string, into: string) => s.say(`move(${id}, ${into})`) }),
    css: `
      .mdrag { display: grid; gap: 40px; }
      .mdrag p { margin: 0; }
      .mdrag [data-gos-drag] { ${card} cursor: grab; }
      .mdrag [data-gos-drop] { ${folder} }
    `,
  },
})
