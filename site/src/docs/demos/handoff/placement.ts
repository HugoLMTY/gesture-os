import { createHandoff, createHandoffSpatial, createMemoryHub, type HandoffSpatial, type ScreenInfo } from 'gesture-os/handoff'
import { defineDemo, type DemoStage } from '../define'
import { KIT_CSS, find, onAct } from './lib/kit'

const DESK = { x: 0, y: 0, width: 300, height: 190 }
const SIDES = [
  { x: 310, y: 20, width: 170, height: 120 },
  { x: -180, y: 40, width: 170, height: 120 },
  { x: 60, y: 200, width: 170, height: 120 },
]

/** This screen and a tablet, both on the plan. */
function screens(s: DemoStage) {
  const hub = createMemoryHub()
  const join = (name: string, device: string) => {
    const transport = hub.join({ name })
    const spatial = createHandoffSpatial({ handoff: createHandoff({ transport }), transport, device, size: () => ({ width: 800, height: 500 }) })
    return { transport, spatial }
  }
  const desk = join(s.t('This screen', 'Cet écran'), 'desk')
  const tablet = join(s.t('Tablet', 'Tablette'), 'tablet')
  desk.spatial.place(DESK)
  desk.spatial.place(SIDES[0]!, 'tablet')
  return { spatial: desk.spatial, tablet: tablet.spatial }
}

const props: Record<string, unknown> = {}
let mine: HandoffSpatial
let placing: HandoffSpatial

export default defineDemo({
  height: 440,
  html: (s) => `
    <div class="kit">
      <p class="kit-hint">${s.t('The tablet is simulated. It moves itself on the plan, or you place it from this screen with the example’s moved() and forget(). The example redraws every known screen.', 'La tablette est simulée. Elle se déplace sur le plan, ou vous la placez depuis cet écran avec moved() et forget() de l’exemple. L’exemple redessine tous les écrans connus.')}</p>
      <div class="kit-bar">
        <button type="button" data-act="move">${s.t('The tablet moves', 'La tablette se déplace')}</button>
        <button type="button" data-act="move-mine">${s.t('Place the tablet on the left', 'Placer la tablette à gauche')}</button>
        <button type="button" data-act="forget">${s.t('Take the tablet off the plan', 'Retirer la tablette du plan')}</button>
      </div>
      <div class="plan"></div>
    </div>`,
  css: `${KIT_CSS}
    .plan { position: relative; flex: 1; min-height: 0; overflow: hidden; border: 1px dashed var(--border); border-radius: 12px; }
    .plan div { box-sizing: border-box; position: absolute; display: grid; place-items: center; padding: 4px; text-align: center; border: 2px solid var(--border); border-radius: 8px; background: var(--card); transition: left .25s, top .25s; }
    .plan div[data-self] { border-color: var(--primary); }
    @media (prefers-reduced-motion: reduce) { .plan div { transition: none; } }
  `,
  ambient: (s) => {
    const { spatial, tablet } = screens(s)
    placing = spatial
    let side = 0
    onAct(s.root, 'move', () => tablet.place(SIDES[++side % SIDES.length]!))
    const plan = find(s.root, '.plan')
    const boxes = new Map<string, HTMLElement>()
    return {
      spatial,
      // 2 mm of the plan for 1 % of its width, with this screen near the middle.
      draw: (list: ScreenInfo[]) => {
        for (const screen of list) {
          if (!screen.placed) {
            boxes.get(screen.device)?.remove()
            boxes.delete(screen.device)
            continue
          }
          const box = boxes.get(screen.device) ?? plan.appendChild(document.createElement('div'))
          boxes.set(screen.device, box)
          box.textContent = screen.name
          box.toggleAttribute('data-self', screen.self)
          const { x, y, width, height } = screen.placed
          box.style.left = `${(x + 190) / 7}%`
          box.style.top = `${(y + 20) / 3.6}%`
          box.style.width = `${width / 7}%`
          box.style.height = `${height / 3.6}%`
        }
      },
    }
  },
  ready: (s, module) => {
    // The Mastok variant places the screens by dragging them.
    if (!module.moved) return
    const tablet = () => placing.screens().find((screen) => screen.device === 'tablet')
    onAct(s.root, 'move-mine', () => {
      const screen = tablet()
      if (screen) (module.moved as (screen: ScreenInfo, x: number, y: number) => void)(screen, -180, 40)
    })
    onAct(s.root, 'forget', () => {
      const screen = tablet()
      if (screen) (module.forget as (screen: ScreenInfo) => void)(screen)
    })
  },
  mastok: {
    inherit: true,
    height: 560,
    html: (s) => `
      <div class="kit">
        <p class="kit-hint">${s.t('The tablet is simulated. Drag it on the plan.', 'La tablette est simulée. Faites-la glisser sur le plan.')}</p>
        <div data-demo-mount></div>
      </div>`,
    css: '[data-demo-mount] { flex: 1; min-height: 0; overflow: auto; }',
    ambient: (s) => {
      mine = screens(s).spatial
      return {}
    },
    props,
    app: () => {
      props.spatial = mine
    },
  },
})
