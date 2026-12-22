<!-- A ruler of time down the left of the day: a node at the hour of each moment, a tick at each whole hour, and a marker
     that the scroll carries down with the time it is there. Decoration only. -->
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
      <!-- `position: sticky` keeps the marker on the reading line, and its box stops it on the first and last nodes. -->
      <div class="d-rail__track" :style="{ top: `${nodes[0]!.y}px`, height: `${nodes.at(-1)!.y - nodes[0]!.y}px` }">
        <div ref="now" class="d-rail__now" :class="{ night }">
          <span>{{ chip ? time : '' }}</span>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { locale } from './shell/prefs'
import { hourTicks, minutesOf, timeAt, type RailNode } from './stage/rail-math'

/** The hours of the moments on screen, in their order. */
const props = defineProps<{ hours: string[] }>()

/** Where the sky of `.d-day` (page.scss) is dark enough for light ink, in parts of its height. */
const NIGHT = 0.755
/** Half a node, and the air around it where the line stops. */
const RADIUS = 6.5

const rail = ref<HTMLElement>()
const now = ref<HTMLElement>()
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
let frame = 0
let stale = true
let resized: ResizeObserver | undefined
let onScreen: IntersectionObserver | undefined
let listening: AbortController | undefined

/** The place in the layout: the hour lines are translated while they rise into the window (`v-rise`). */
function offset(el: HTMLElement) {
  let top = 0
  let left = 0
  for (let at: Element | null = el; at instanceof HTMLElement && at !== section; at = at.offsetParent) {
    top += at.offsetTop
    left += at.offsetLeft
  }
  return { top, left }
}

function measure() {
  const keys = [...section.querySelectorAll<HTMLElement>(':scope > .d-moment .d-hour .d-key')]
  const text = section.querySelector<HTMLElement>('.d-moment__text')
  if (!text || keys.length !== props.hours.length) return
  const minutes = minutesOf(props.hours)
  const column = offset(text).left
  phone.value = narrow.matches
  // 24 px left of the text's column, or the middle of a gutter too small for that.
  x.value = phone.value ? 7 : Math.max(column - 24, column / 2)
  chip.value = !phone.value && column >= 44
  // The tick from a node to its hour.
  reach.value = phone.value ? 0 : column - 3 - x.value - RADIUS
  height.value = section.offsetHeight
  nodes.value = keys.map((key, i) => ({ y: offset(key).top + key.offsetHeight / 2, t: minutes[i]! }))
}

function paint() {
  frame = 0
  if (stale) {
    stale = false
    measure()
  }
  const list = nodes.value
  if (list.length < 2) return
  // The marker may not be drawn yet, right after the first measure.
  if (!now.value) return schedule()
  const y = now.value.getBoundingClientRect().top - section.getBoundingClientRect().top
  rail.value!.style.setProperty('--rail-y', `${Math.round(y * 10) / 10}px`)
  passed.value = list.filter((n) => n.y <= y + 1).length
  night.value = isNight(y)
  time.value = timeAt(y, list)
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
watch(() => props.hours.join(), observe, { flush: 'post' })
watch(locale, remeasure, { flush: 'post' })
onBeforeUnmount(() => {
  resized?.disconnect()
  onScreen?.disconnect()
  listening?.abort()
  cancelAnimationFrame(frame)
})
</script>
