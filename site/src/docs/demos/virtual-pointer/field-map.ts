import type { PointerField } from 'gesture-os'
import { defineDemo } from '../define'

const W = 270
const H = 140

export default defineDemo({
  height: 460,
  html: (s) => `
    <p class="hint">${s.t('Above: what a camera sees of the wall, at an angle. Move or tap inside the slanted shape: the cursor lands on the wall below. Outside it, the cursor is off the wall.', 'En haut : ce qu’une caméra voit du mur, de biais. Bougez ou touchez dans la forme inclinée : le curseur arrive sur le mur en dessous. En dehors, il n’est plus sur le mur.')}</p>
    <div class="camera"><div class="seen"></div><span>${s.t('camera', 'caméra')}</span></div>
    <div class="wall">
      <div class="object" data-object="lamp" style="left: 30px; top: 40px">${s.t('Lamp', 'Lampe')}</div>
      <div class="object" data-object="screen" style="left: 170px; top: 60px">${s.t('Screen', 'Écran')}</div>
      <div class="cursor" hidden></div>
    </div>`,
  css: `
    #demo { display: flex; flex-direction: column; gap: 10px; align-items: center; }
    .hint { margin: 0; color: var(--muted-foreground); font-size: 12px; }
    .camera { position: relative; flex: none; width: ${W}px; height: ${H}px; border: 1px dashed var(--border); border-radius: 12px; touch-action: none; cursor: crosshair; user-select: none; -webkit-user-select: none; }
    .seen { position: absolute; inset: 0; background: var(--muted); clip-path: polygon(20% 10%, 80% 10%, 95% 90%, 5% 90%); }
    .camera span { position: absolute; left: 6px; bottom: 2px; color: var(--muted-foreground); font-size: 11px; }
    .wall { position: relative; flex: none; width: ${W}px; height: ${H}px; outline: 2px solid var(--border); border-radius: 6px; }
    .object { position: absolute; display: grid; place-items: center; width: 70px; height: 44px; border: 2px solid var(--border); border-radius: 10px; background: var(--card); font-size: 12px; }
    .object[data-on] { border-color: var(--primary); background: var(--primary); color: var(--primary-foreground); }
    .cursor { position: absolute; width: 16px; height: 16px; margin: -8px 0 0 -8px; border: 2px solid var(--foreground); border-radius: 50%; pointer-events: none; }
    .cursor[hidden] { display: none; }
    .cursor[data-down] { background: var(--foreground); }
  `,
  ambient: (s) => {
    const camera = s.root.querySelector<HTMLElement>('.camera')!
    const wallEl = s.root.querySelector<HTMLElement>('.wall')!
    const WIDTH = W
    const HEIGHT = H
    // The demo's "homography": the wall is the trapezoid drawn in the camera box.
    const project = (x: number, y: number) => {
      const box = camera.getBoundingClientRect()
      const u = (x - box.left - camera.clientLeft) / camera.clientWidth
      const v = ((y - box.top - camera.clientTop) / camera.clientHeight - 0.1) / 0.8
      const wide = 0.6 + 0.3 * v
      return { x: ((u - (1 - wide) / 2) / wide) * WIDTH, y: v * HEIGHT }
    }
    const objectAt = (x: number, y: number) =>
      [...wallEl.querySelectorAll<HTMLElement>('.object')].find(
        (el) => x >= el.offsetLeft && x <= el.offsetLeft + el.offsetWidth && y >= el.offsetTop && y <= el.offsetTop + el.offsetHeight,
      )?.dataset.object ?? null
    return { WIDTH, HEIGHT, project, objectAt }
  },
  ready: (stage, module) => {
    const field = module.wall as PointerField<string>
    const camera = stage.root.querySelector<HTMLElement>('.camera')!
    const wallEl = stage.root.querySelector<HTMLElement>('.wall')!
    const cursor = wallEl.querySelector<HTMLElement>('.cursor')!
    field.on('tap', (e) => {
      if (e.target) wallEl.querySelector(`[data-object="${e.target}"]`)!.toggleAttribute('data-on')
      stage.say(`tap ${Math.round(e.x)}, ${Math.round(e.y)}: ${e.target}`)
      return true
    })
    const draw = () => {
      const p = field.pointers()[0]
      cursor.hidden = !p?.inside
      if (!p) return
      cursor.style.left = `${p.x}px`
      cursor.style.top = `${p.y}px`
      cursor.toggleAttribute('data-down', p.isDown)
    }
    camera.addEventListener('pointerdown', (e) => {
      field.move('you', e.clientX, e.clientY)
      field.down('you')
      draw()
    })
    camera.addEventListener('pointermove', (e) => {
      field.move('you', e.clientX, e.clientY)
      draw()
    })
    camera.addEventListener('pointerup', () => {
      field.up('you')
      draw()
    })
    camera.addEventListener('pointercancel', () => field.cancel('you'))
  },
})
