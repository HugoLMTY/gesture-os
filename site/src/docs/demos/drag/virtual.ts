import { defineDemo, type DemoStage } from '../define'
import { base, card, folder, states } from './lib/style'

type At = { x: number; y: number; closed: boolean }

const hint = (t: DemoStage['t']) =>
  t(
    'Your pointer on the pad below stands for a hand: moving it moves the dot above, holding the button (or your finger) closes the fist.',
    'Votre pointeur sur le pavé du bas tient lieu de main : le déplacer déplace le point au-dessus, garder le bouton (ou le doigt) appuyé ferme le poing.',
  )

const pad = (t: DemoStage['t']) => `<div class="pad">${t('Pad: the “hand”', 'Pavé : la « main »')}</div><div class="hand" hidden></div>`

const style = `
  .zone { flex: 1; min-height: 0; }
  .pad { display: grid; place-items: center; height: 130px; flex: none; border: 1px solid var(--border); border-radius: 12px; background: var(--muted); color: var(--muted-foreground); touch-action: none; cursor: crosshair; user-select: none; -webkit-user-select: none; }
  .hand { position: fixed; z-index: 5; width: 28px; height: 28px; margin: -14px 0 0 -14px; border: 3px solid var(--primary); border-radius: 50%; pointer-events: none; }
  .hand[data-closed] { background: var(--primary); transform: scale(.75); }
`

/** The "tracker" of the example: a point of the pad, mapped onto the whole area above it. */
function tracker(s: DemoStage) {
  return {
    on(fn: (at: At) => void) {
      const surface = s.root.querySelector<HTMLElement>('.pad')!
      const zone = s.root.querySelector<HTMLElement>('.zone')!
      const dot = s.root.querySelector<HTMLElement>('.hand')!
      const send = (e: PointerEvent, closed: boolean) => {
        const from = surface.getBoundingClientRect()
        const to = zone.getBoundingClientRect()
        const clamp = (v: number) => Math.min(1, Math.max(0, v))
        const x = to.left + clamp((e.clientX - from.left) / from.width) * to.width
        const y = to.top + clamp((e.clientY - from.top) / from.height) * to.height
        Object.assign(dot.style, { left: `${x}px`, top: `${y}px` })
        dot.hidden = false
        dot.toggleAttribute('data-closed', closed)
        fn({ x, y, closed })
      }
      const down = (e: PointerEvent) => {
        surface.setPointerCapture(e.pointerId)
        send(e, true)
      }
      const move = (e: PointerEvent) => send(e, (e.buttons & 1) === 1)
      const up = (e: PointerEvent) => send(e, false)
      surface.addEventListener('pointerdown', down)
      surface.addEventListener('pointermove', move)
      surface.addEventListener('pointerup', up)
      surface.addEventListener('pointercancel', up)
      return () => {
        surface.removeEventListener('pointerdown', down)
        surface.removeEventListener('pointermove', move)
        surface.removeEventListener('pointerup', up)
        surface.removeEventListener('pointercancel', up)
      }
    },
  }
}

export default defineDemo({
  height: 460,
  html: (s) => `
    <div class="demo">
      <p class="hint">${hint(s.t)}</p>
      <div class="zone">
        <div id="library">
          <ul data-gos-drop data-id="inbox"><li data-gos-drag data-id="rose">rose</li></ul>
          <ul data-gos-drop data-id="lessons"></ul>
        </div>
      </div>
      ${pad(s.t)}
    </div>`,
  css: `
    ${base}
    #library { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; height: 100%; }
    #library ul { min-width: 0; }
    #library ul::before { content: attr(data-id); color: var(--muted-foreground); font-size: 12px; }
    [data-gos-drag] { ${card} }
    ${style}
    ${states}
  `,
  ambient: (s) => {
    const library = s.root.querySelector<HTMLElement>('#library')!
    const move = (id: string, into: string) => {
      library.querySelector(`ul[data-id="${into}"]`)!.append(library.querySelector(`[data-gos-drag][data-id="${id}"]`)!)
      s.say(`move(${id}, ${into})`)
    }
    return { library, move, tracker: tracker(s) }
  },
  mastok: {
    html: (s) => `<div class="demo"><p class="hint">${hint(s.t)} ${s.t('The cards can also be dragged directly.', 'Les cartes se glissent aussi directement.')}</p><div class="zone" data-demo-mount></div>${pad(s.t)}</div>`,
    ambient: (s) => ({ move: (id: string, into: string) => s.say(`move(${id}, ${into})`), tracker: tracker(s) }),
    css: `
      .mdrag { display: grid; align-content: start; gap: 24px; height: 100%; }
      .mdrag p { margin: 0; }
      .mdrag [data-gos-drag] { ${card} cursor: grab; }
      .mdrag [data-gos-drop] { ${folder} }
    `,
  },
})
