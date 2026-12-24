<!-- 21:00 at the team stand-up: one screen on the office wall, one gamepad that goes from hand to hand. The focus
     carries the colour and the name of who holds it: Kim opens the releases, passes the pad, Yan fixes a service. -->
<template>
  <!-- The back of the room: a third colleague, and the notes on the wall -->
  <svg class="s-o d-jbo-third d-z1 d-scenery" viewBox="0 0 130 340" :style="at(20, 190, 130, 340)">
    <g class="d-jbo-third__breathe">
      <path class="body" d="M8 340V128q0-46 57-46t57 46v212z" />
      <circle class="head" cx="65" cy="46" r="31" />
      <path class="hair" d="M33 48q-4-38 32-38t32 38q-10-18-32-18T33 48z" />
      <path class="arm" d="M108 132q8 58-34 62" />
      <path class="cup" d="M58 176h24v26a8 8 0 0 1-8 8h-8a8 8 0 0 1-8-8z" />
    </g>
  </svg>
  <div class="s-o d-jbo-notes d-z1 d-scenery" :style="at(866, 44, 76, 240)">
    <i style="--c: var(--s-mint)" /><i style="--c: var(--s-violet)" /><i style="--c: var(--s-coral)" />
  </div>

  <!-- The big screen -->
  <div class="s-o d-jbo-screen d-z2 d-scenery" :style="[at(170, 12, 660, 328), whose]">
    <div class="d-jbo-head">
      <i class="d-jbo-live" />
      <b>{{ fr ? 'Point d’équipe' : 'Team stand-up' }}</b>
      <span class="d-jbo-holder">
        <Gamepad2 />
        <span class="d-jbo-swap">
          <em :class="{ on: !yan }">Kim</em>
          <em :class="{ on: yan }">Yan</em>
        </span>
      </span>
    </div>

    <!-- Open tickets -->
    <div class="s-o d-jbo-tile" :style="tile('tickets')">
      <p>{{ fr ? 'Tickets ouverts' : 'Open tickets' }}</p>
      <b class="d-jbo-big d-jbo-roll"><span :class="{ next: fewer }"><i>12</i><i>11</i></span></b>
      <span class="d-jbo-bars"><i v-for="(v, k) in BARS" :key="k" :style="{ height: `${k === 6 && fewer ? v - 14 : v}%` }" /></span>
    </div>

    <!-- On call -->
    <div class="s-o d-jbo-tile" :style="tile('call')">
      <p>{{ fr ? 'Astreinte' : 'On call' }}</p>
      <span class="d-jbo-call"><i>K</i><b>Kim</b></span>
    </div>

    <!-- Releases, which opens -->
    <div class="s-o d-jbo-tile" :class="{ open: opened === 'releases' }" :style="tile('releases')">
      <p>{{ fr ? 'Mises en ligne' : 'Releases' }}</p>
      <b class="d-jbo-count d-jbo-roll"><span :class="{ next: shipped }"><i>7</i><i>8</i></span></b>
      <div class="d-jbo-small">
        <svg viewBox="0 0 390 80" preserveAspectRatio="none">
          <path class="area" d="M0 70L65 58 130 64 195 40 260 46 325 24 390 14V80H0z" />
          <path class="line" d="M0 70L65 58 130 64 195 40 260 46 325 24 390 14" />
        </svg>
      </div>
      <div class="d-jbo-detail">
        <div class="d-jbo-row">
          <b>{{ fr ? 'Recherche' : 'Search' }}</b>
          <span class="d-jbo-tag ok"><Check />{{ fr ? 'en ligne' : 'live' }}</span>
        </div>
        <div class="d-jbo-row">
          <b>Exports</b>
          <span class="d-jbo-progress"><i :class="{ done: shipped }" /></span>
          <span class="d-jbo-status">
            <span class="d-jbo-tag" :class="{ on: !shipped }">64 %</span>
            <span class="d-jbo-tag ok" :class="{ on: shipped }"><Check />{{ fr ? 'en ligne' : 'live' }}</span>
          </span>
        </div>
        <div class="d-jbo-week">
          <span v-for="(v, k) in WEEK" :key="k">
            <i :class="{ today: k === 4 }" :style="{ height: `calc(var(--u) * ${(k === 4 && shipped ? 2 : v) * 26})` }" />
            <small>{{ (fr ? 'LMMJV' : 'MTWTF')[k] }}</small>
          </span>
        </div>
      </div>
    </div>

    <!-- Services, which opens too -->
    <div class="s-o d-jbo-tile" :class="{ open: opened === 'services', fixed: mailed }" :style="tile('services')">
      <p>Services</p>
      <div class="d-jbo-small d-jbo-pills">
        <span v-for="s in ['web', 'api']" :key="s"><i />{{ s }}</span>
        <span class="mail" :class="{ alarm: is('take') }"><i />mail</span>
        <span><i />{{ fr ? 'base' : 'data' }}</span>
      </div>
      <div class="d-jbo-detail">
        <div class="d-jbo-row">
          <i class="d-jbo-dot" />
          <b>web · api · {{ fr ? 'base' : 'data' }}</b>
          <span class="d-jbo-tag ok"><Check />OK</span>
        </div>
        <div class="d-jbo-row">
          <i class="d-jbo-dot mail" />
          <b>mail</b>
          <span class="d-jbo-status">
            <span class="d-jbo-tag bad" :class="{ on: !mailed }">{{ fr ? 'lent' : 'slow' }}</span>
            <span class="d-jbo-tag ok" :class="{ on: mailed }"><Check />OK</span>
          </span>
        </div>
        <div class="d-jbo-todo">
          <span class="d-jbo-box"><Check /></span>
          <b>{{ fr ? 'Relancer la file d’envoi' : 'Restart the send queue' }}</b>
        </div>
      </div>
    </div>

    <!-- One focus, in the colour of who holds the pad -->
    <div class="s-o d-jbo-focus" :style="ring">
      <span class="d-jbo-swap">
        <em :class="{ on: !yan }">Kim</em>
        <em :class="{ on: yan }">Yan</em>
      </span>
    </div>
    <i v-if="pressA" :key="`h${beat}`" class="d-jbo-hit" :style="hit" />
    <i v-if="is('take', 'home')" :key="`f${beat}`" class="d-jbo-flash" />
  </div>

  <!-- The high table -->
  <svg class="s-o d-jbo-table d-z2 d-scenery" viewBox="0 0 700 60" :style="at(150, 462, 700, 60)">
    <rect class="top" width="700" height="15" rx="7" />
    <path class="leg" d="M340 15h20v45h-20z" />
  </svg>

  <!-- The arms: one per hand, from a shoulder to wherever the hand is -->
  <i v-for="a in arms" :key="a.id" class="d-jbo-arm d-z3" :class="a.who" :style="a.style"><b /></i>

  <!-- Kim and Yan, seen from behind -->
  <div v-for="p in PEOPLE" :key="p.who" class="s-o d-jbo-person d-z3 d-scenery" :class="[p.who, { holds: p.who === (yan ? 'yan' : 'kim') }]" :style="at(p.x, 348, 144, 190)">
    <div>
      <svg viewBox="0 0 144 190">
        <path class="neck" d="M57 48h30v36q-15 10-30 0z" />
        <path class="body" d="M4 190v-72q0-46 68-46t68 46v72z" />
        <circle class="head" cx="72" cy="33" r="31" />
        <circle v-if="p.who === 'kim'" class="head" cx="72" cy="1" r="13" />
        <path v-else class="head" d="M41 34q-6 26 5 34h52q11-8 5-34z" />
      </svg>
      <span>{{ p.name }}</span>
    </div>
  </div>

  <!-- The one gamepad -->
  <div class="s-o d-jbo-pad d-z3" :style="[at(padX - 100, 384, 200, 126), whose]">
    <div class="d-jbo-pad__float">
      <svg viewBox="0 0 270 170">
        <path class="shoulder" d="M46 22q4-16 30-16t30 12zM224 22q-4-16-30-16t-30 12z" />
        <path class="body" d="M60 14h150c32 0 44 26 52 76l6 38c4 30-28 44-46 22l-26-30H74l-26 30c-18 22-50 8-46-22l6-38c8-50 20-76 52-76z" />
        <rect class="light" x="112" y="14" width="46" height="11" rx="5.5" />
        <circle class="well" cx="64" cy="56" r="28" />
        <g class="cap" :class="stick"><circle cx="64" cy="56" r="19" /><circle class="dimple" cx="64" cy="56" r="9" /></g>
        <path class="chevron" :class="{ on: stick === 'up' }" d="M55 24l9-9 9 9" />
        <path class="chevron" :class="{ on: stick === 'down' }" d="M55 88l9 9 9-9" />
        <path class="cross" d="M93 77h16v16h16v16h-16v16H93v-16H77V93h16z" />
        <circle class="well" cx="170" cy="100" r="20" />
        <circle class="cap2" cx="170" cy="100" r="13" />
        <g class="keys">
          <circle cx="206" cy="33" r="12.5" />
          <circle cx="183" cy="56" r="12.5" />
          <g :key="`a${beat}`" class="key" :class="{ on: pressA }"><circle cx="206" cy="79" r="15" /><text x="206" y="85">A</text></g>
          <g :key="`b${beat}`" class="key" :class="{ on: pressB }"><circle cx="232" cy="56" r="15" /><text x="232" y="62">B</text></g>
        </g>

        <!-- The thumbs of who holds it: while it is passed, one of each -->
        <g class="thumb" :class="yan ? 'yan' : 'kim'" :style="{ transform: `translate(${left[0]}px, ${left[1]}px)` }"><path d="M-46 62Q-38 14-3 5" /></g>
        <g class="thumb" :class="yan || is('give') ? 'yan' : 'kim'" :style="{ transform: `translate(${right[0]}px, ${right[1]}px)` }"><path d="M36 58Q34 16 3 5" /></g>

        <circle v-if="used" :key="`r${beat}`" class="ripple" :cx="used[0]" :cy="used[1]" r="26" />
      </svg>
    </div>
  </div>

  <!-- What is pressed leaves the pad for the screen -->
  <i v-if="pressed" :key="`s${beat}`" class="d-jbo-signal d-z3" :style="signal" />
</template>

<script lang="ts">
/** Kim goes up to the releases, opens and closes them, passes the pad as mail turns slow; Yan goes down to the
 *  services, ticks the fix, closes; the pad comes back to Kim. At rest: the pad in two hands, one of each. */
export const score = {
  beats: ['up', 'open', 'live', 'back', 'give', 'take', 'down', 'look', 'tick', 'shut', 'home'],
  rest: 'give',
  pace: 950,
  close: true,
}
</script>

<script setup lang="ts">
import { computed } from 'vue'
import { Check, Gamepad2 } from '@lucide/vue'
import { at } from '../../stage/beats'
import { useScene } from '../../stage/scene'

const { is, span, beat, fr } = useScene()

type Name = 'tickets' | 'call' | 'releases' | 'services'
type Point = [number, number]
/** The tiles, in units of the screen; an opened one takes `FULL`. */
const BOX: Record<Name, [number, number, number, number]> = {
  tickets: [14, 54, 200, 140],
  releases: [228, 54, 418, 140],
  call: [14, 208, 200, 106],
  services: [228, 208, 418, 106],
}
const FULL: [number, number, number, number] = [14, 54, 632, 260]
const BARS = [52, 70, 46, 84, 62, 76, 58]
const WEEK = [2, 1, 3, 1, 1]
const PEOPLE = [
  { who: 'kim', name: 'Kim', x: 148 },
  { who: 'yan', name: 'Yan', x: 708 },
]

const yan = computed(() => span('take', 'shut'))
const whose = computed(() => ({ '--who': yan.value ? 'var(--s-blue)' : 'var(--s-coral)' }))
const shipped = computed(() => span('live', 'shut'))
/** The fix holds until mail turns slow again, as Yan takes the pad: a new ticket, and a reason to take it. */
const mailed = computed(() => !span('take', 'look'))
const fewer = computed(() => span('shut') || span('up', 'give'))
const opened = computed<Name | undefined>(() => (is('open', 'live') ? 'releases' : is('look', 'tick') ? 'services' : undefined))
const focus = computed<Name>(() => (span('down') ? 'services' : 'releases'))

function tile(name: Name) {
  const open = opened.value === name
  const [x, y, w, h] = open ? FULL : BOX[name]
  const away = !!opened.value && !open
  return [at(x, y, w, h, { scale: away ? 0.93 : 1 }), { opacity: away ? 0.16 : 1, zIndex: open || focus.value === name ? 2 : 1 }]
}
const ring = computed(() => {
  const [x, y, w, h] = opened.value ? FULL : BOX[focus.value]
  return at(x - 6, y - 6, w + 12, h + 12)
})

const stick = computed(() => (is('up') ? 'up' : is('down') ? 'down' : ''))
const pressA = computed(() => is('open', 'look', 'tick'))
const pressB = computed(() => is('back', 'shut'))
const pressed = computed(() => pressA.value || pressB.value || !!stick.value)
const u = (n: number) => `calc(var(--u) * ${n})`
/** Around what A acts on: the tile as it was before it opens, then the box to tick. */
const hit = computed(() => {
  const [x, y, w, h] = is('tick') ? [48, 231, 34, 34] : BOX[focus.value]
  return { left: u(x), top: u(y), width: u(w), height: u(h) }
})

/** Where the pad is: with Kim, between the two, with Yan. */
const padX = computed(() => (is('give') ? 500 : yan.value ? 608 : 392))
/** From the control being used to the middle of what it acts on. */
const signal = computed(() => {
  const [x, y, w, h] = opened.value ? FULL : BOX[focus.value]
  const from: Point = [padX.value + (stick.value ? -53 : 53), 420]
  return {
    ...whose.value,
    left: u(from[0]),
    top: u(from[1]),
    '--dx': u(170 + x + w / 2 - from[0]),
    '--dy': u(12 + y + h / 2 - from[1]),
  }
})

/** The tips of the thumbs, on the drawing of the gamepad. */
const left = computed<Point>(() => (stick.value === 'up' ? [55, 52] : stick.value === 'down' ? [55, 72] : [55, 62]))
const right = computed<Point>(() => (pressB.value ? [241, 68] : pressA.value ? [215, 90] : [222, 100]))
const used = computed<Point | null>(() => (pressA.value ? [206, 79] : pressB.value ? [232, 56] : stick.value ? [64, 56] : null))

/** A hand on a grip of the pad, or hanging by its owner. */
const arms = computed(() => {
  const grip = (side: -1 | 1): Point => [padX.value + side * 76, 481]
  const give = is('give')
  const kim = !yan.value
  const list: [id: string, who: string, from: Point, to: Point][] = [
    ['kl', 'kim', [184, 452], kim ? grip(-1) : [164, 540]],
    ['kr', 'kim', [258, 446], kim && !give ? grip(1) : [276, 540]],
    ['nl', 'yan', [742, 446], yan.value ? grip(-1) : [724, 540]],
    ['nr', 'yan', [816, 452], yan.value || give ? grip(1) : [836, 540]],
  ]
  return list.map(([id, who, from, to]) => {
    const dx = to[0] - from[0]
    const dy = to[1] - from[1]
    // Angles of the left-hand side stay near 0, those of the right-hand side near 180, so no arm spins the long way.
    let angle = (Math.atan2(dy, dx) * 180) / Math.PI
    if (who === 'yan' && angle < 0) angle += 360
    return { id, who, style: { left: u(from[0]), top: u(from[1] - 19), width: u(Math.hypot(dx, dy)), rotate: `${angle}deg` } }
  })
})
</script>
