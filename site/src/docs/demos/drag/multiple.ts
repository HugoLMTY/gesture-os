import { defineDemo } from '../define'
import { base, card, folder, states } from './lib/style'

const cards = [
  ['rose', 'Rose', 'photo'],
  ['zebra', 'Zebra', 'photo'],
  ['lion', 'Lion', 'photo'],
  ['notes', 'Notes', 'text'],
]

export default defineDemo({
  height: 440,
  html: (s) => `
    <div class="demo">
      <p class="hint">${s.t(
        'With two fingers: hold a photo, then tap the other photos with a second finger to gather them, and drop them all on a folder. The text is not of the same kind. A mouse drags one card.',
        'Avec deux doigts : maintenez une photo, touchez les autres photos avec un second doigt pour les rassembler, puis lâchez le tout sur un dossier. Le texte n’est pas du même genre. La souris ne glisse qu’une carte.',
      )}</p>
      <div id="library">
        <ul>${cards.map(([id, name, kind]) => `<li data-gos-drag data-id="${id}" data-kind="${kind}">${name} <small>${kind}</small></li>`).join('')}</ul>
        <div data-gos-drop data-id="album">Album</div>
      </div>
    </div>`,
  // The badge is the rule of the example's own comment, in the site's colours.
  css: `
    ${base}
    #library { display: grid; gap: 8px; }
    #library ul { display: grid; gap: 8px; }
    [data-gos-drag] { ${card} touch-action: none; }
    [data-gos-drop] { ${folder} display: flex; flex-wrap: wrap; align-items: center; gap: 8px; min-height: 72px; }
    ${states}
    [data-gos-ghost][data-gos-count]::after {
      content: attr(data-gos-count); position: absolute; top: -10px; right: -10px;
      min-width: 26px; line-height: 26px; border-radius: 13px; text-align: center; background: var(--destructive); color: var(--destructive-foreground);
    }
  `,
  ambient: (s) => {
    const library = s.root.querySelector<HTMLElement>('#library')!
    const moveAll = (ids: string[], into: string) => {
      const target = library.querySelector(`[data-gos-drop][data-id="${into}"]`)!
      for (const id of ids) {
        const chip = document.createElement('span')
        chip.textContent = library.querySelector(`[data-gos-drag][data-id="${id}"]`)!.firstChild!.textContent
        library.querySelector(`[data-gos-drag][data-id="${id}"]`)!.remove()
        target.append(chip)
      }
      s.say(`moveAll(${JSON.stringify(ids)}, ${into})`)
    }
    return { library, moveAll }
  },
  mastok: false,
})
