// What makes the drawings move with the mouse and the scroll. This only writes numbers in CSS custom properties, and the
// style sheet decides what moves (the end of page.scss). One set of listeners and one frame loop for the whole page, and
// the loop stops as soon as every value has arrived.
//   --mx, --my  the mouse from the centre of a stage, -1 to 1 (1 on its right or bottom edge, and beyond). Mouse only:
//               on a touch screen they stay at 0.
//   --mon       1 while the mouse is inside a stage, 0 otherwise, eased more slowly: what goes to the pointer itself
//               (the lamp of 21:00) comes and goes home with it.
//   --sy        the way of an element through the viewport, -1 (centre on the bottom edge) to 1 (on the top edge).
//   --hx, --hy  the mouse in pixels from the corner of the hero.
//   --rise      how far below its place a block of the page still is, in px: it comes up while it enters the window.
//               Only on a block that is off its place, with `data-rising`.
//   --lit       1 while the mouse is over the hero, less towards its bottom where the ground fades, 0 away from it.
// Reduced motion: nothing is written and nothing listens. The pause button: everything eases back to 0.
import { watch, type ObjectDirective } from 'vue'
import { paused, still } from './beats'
import { approach, inside, pointerAxis, riseLeft, round3, scrollProgress } from './motion-math'

/** `stage` follows the mouse and the scroll, `hero` the scroll and the dots under the mouse. */
export type Kind = 'stage' | 'hero'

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
  /** The rise the element had when `rect` was read. */
  lift: number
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

type Role = 'title' | 'text' | 'big'
/** A block of the page that rises into the window. */
interface Block {
  /** Its place in the layout from the top of the page, which its own translate does not move. */
  top: number
  lead: number
  distance: number
  value: number
  fresh: boolean
}
/** From how far each rises, in px, and on a narrow screen, where things are stacked and the window is short. */
const DISTANCE: Record<Role, [wide: number, narrow: number]> = { title: [48, 24], text: [80, 40], big: [150, 70] }
/** How long after entering it starts, in parts of the window: a title comes first, the big block last. */
const LEAD: Record<Role, number> = { title: 0.04, text: 0.08, big: 0.12 }
/** Cards of one row come one after the other. */
const CARD_LEAD = 0.07
const CARD_DISTANCE = 0.15
/** The scroll a rise takes, in parts of the window. */
const SPAN = 0.42
/** Taller than this is a big block: a drawing, a demo, a wall of themes. */
const BIG = 200

/** The element with `v-rise`, whose sections' blocks rise. */
let page: HTMLElement | undefined
let blocks = new Map<HTMLElement, Block>()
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

/**
 * The blocks of the page: the children of each section and of the footer, and in place of a child marked
 * `data-rise-group`, its own children. So a block added to a section rises too. One marked `data-rise-off` stays in its
 * place. In a group whose style sheet sets `--rise-one: 1` (day-frame.scss), the blocks move as one piece: each comes
 * with the first of them, which they are listed with.
 */
function findBlocks() {
  const found: [el: HTMLElement, piece: Element | undefined][] = []
  const open = (parent: Element, piece?: Element) => {
    for (const el of parent.children) {
      if (!(el instanceof HTMLElement) || el.hasAttribute('data-rise-off')) continue
      if (!el.hasAttribute('data-rise-group')) found.push([el, piece])
      else open(el, piece ?? (getComputedStyle(el).getPropertyValue('--rise-one').trim() === '1' ? el : undefined))
    }
  }
  page?.querySelectorAll(':scope > main > section, :scope > footer').forEach((section) => open(section))
  return found
}

/** Reads where every block is. `offsetTop` is the layout's: no translate moves it, so nothing feeds back. */
function measureBlocks(viewport: number) {
  const narrow = document.documentElement.clientWidth <= 700
  const next = new Map<HTMLElement, Block>()
  let row: { parent: Element | null; top: number; column: number } | undefined
  const pieces = new Map<Element, Block>()
  for (const [el, piece] of findBlocks()) {
    // Not shown, or out of the flow (a text for screen readers).
    if (!el.offsetParent || getComputedStyle(el).position === 'absolute') continue
    let top = 0
    for (let at: Element | null = el; at instanceof HTMLElement; at = at.offsetParent) top += at.offsetTop
    const role: Role = el.matches('h1, h2, h3, .d-hour') ? 'title' : el.offsetHeight > BIG ? 'big' : 'text'
    const column: number = row && row.parent === el.parentElement && row.top === top ? row.column + 1 : 0
    row = { parent: el.parentElement, top, column }
    const known = blocks.get(el)
    const first = piece && pieces.get(piece)
    const block = {
      top,
      lead: (LEAD[role] + CARD_LEAD * column) * viewport,
      distance: DISTANCE[role][narrow ? 1 : 0] * (1 + CARD_DISTANCE * column),
      value: known?.value ?? 0,
      fresh: known?.fresh ?? true,
    }
    // The same way at the same time as the first of its piece.
    if (first) Object.assign(block, first)
    else if (piece) pieces.set(piece, block)
    next.set(el, block)
  }
  for (const el of blocks.keys()) if (!next.has(el)) rest(el)
  blocks = next
}

/** In its place: no property, so no stacking context either. */
function rest(el: HTMLElement) {
  el.removeAttribute('data-rising')
  el.style.removeProperty('--rise')
}

function writeRise(el: HTMLElement, value: number) {
  if (!value) return rest(el)
  const text = `${Math.round(value * 10) / 10}px`
  if (el.style.getPropertyValue('--rise') === text) return
  el.setAttribute('data-rising', '')
  el.style.setProperty('--rise', text)
}

/** How much of the ground shows at this height of the hero: the fade of `.g-fade` (ground.scss), whole down to 60 %. */
const groundAt = (part: number) => Math.max(0.001, Math.min(1, (1 - part) / 0.4))

function step(now: number) {
  frame = 0
  // A first frame after a rest counts as an ordinary one, and a slow one does not jump.
  const elapsed = last ? Math.min(now - last, 50) : 1000 / 60
  last = now
  const shown = [...items.values()].filter((item) => item.visible)
  const height = document.documentElement.clientHeight
  // Every read before the first write.
  for (const item of shown) {
    if (!moved && item.rect) continue
    item.rect = item.box.getBoundingClientRect()
    item.lift = blocks.get(item.el)?.value ?? 0
  }
  if (moved) measureBlocks(height)
  moved = false
  const scroll = window.scrollY
  const max = document.documentElement.scrollHeight - height

  let again = false
  for (const [el, block] of blocks) {
    let target = paused.value ? 0 : block.distance * riseLeft(scroll, block.top, height, max, block.lead, SPAN * height)
    if (target < 0.5) target = 0
    const value = block.fresh ? target : approach(block.value, target, elapsed, TAU, 0.5)
    block.fresh = false
    if (value !== target) again = true
    // What is measured on the screen moves with it: read it again on the next frame.
    if (value !== block.value) moved = again = true
    block.value = value
    writeRise(el, value)
  }
  for (const item of shown) {
    const rect = item.rect!
    const { values, kind, fresh } = item
    const ease = (name: Name, target: number, near = NEAR) => {
      values[name] = fresh ? target : approach(values[name], target, elapsed, TAU, near)
      if (values[name] !== target) again = true
      write(item, name, values[name])
    }
    const off = paused.value
    // The place in the layout, not where the rise has it for now.
    ease('sy', off ? 0 : scrollProgress(rect.top - item.lift, rect.height, height))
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
  for (const el of blocks.keys()) rest(el)
  blocks = new Map()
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
  items.set(el, { el, box, kind, visible: false, fresh: true, lift: 0, values: zero(), written: {} })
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

/** `v-rise` on the page: the blocks of its sections rise into the window with the scroll. */
export const vRise: ObjectDirective<HTMLElement> = {
  mounted: (el) => {
    if (!onScreen) setUp()
    page = el
    remeasure()
  },
  unmounted: (el) => {
    if (page !== el) return
    page = undefined
    remeasure()
  },
}
