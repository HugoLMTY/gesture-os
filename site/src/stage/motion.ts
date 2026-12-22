// What makes the drawings move with the mouse and the scroll. This only writes numbers in CSS custom properties, and the
// style sheet decides what moves (the end of page.scss). One set of listeners and one frame loop for the whole page, and
// the loop stops as soon as every value has arrived.
//   --mx, --my  the mouse from the centre of a stage, -1 to 1 (1 on its right or bottom edge, and beyond). Mouse only:
//               on a touch screen they stay at 0.
//   --mon       1 while the mouse is inside a stage, 0 otherwise, eased more slowly: what goes to the pointer itself
//               (the lamp of 21:00) comes and goes home with it.
//   --sy        the way of an element through the viewport, -1 (centre on the bottom edge) to 1 (on the top edge).
//   --hx, --hy  the mouse in pixels from the corner of the hero.
//   --lit       1 while the mouse is over the hero, less towards its bottom where the ground fades, 0 away from it.
// Reduced motion: nothing is written and nothing listens. The pause button: everything eases back to 0.
import { watch, type ObjectDirective } from 'vue'
import { paused, still } from './beats'
import { approach, inside, pointerAxis, round3, scrollProgress } from './motion-math'

/** `stage` follows the mouse and the scroll, `hero` the scroll and the dots under the mouse, `scroll` the scroll only. */
export type Kind = 'stage' | 'hero' | 'scroll'

type Name = 'mx' | 'my' | 'mon' | 'sy' | 'hx' | 'hy' | 'lit'
interface Item {
  el: HTMLElement
  /** What is measured: a stage's drawing, which on a phone is wider than the stage (page.scss). */
  box: Element
  kind: Kind
  visible: boolean
  /** Just came on screen: takes its values at once, there is nothing to ease from. */
  fresh: boolean
  rect?: DOMRect
  values: Record<Name, number>
  written: Partial<Record<Name, string>>
}

const TAU = 120
/** The way to the pointer and back is longer than a parallax, so it takes more time. */
const TAU_ON = 200
/** Close enough, for a value from -1 to 1 and for a value in pixels. */
const NEAR = 0.002
const NEAR_PX = 0.5

/** A phone has no mouse, but a browser may still report one in a corner of the page. */
const hovers = matchMedia('(any-hover: hover)')
const items = new Map<Element, Item>()
let mouse: { x: number; y: number } | undefined
let frame = 0
let last = 0
/** The rectangles have to be read again. */
let moved = true
let listening: AbortController | undefined
let onScreen: IntersectionObserver | undefined
let layout: ResizeObserver | undefined

function kick() {
  if (!frame && !still.value) frame = requestAnimationFrame(step)
}
function remeasure() {
  moved = true
  kick()
}

function write(item: Item, name: Name, value: number) {
  const text = String(name === 'hx' || name === 'hy' ? Math.round(value) : round3(value))
  if (item.written[name] === text) return
  item.written[name] = text
  item.el.style.setProperty(`--${name}`, text)
}

/** How much of the ground shows at this height of the hero: the fade of `.g-fade` (ground.scss), whole down to 60 %. */
const groundAt = (part: number) => Math.max(0.001, Math.min(1, (1 - part) / 0.4))

function step(now: number) {
  frame = 0
  // A first frame after a rest counts as an ordinary one, and a slow one does not jump.
  const elapsed = last ? Math.min(now - last, 50) : 1000 / 60
  last = now
  const shown = [...items.values()].filter((item) => item.visible)
  // Every read before the first write.
  for (const item of shown) if (moved || !item.rect) item.rect = item.box.getBoundingClientRect()
  moved = false
  const height = document.documentElement.clientHeight

  let again = false
  for (const item of shown) {
    const rect = item.rect!
    const { values, kind, fresh } = item
    const ease = (name: Name, target: number, near = NEAR) => {
      values[name] = fresh ? target : approach(values[name], target, elapsed, TAU, near)
      if (values[name] !== target) again = true
      write(item, name, values[name])
    }
    const off = paused.value
    ease('sy', off ? 0 : scrollProgress(rect.top, rect.height, height))
    if (kind === 'stage') {
      ease('mx', off || !mouse ? 0 : pointerAxis(mouse.x, rect.left, rect.width))
      ease('my', off || !mouse ? 0 : pointerAxis(mouse.y, rect.top, rect.height))
      // Never at once, even for a stage that arrives under the mouse: the light leaves from home, or it would pop.
      const on = !off && mouse && inside(mouse.x, mouse.y, rect) ? 1 : 0
      values.mon = approach(fresh ? 0 : values.mon, on, elapsed, TAU_ON, NEAR)
      if (values.mon !== on) again = true
      write(item, 'mon', values.mon)
    }
    if (kind === 'hero') {
      const x = mouse ? mouse.x - rect.left : 0
      const y = mouse ? mouse.y - rect.top : 0
      const lit = !off && !!mouse && x >= 0 && x <= rect.width && y >= 0 && y <= rect.height
      // The light appears where the mouse is, not where it left: the style sheet fades it.
      if (lit) {
        const appears = fresh || values.lit === 0
        for (const [name, target] of [['hx', x], ['hy', y]] as const) {
          if (appears) values[name] = Math.round(target)
          // Whole pixels, so the lit dots fall on the ground's ones.
          ease(name, Math.round(target), NEAR_PX)
        }
      }
      values.lit = lit ? groundAt(y / rect.height) : 0
      write(item, 'lit', values.lit)
    }
    item.fresh = false
  }
  if (again) kick()
  else last = 0
}

function start() {
  listening = new AbortController()
  const options = { passive: true, signal: listening.signal }
  window.addEventListener(
    'pointermove',
    (event) => {
      if (event.pointerType !== 'mouse' || !hovers.matches) return
      mouse = { x: event.clientX, y: event.clientY }
      kick()
    },
    options,
  )
  // Out of the window: nothing is under the mouse any more.
  const leave = () => {
    mouse = undefined
    kick()
  }
  // A finger takes over from the mouse, on a machine that has both.
  window.addEventListener('pointerdown', (event) => event.pointerType === 'touch' && leave(), options)
  document.addEventListener('pointerout', (event) => event.pointerType === 'mouse' && !event.relatedTarget && leave(), options)
  window.addEventListener('blur', leave, options)
  window.addEventListener('scroll', remeasure, options)
  window.addEventListener('resize', remeasure, options)
  // Fonts, a language or a demo that arrives move things without a scroll.
  layout = new ResizeObserver(remeasure)
  layout.observe(document.body)
  for (const item of items.values()) item.fresh = true
  remeasure()
}

function stop() {
  listening?.abort()
  listening = undefined
  layout?.disconnect()
  cancelAnimationFrame(frame)
  frame = last = 0
  mouse = undefined
  // Without the properties, the style sheet's zeros apply.
  for (const item of items.values()) {
    for (const name of Object.keys(item.written)) item.el.style.removeProperty(`--${name}`)
    item.written = {}
    item.values = zero()
  }
}

const zero = (): Record<Name, number> => ({ mx: 0, my: 0, mon: 0, sy: 0, hx: 0, hy: 0, lit: 0 })

function setUp() {
  onScreen = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        const item = items.get(entry.target)
        if (!item || item.visible === entry.isIntersecting) continue
        item.visible = entry.isIntersecting
        item.fresh = true
        item.rect = undefined
        if (item.visible) kick()
      }
    },
    // A little before it shows, so that it arrives in place.
    { rootMargin: '10% 0px' },
  )
  watch(still, (value) => (value ? stop() : start()))
  watch(paused, kick)
  if (!still.value) start()
}

function register(el: HTMLElement, kind: Kind) {
  if (!onScreen) setUp()
  const box = (kind === 'stage' && el.querySelector(':scope > .s-stage')) || el
  items.set(el, { el, box, kind, visible: false, fresh: true, values: zero(), written: {} })
  onScreen!.observe(el)
}

/** `v-parallax="'stage'"`; `false` leaves the element still. The value is only read when the element is created. */
export const vParallax: ObjectDirective<HTMLElement, Kind | false> = {
  mounted: (el, { value }) => void (value && register(el, value)),
  unmounted: (el) => {
    if (!items.delete(el)) return
    onScreen!.unobserve(el)
  },
}
