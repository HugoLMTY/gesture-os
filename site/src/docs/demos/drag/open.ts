import { defineDemo, type DemoStage } from '../define'
import { base, card, folder, states } from './lib/style'

const hint = (t: DemoStage['t']) =>
  t(
    'Drag “zebra” and stay over the closed folder “lessons”: it opens, and you can drop into it.',
    'Glissez « zebra » et restez sur le dossier fermé « lessons » : il s’ouvre, et vous pouvez y lâcher la carte.',
  )

export default defineDemo({
  height: 400,
  html: (s) => `
    <div class="demo">
      <p class="hint">${hint(s.t)}</p>
      <ul id="library">
        <li data-gos-drop data-id="lessons">lessons<ul><li data-gos-drag data-id="rose">rose</li></ul></li>
        <li data-gos-drop data-id="misc" data-open>misc<ul><li data-gos-drag data-id="zebra">zebra</li></ul></li>
      </ul>
    </div>`,
  css: `
    ${base}
    #library { display: grid; gap: 8px; }
    li[data-gos-drop] { ${folder} }
    li[data-gos-drop] ul { display: grid; gap: 8px; margin-top: 8px; padding: 0; border: 0; }
    #library li[data-gos-drop]:not([data-open]) > ul { display: none; }
    [data-gos-drag] { ${card} }
    ${states}
  `,
  ambient: (s) => {
    const move = (id: string, into: string) => {
      s.root.querySelector(`li[data-gos-drop][data-id="${into}"] > ul`)!.append(s.root.querySelector(`[data-gos-drag][data-id="${id}"]`)!)
      s.say(`move(${id}, ${into})`)
    }
    return { move }
  },
  mastok: {
    html: (s) => `<div class="demo"><p class="hint">${hint(s.t)}</p><div data-demo-mount></div></div>`,
    ambient: (s) => ({ move: (id: string, into: string) => s.say(`move(${id}, ${into})`) }),
    css: `
      .mdrag > ul { display: grid; gap: 8px; }
      .mdrag li[data-gos-drop] { ${folder} }
      .mdrag li[data-gos-drop] ul { margin-top: 8px; padding: 0; border: 0; }
      .mdrag li[data-gos-drag] { ${card} cursor: grab; }
    `,
  },
})
