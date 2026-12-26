import { defineDemo, type DemoStage } from '../define'
import { base, card, folder, states } from './lib/style'

const hint = (t: DemoStage['t']) =>
  t(
    'Drag a card onto a folder: the line below follows what happens. With a finger, hold the card first.',
    'Glissez une carte sur un dossier : la ligne en dessous suit ce qui se passe. Au doigt, restez d’abord appuyé sur la carte.',
  )

export default defineDemo({
  height: 440,
  html: (s) => `
    <div class="demo">
      <p class="hint">${hint(s.t)}</p>
      <div id="library">
        <ul data-gos-drop data-id="inbox"><li data-gos-drag data-id="rose">Rose</li><li data-gos-drag data-id="zebra">Zebra</li></ul>
        <ul data-gos-drop data-id="lessons"></ul>
        <ul data-gos-drop data-id="archive"></ul>
      </div>
      <p id="status" role="status"></p>
    </div>`,
  // The hold ring is the line of the example's own comment.
  css: `
    ${base}
    #library { display: grid; gap: 8px; }
    #library ul { display: grid; gap: 8px; min-height: 60px; }
    #library ul::before { content: attr(data-id); color: var(--muted-foreground); font-size: 12px; }
    [data-gos-drag] { ${card} background: conic-gradient(color-mix(in srgb, var(--primary) 35%, transparent) calc(var(--hold, 0) * 1turn), transparent 0) var(--card); }
    ${states}
  `,
  ambient: (s) => {
    const move = (id: string, into: string) => {
      const card = s.root.querySelector(`[data-gos-drag][data-id="${id}"]`)!
      s.root.querySelector(`ul[data-id="${into}"]`)!.append(card)
    }
    return { move }
  },
  mastok: {
    height: 320,
    html: (s) => `<div class="demo"><p class="hint">${hint(s.t)}</p><div data-demo-mount></div></div>`,
    ambient: (s) => ({ move: (id: string, into: string) => s.say(`move(${id}, ${into})`) }),
    css: `
      .mdrag { display: grid; gap: 10px; }
      .mdrag p { margin: 0; }
      .mdrag [data-gos-drag] { ${card} cursor: grab; }
      .mdrag [data-gos-drop] { ${folder} }
    `,
  },
})
