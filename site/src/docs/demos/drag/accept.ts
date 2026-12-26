import { defineDemo } from '../define'
import { base, card, folder, states } from './lib/style'

const hint = (t: (en: string, fr: string) => string) =>
  t(
    'Drag a card or the folder “Lessons”. A place that refuses is greyed out, and dropping there says why. The example keeps the move in its own data: the page is not redrawn.',
    'Glissez une carte ou le dossier « Lessons ». Un endroit qui refuse est grisé, et y lâcher dit pourquoi. L’exemple garde le déplacement dans ses données : la page n’est pas redessinée.',
  )

export default defineDemo({
  height: 440,
  html: (s) => `
    <div class="demo">
      <p class="hint">${hint(s.t)}</p>
      <ul id="library" data-gos-drop data-id="root">
        <li data-gos-drop data-id="lessons">
          <div data-gos-drag data-id="lessons">Lessons</div>
          <ul><li data-gos-drag data-id="rose">Rose</li></ul>
        </li>
        <li data-gos-drop data-id="misc">Misc</li>
      </ul>
    </div>`,
  css: `
    ${base}
    #library { display: grid; gap: 8px; }
    li[data-gos-drop] { ${folder} display: grid; gap: 8px; }
    [data-gos-drag] { ${card} }
    ${states}
  `,
  ambient: (s) => ({ say: s.say }),
  mastok: {
    inherit: true,
    height: 520,
    html: (s) => `<div class="demo"><p class="hint">${hint(s.t)}</p><div data-demo-mount></div></div>`,
    css: `
      .mdrag { display: grid; gap: 8px; }
      .mdrag li { ${card} margin-bottom: 8px; cursor: grab; }
      .mdrag div[data-gos-drop] { ${folder} }
    `,
  },
})
