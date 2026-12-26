declare const svg: SVGSVGElement
declare const plan: SVGGElement
declare const zoomIn: HTMLButtonElement
declare function cardUnder(x: number, y: number): boolean
// ---8<---
import { createPlaneNav } from 'gesture-os/view'

const view = { x: 0, y: 0, k: 1 }                       // screen = world × k + (x, y)
svg.style.touchAction = 'none'

const nav = createPlaneNav(svg as unknown as HTMLElement, {
  get: () => view,
  set: (v) => {
    Object.assign(view, v)
    plan.setAttribute('transform', `translate(${v.x} ${v.y}) scale(${v.k})`)
  },
}, {
  config: () => ({ padScroll: 'pan' }),
  allow: (s) => !(s.kind === 'drag' && cardUnder(s.x, s.y)),   // that press is yours; x, y in the element
  minK: () => 0.1,
  maxK: () => 6,
})

zoomIn.onclick = () => nav.zoomBy(1.25, svg.clientWidth / 2, svg.clientHeight / 2)
