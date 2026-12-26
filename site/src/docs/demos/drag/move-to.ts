import { defineDemo, type DemoStage } from '../define'
import { base, card, folder, states } from './lib/style'

const hint = (t: DemoStage['t']) =>
  t(
    'Drag a card onto a folder, or press “Move to…”: the folder it is already in is refused both ways.',
    'Glissez une carte sur un dossier, ou appuyez sur « Move to… » : le dossier où elle est déjà est refusé des deux façons.',
  )

const folders = [
  { id: 'root', name: 'Library' },
  { id: 'lessons', name: 'Lessons' },
]

export default defineDemo({
  height: 420,
  html: (s) => `
    <div class="demo">
      <p class="hint">${hint(s.t)}</p>
      <ul id="library">
        <li data-gos-drop data-id="root">Library<ul>
          <li data-gos-drag data-id="rose">Rose <button type="button" data-move>Move to…</button></li>
          <li data-gos-drag data-id="zebra">Zebra <button type="button" data-move>Move to…</button></li>
        </ul></li>
        <li data-gos-drop data-id="lessons">Lessons<ul></ul></li>
      </ul>
    </div>`,
  css: `
    ${base}
    #library { display: grid; gap: 8px; }
    li[data-gos-drop] { ${folder} }
    li[data-gos-drop] ul { display: grid; gap: 8px; margin-top: 8px; padding: 0; border: 0; }
    [data-gos-drag] { ${card} }
    ${states}
  `,
  ambient: (s) => {
    const list = (id: string) => s.root.querySelector(`li[data-gos-drop][data-id="${id}"] > ul`)!
    const canMove = (id: string, into: string) => !list(into).querySelector(`[data-id="${id}"]`)
    const move = (id: string, into: string) => {
      list(into).append(s.root.querySelector(`[data-gos-drag][data-id="${id}"]`)!)
      s.say(`move(${id}, ${into})`)
    }
    return { folders, canMove, move }
  },
  mastok: {
    height: 460,
    html: (s) => `<div class="demo"><p class="hint">${hint(s.t)} ${s.t('The list of this example does not follow a move; its rule does.', 'La liste de cet exemple ne suit pas un déplacement ; sa règle, si.')}</p><div data-demo-mount></div></div>`,
    ambient: (s) => {
      const where: Record<string, string> = { rose: 'root', zebra: 'root' }
      const canMove = (id: string, into: string) => where[id] !== into
      const move = (id: string, into: string) => {
        where[id] = into
        s.say(`move(${id}, ${into})`)
      }
      return { canMove, move }
    },
    css: `
      .mdrag { display: grid; gap: 8px; }
      .mdrag li { ${card} margin-bottom: 8px; cursor: grab; }
      .mdrag div[data-gos-drop] { ${folder} }
    `,
  },
})
