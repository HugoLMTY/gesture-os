<!-- A ruler of time down the left of the day: a node at the hour of each moment, a tick at each whole hour, and a marker
     that the scroll carries down the window with the time, and that merges with each moment's hour,
     staying on it while it is on screen. Decoration only. -->
<template>
  <div ref="rail" class="d-rail" :class="{ 'd-rail--phone': phone, 'd-rail--chip': chip }" :style="{ '--rail-x': `${x}px` }" aria-hidden="true">
    <template v-if="nodes.length > 1">
      <div class="d-rail__line" :style="{ maskImage: mask }">
        <i class="d-rail__faint" />
        <i class="d-rail__fill" />
      </div>
      <template v-if="!phone">
        <i v-for="t in ticks" :key="t.t" class="d-rail__tick" :class="{ night: isNight(t.y) }" :style="{ top: `${t.y}px` }" />
      </template>
      <i v-for="(n, i) in nodes" :key="n.t" class="d-rail__node" :class="{ night: isNight(n.y), passed: i < passed }" :style="{ top: `${n.y}px` }">
        <b v-if="reach > 0" :style="{ width: `${reach}px` }" />
      </i>
      <div class="d-rail__now" :class="{ night }">
        <i ref="body" />
        <i ref="neck" />
        <span ref="label">{{ chip ? time : '' }}</span>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { locale } from './shell/prefs'
import { still } from './stage/beats'
import { approach } from './stage/motion-math'
import { closeness, hourTicks, jumps, minutesOf, placeOnRail, smoothstep, spring, timeAt, type Place, type RailNode } from './stage/rail-math'

/** The hours of the moments on screen, in their order. */
const props = defineProps<{ hours: string[] }>()

/** Where the sky of `.d-day` (page.scss) is dark enough for light ink, in parts of its height. */
const NIGHT = 0.755
/** Half a node, and the air around it where the line stops. */
const RADIUS = 6.5
/** The marker reads on a line of the window that goes down with the time: at this part of it at the first hour, and at the last. */
const FROM = 0.18
const TO = 0.78
/** From how far, in px, a node draws the marker to it. */
const REACH = 64
/** The merge follows the scroll with this delay, so that a wheel notch grows it instead of popping it. */
const TAU = 140
/** How near the top of the window an hour's chip gets before the marker lets go of it: half a chip and 8 px. */
const EDGE = 20
/** The spring that takes the marker to a target that jumped: one overshoot of about 7 %, still within some 700 ms. */
const STIFFNESS = 200
const DAMPING = 18

const rail = ref<HTMLElement>()
const body = ref<HTMLElement>()
const neck = ref<HTMLElement>()
const label = ref<HTMLElement>()
const nodes = shallowRef<RailNode[]>([])
const ticks = computed(() => hourTicks(nodes.value))
const height = ref(0)
const x = ref(0)
const reach = ref(0)
const phone = ref(false)
const chip = ref(false)
const passed = ref(0)
const time = ref('')
const night = ref(false)
const isNight = (y: number) => y > height.value * NIGHT

/** The line is cut around each node, so that a ring shows the sky inside. */
const mask = computed(() => {
  const stops = nodes.value.map((n, i) => `${i ? `#000 0 ${n.y - RADIUS}px, ` : ''}transparent 0 ${n.y + RADIUS}px`)
  return `linear-gradient(${stops.slice(0, -1).join(', ')}, #000 0 ${(nodes.value.at(-1)?.y ?? 0) - RADIUS}px, transparent 0)`
})

const narrow = matchMedia('(max-width: 700px)')
let section: HTMLElement
/** The hour key of each node: where its chip is, from the rail's line, and how tall. */
let keys: { el: HTMLElement; left: number; height: number }[] = []
/** The node the marker is merging with, how much, and when that was last drawn (0 at rest). */
let active = -1
let amount = 0
let drawn = 0
/**
 * The last place asked for and where the marker was drawn. After a jump it is drawn `offset` px from its target, closing
 * at `speed` px/s, while the target goes on following the scroll. `held`: the docked node it has arrived on.
 */
let last: Place | undefined
let shown = 0
let offset = 0
let speed = 0
let held = -1
/** Nothing to ease from: the first sight of the day, or another day. */
let fresh = true
let frame = 0
let stale = true
let resized: ResizeObserver | undefined
let onScreen: IntersectionObserver | undefined
let listening: AbortController | undefined

/** The place in the layout, which the translate of a rising block (`v-rise`) does not move. */
function columnOf(el: HTMLElement) {
  let left = 0
  for (let at: Element | null = el; at instanceof HTMLElement && at !== section; at = at.offsetParent) left += at.offsetLeft
  return left
}

function measure() {
  const times = [...section.querySelectorAll<HTMLElement>(':scope > .d-moment .d-hour .d-key time')]
  const text = section.querySelector<HTMLElement>('.d-moment__text')
  if (!text || times.length !== props.hours.length) return
  const minutes = minutesOf(props.hours)
  const column = columnOf(text)
  phone.value = narrow.matches
  // 24 px left of the text's column, or the middle of a gutter too small for that.
  x.value = phone.value ? 7 : Math.max(column - 24, column / 2)
  chip.value = !phone.value && column >= 44
  // The tick from a node to its hour.
  reach.value = phone.value ? 0 : column - 3 - x.value - RADIUS
  height.value = section.offsetHeight
  // The hour lines never rise, so their place on screen is their place, to the fraction of a pixel that `offsetTop` rounds
  // away. A chip swells from the middle of its left edge: that point does not move.
  const origin = section.getBoundingClientRect()
  const places = times.map((el) => ({ el, box: el.getBoundingClientRect() }))
  keys = places.map(({ el, box }) => ({ el: el.parentElement!, left: box.left - origin.left - x.value, height: el.offsetHeight }))
  nodes.value = places.map(({ box }, i) => ({ y: box.top + box.height / 2 - origin.top, t: minutes[i]! }))
}

const mix = (a: number, b: number, by: number) => a + (b - a) * by

/**
 * The marker's shape, in two parts of one colour. Its body stays level and grows as tall as the hour chip. A neck leaves
 * the body's round right end and reaches, `dy` px up or down, into the round left end of the chip: there the two draw one
 * pill. The chip lies over it, so the end of the neck is never seen.
 */
function shape(by: number, dy: number, key: (typeof keys)[number]) {
  const [w, h] = chip.value ? [38, 20] : [9, 9]
  // A dot only grows into a short bar.
  const tall = mix(h, chip.value ? key.height * (1 + 0.05 * by) : 11, by)
  // A dot taller than it is wide would let the neck stick out of its left side.
  const wide = Math.max(w, tall)
  const from = wide - w / 2 - tall / 2
  const toX = mix(from, key.left + tall / 2, by)
  const toY = dy * by
  // Thinner while it reaches out, as a drop is.
  const thick = tall * mix(0.7, 1, by)
  Object.assign(body.value!.style, { width: `${wide}px`, height: `${tall}px`, left: `${-w / 2}px`, top: `${-tall / 2}px` })
  Object.assign(neck.value!.style, {
    width: `${Math.hypot(toX - from, toY) + thick}px`,
    height: `${thick}px`,
    left: `${from - thick / 2}px`,
    top: `${-thick / 2}px`,
    transformOrigin: `${thick / 2}px 50%`,
    rotate: `${Math.atan2(toY, toX - from)}rad`,
  })
}

function paint(now: number) {
  frame = 0
  if (stale) {
    stale = false
    measure()
  }
  const list = nodes.value
  if (list.length < 2) return
  // The marker may not be drawn yet, right after the first measure.
  if (!body.value) return schedule()
  const scrolled = -section.getBoundingClientRect().top
  const to = placeOnRail(scrolled, list, window.innerHeight, { from: FROM, to: TO, edge: EDGE, reach: still.value ? 0 : REACH })
  const elapsed = drawn ? Math.min(now - drawn, 50) : 1000 / 60

  if (fresh || still.value) offset = speed = 0
  else {
    if (last && jumps(last, to, list)) {
      // From where it is drawn, at the speed it has. From no further than just outside the window: a long scroll at once
      // must not send it across the whole day.
      const margin = window.innerHeight / 4
      offset = Math.min(scrolled + window.innerHeight + margin, Math.max(scrolled - margin, shown)) - to.y
      held = -1
    }
    if (offset || speed) [offset, speed] = spring(offset, speed, elapsed, STIFFNESS, DAMPING)
  }
  const y = to.y + offset
  // Once arrived, it stays one with its hour through the overshoot.
  if (to.docked >= 0 && (Math.abs(offset) < REACH / 4 || offset * (shown - to.y) < 0)) held = to.docked
  else if (to.docked !== held) held = -1
  last = to
  shown = y

  // Far from any node, it goes on parting from the one it left.
  const index = to.near >= 0 ? to.near : Math.max(active, 0)
  if (index !== active) {
    keys[active]?.el.style.removeProperty('--now')
    active = index
    amount = 0
  }
  const target = held >= 0 && held === to.docked ? 1 : to.merge * closeness(offset, REACH)
  // Never much more than the place calls for: a marker that leaves must not drag a long tail behind it. One that springs
  // away is seen to part from the chip first.
  const eased = approach(amount, target, elapsed, TAU, 0.002)
  amount = fresh || still.value ? target : offset ? eased : Math.min(eased, 2 * target)
  fresh = false
  const again = amount !== target || offset !== 0 || speed !== 0
  drawn = again ? now : 0

  // Most of the way in the last third of the approach.
  const by = smoothstep(0.35, 0.9, amount)
  const key = keys[index]!
  rail.value!.style.setProperty('--rail-y', `${Math.round(y * 10) / 10}px`)
  // The neck reaches back no further than the pull does.
  shape(by, Math.min(REACH, Math.max(-REACH, list[index]!.y - y)), key)
  label.value!.style.opacity = String(Math.max(0, 1 - 2 * amount))
  if (by) key.el.style.setProperty('--now', by.toFixed(3))
  else key.el.style.removeProperty('--now')

  passed.value = list.filter((n) => n.y <= y + 1).length
  night.value = isNight(y)
  // The time of the target: the spring's overshoot must not run it backwards.
  time.value = timeAt(to.y, list)
  if (again) schedule()
}
function schedule() {
  frame ||= requestAnimationFrame(paint)
}
function remeasure() {
  stale = true
  schedule()
}

/** The blocks of the moments: a title that wraps or a scene that arrives moves an hour without resizing the day. */
function observe() {
  resized!.disconnect()
  for (const el of [section, ...section.querySelectorAll(':scope > .d-moment > *')]) resized!.observe(el)
  remeasure()
}

/** The scroll only matters while the day is on screen. */
function follow(visible: boolean) {
  listening?.abort()
  listening = undefined
  if (visible) {
    listening = new AbortController()
    const options = { passive: true, signal: listening.signal }
    window.addEventListener('scroll', schedule, options)
    window.addEventListener('resize', remeasure, options)
  }
  // Also on the way out, so that the rail is left in its last state.
  schedule()
}

onMounted(() => {
  section = rail.value!.parentElement!
  resized = new ResizeObserver(remeasure)
  onScreen = new IntersectionObserver((entries) => follow(entries.at(-1)!.isIntersecting))
  onScreen.observe(section)
  observe()
  void document.fonts.ready.then(remeasure)
})
watch(
  () => props.hours.join(),
  () => {
    fresh = true
    active = -1
    held = -1
    last = undefined
    observe()
  },
  { flush: 'post' },
)
watch(still, schedule)
watch(locale, remeasure, { flush: 'post' })
onBeforeUnmount(() => {
  resized?.disconnect()
  onScreen?.disconnect()
  listening?.abort()
  cancelAnimationFrame(frame)
})
</script>
