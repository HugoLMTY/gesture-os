import { defineDemo, type DemoStage } from '../define'
import { base, card, folder, states } from './lib/style'

type Item = { id: string; name: string; parent: string; folder?: boolean }

const items: Item[] = [
  { id: 'lessons', name: 'Lessons', parent: 'root', folder: true },
  { id: 'archive', name: 'Archive', parent: 'root', folder: true },
  { id: 'rose', name: 'Rose', parent: 'lessons' },
  { id: 'zebra', name: 'Zebra', parent: 'root' },
  { id: 'lion', name: 'Lion', parent: 'root' },
]

// The page's server: it answers after a moment, and refuses when the box is ticked.
const server = (s: DemoStage) => ({
  load: () => Promise.resolve(items.map((i) => ({ ...i }))),
  save: (_items: Item[]) =>
    new Promise<void>((resolve, reject) => {
      const refuses = s.root.querySelector<HTMLInputElement>('#refuse')!.checked
      setTimeout(() => (refuses ? reject(new Error('refused')) : resolve()), 700)
    }),
})

const top = (t: DemoStage['t']) => `
  <p class="hint">${t(
    'Drag a line onto a folder; hold it over a closed one to open it. “Move to…” does the same without dragging.',
    'Glissez une ligne sur un dossier ; restez au-dessus d’un dossier fermé pour l’ouvrir. « Move to… » fait la même chose sans glisser.',
  )}</p>
  <label><input type="checkbox" id="refuse"> ${t('The server refuses (the move is put back)', 'Le serveur refuse (le déplacement est annulé)')}</label>`

export default defineDemo({
  height: 520,
  html: (s) => `<div class="demo">${top(s.t)}<ul id="library" data-gos-drop data-id="root"></ul><p id="status" role="status"></p></div>`,
  css: `
    ${base}
    #library { display: grid; gap: 8px; }
    #library ul { display: grid; gap: 8px; margin-top: 8px; border: 0; padding: 0 0 0 20px; }
    li[data-gos-drag], li[data-gos-drop] > [data-gos-drag] { ${card} }
    li[data-gos-drop] { ${folder} }
    #library li[data-gos-drop]:not([data-open]) > ul { display: none; }
    ${states}
  `,
  ambient: (s) => {
    const { load, save } = server(s)
    return { load, save }
  },
  mastok: {
    inherit: true,
    height: 560,
    html: (s) => `<div class="demo">${top(s.t)}<div data-demo-mount></div></div>`,
    css: `
      [data-demo-mount] ul { display: grid; gap: 8px; }
      [data-demo-mount] li [data-gos-drag] { ${card} cursor: grab; }
      [data-demo-mount] li [data-gos-drop] { border-radius: 10px; }
      [data-demo-mount] li [data-gos-drop] > [data-gos-drag] { background: var(--muted); }
    `,
  },
})
