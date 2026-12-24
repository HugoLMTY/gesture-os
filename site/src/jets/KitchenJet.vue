<!-- Noa's hands are in the dough: a swipe in the air turns the recipe's step, a held pinch starts the timer, which
     also lands on the phone, and a swipe back closes the loop. The camera's hand has an echo on the screen. -->
<template>
  <!-- A shelf, out of the way of the screens. -->
  <div class="s-o d-jkm-shelf d-z1 d-scenery" :style="at(726, 62, 134, 100)">
    <i class="d-jkm-jar d-jkm-jar--a"><em /></i>
    <i class="d-jkm-jar d-jkm-jar--b"><em /></i>
    <i class="d-jkm-jar d-jkm-jar--c"><em /></i>
    <i class="d-jkm-plank" />
  </div>

  <div class="s-o d-jkm-stand d-z2 d-scenery" :style="at(380, 360, 120, 66)" />

  <!-- The kitchen screen. Everything in it is in screen units. -->
  <div class="s-o d-tablet d-jkm-tablet d-z2 d-scenery" :style="at(170, 22, 540, 344)">
    <header class="d-jkm-head">
      <b>{{ fr ? 'Brioches à la cannelle' : 'Cinnamon buns' }}</b>
      <span class="d-jkm-steps">
        <i v-for="n in 3" :key="n" :class="{ on: n - 1 === page, done: n - 1 < page }" />
        <em>{{ page + 1 }} / 3</em>
      </span>
    </header>

    <div class="d-jkm-pages">
      <section v-for="(s, i) in steps" :key="i" class="s-o d-jkm-page" :style="at((i - page) * 540, 0, 540, 292)">
        <div class="d-jkm-art">
          <!-- Flat drawings: the bowl with its flour, then the dough rolled out. -->
          <svg v-if="i === 0" viewBox="0 0 200 260">
            <ellipse class="shade" cx="100" cy="212" rx="78" ry="10" />
            <path class="spoon" d="M128 132 172 54" />
            <ellipse class="dough" cx="100" cy="134" rx="66" ry="30" />
            <path class="bowl" d="M26 134h148c0 46-32 76-74 76s-74-30-74-76z" />
            <path class="rim" d="M22 134h156" />
            <path class="egg" d="M52 62c16 0 24 18 24 30a24 24 0 0 1-48 0c0-12 8-30 24-30z" />
            <circle class="flour" cx="108" cy="78" r="5" /><circle class="flour" cx="122" cy="98" r="4" /><circle class="flour" cx="96" cy="100" r="3" />
          </svg>
          <svg v-else viewBox="0 0 200 260">
            <rect class="board" x="14" y="56" width="172" height="164" rx="16" />
            <path class="sheet" d="M36 80h128v96H36z" />
            <path class="swirl" d="M54 98h.1M84 92h.1M116 102h.1M146 94h.1M68 118h.1M100 124h.1M132 120h.1M52 140h.1M84 144h.1M116 140h.1M148 142h.1" />
            <rect class="roll" x="30" y="156" width="132" height="42" rx="21" />
            <circle class="end" cx="151" cy="177" r="21" />
            <path class="coil" d="M151 177a4 4 0 0 1 8 0a8 8 0 0 1-16 0a12 12 0 0 1 24 0" />
            <rect class="pin" x="52" y="24" width="96" height="22" rx="11" />
            <path class="grip" d="M30 35h22M148 35h22" />
          </svg>
        </div>
        <div class="d-jkm-text">
          <b>{{ s.title }}</b>
          <ul>
            <li v-for="(line, k) in s.list" :key="k" :class="{ on: ticked(i, k) }">
              <span><Check aria-hidden="true" /></span>{{ line }}
            </li>
          </ul>
        </div>
      </section>
    </div>

    <!-- The button the pinch holds, then the timer that grows out of it. -->
    <div class="s-o d-jkm-pill" :class="{ held: is('aim', 'pinch') }" :style="at((page - 1) * -540 + 262, 254, 196, 48, { show: span('swipe', 'pinch') })">
      <TimerIcon aria-hidden="true" />{{ fr ? 'Minuteur 12 min' : 'Timer 12 min' }}
    </div>
    <div class="s-o d-jkm-card" :style="timerStyle">
      <div class="d-jkm-card__in" :class="{ on: span('start', 'back') }">
        <svg viewBox="-50 -50 100 100"><circle r="40" /><circle class="fill" r="40" pathLength="100" :style="{ strokeDasharray: `${arc} 100` }" /></svg>
        <TimerIcon class="d-jkm-card__icon" aria-hidden="true" />
        <p><b>{{ time }}</b><em>{{ fr ? 'La pâte lève' : 'Dough rising' }}</em></p>
      </div>
    </div>

    <!-- The echo of the hand: a halo that follows it, the trail of a swipe, the ring of a held pinch. -->
    <div class="s-o d-jkm-trail" :class="{ on: is('swipe') }" :style="at(100, 208, 320, 20, { show: is('swipe') })"><i /></div>
    <div class="s-o d-jkm-trail d-jkm-trail--back" :class="{ on: is('back') }" :style="at(80, 208, 310, 20, { show: is('back') })"><i /></div>
    <div class="s-o d-jkm-echo" :class="{ pinch: pinching }" :style="at(echo[0] - 170, echo[1] - 22, 0, 0, { show: !is('read', 'sent', 'knead') })">
      <i class="d-jkm-halo" />
      <i class="d-jkm-dot" />
      <svg viewBox="-50 -50 100 100" :class="{ on: span('pinch', 'start'), gone: is('start') }"><circle r="38" pathLength="100" /></svg>
      <i class="d-jkm-ripple" :class="{ on: is('start') }" />
    </div>
  </div>
  <i class="s-o d-jkm-lens d-z2 d-scenery" :class="{ on: !is('read') }" :style="at(434, 12, 12, 12)" />

  <!-- The counter and what is on it. -->
  <div class="s-o d-jkm-counter d-z3 d-scenery" :style="at(-200, 422, 1400, 110)" />
  <div class="s-o d-jkm-mug d-z3 d-scenery" :style="at(142, 344, 60, 92)">
    <svg viewBox="0 0 60 92">
      <path class="steam" d="M20 38c-9-9 7-14 0-27" />
      <path class="steam steam--b" d="M34 40c-9-9 7-14 0-30" />
      <path class="handle" d="M43 56c17-2 17 24-1 21" />
      <path class="cup" d="M6 46h40v32c0 8-6 12-12 12H18c-6 0-12-4-12-12z" />
    </svg>
  </div>
  <div class="s-o d-jkm-bowl d-z3 d-scenery" :style="at(214, 362, 150, 86)">
    <div class="d-jkm-bowl__dough" :class="{ risen: span('sent', 'back'), pressed: is('knead') }"><i /></div>
    <svg viewBox="0 0 150 86"><path d="M8 34h134c0 30-28 50-67 50S8 64 8 34z" /></svg>
    <span class="d-jkm-puff" :class="{ on: is('knead') }"><i v-for="n in 6" :key="n" /></span>
  </div>
  <svg class="s-o d-jkm-pin d-z3 d-scenery" viewBox="0 0 190 30" :style="at(384, 452, 190, 30, { turn: -5 })">
    <path class="grip" d="M8 15h30M152 15h30" /><rect x="34" y="4" width="122" height="22" rx="11" />
  </svg>
  <svg class="s-o d-jkm-dust d-z3 d-scenery" viewBox="0 0 560 60" :style="at(170, 436, 560, 60)">
    <circle v-for="(d, k) in DUST" :key="k" :cx="d[0]" :cy="d[1]" :r="d[2]" />
  </svg>

  <!-- The phone on the counter, which gets the timer too. -->
  <div class="s-o d-phone d-jkm-phone d-z3 d-scenery" :style="at(746, 234, 100, 194)">
    <div class="d-jkm-phone__in" :class="{ bump: is('sent') }">
      <div class="d-jkm-idle" :class="{ off: span('sent', 'back') }"><b>7:30</b><ChefHat aria-hidden="true" /></div>
      <div class="d-jkm-mini" :class="{ on: span('sent', 'back') }">
        <svg viewBox="-50 -50 100 100"><circle r="40" /><circle class="fill" r="40" pathLength="100" :style="{ strokeDasharray: `${arc} 100` }" /></svg>
        <b>{{ time }}</b><em>{{ fr ? 'La pâte' : 'Dough' }}</em>
      </div>
    </div>
  </div>
  <i class="s-o d-jkm-foot d-z3 d-scenery" :style="at(736, 420, 120, 16)" />

  <!-- From one screen to the other: both edges light up, and the timer crosses. -->
  <i class="s-o s-glow d-jkm-edge d-z3 d-scenery" :style="at(712, 236, 6, 110, { show: is('start', 'sent') })" />
  <i class="s-o s-glow d-jkm-edge d-z3 d-scenery" :style="at(736, 276, 6, 110, { show: is('sent') })" />
  <i class="s-o s-wave d-jkm-wave d-z3" :class="{ on: is('sent') }" :style="at(715, 300, 0, 0)" />
  <div class="s-o d-jkm-fly d-z3" :style="flyStyle">
    <span :class="{ on: is('sent') }"><TimerIcon aria-hidden="true" /></span>
  </div>

  <!-- Noa's hand, seen by the camera, floured. -->
  <Hand class="d-z4" :class="{ 'd-jkm-kneading': is('knead') }" :x="hand[0]" :y="hand[1]" :pinch="pinching" :size="HAND" :turn="turn" />
  <div class="s-o d-jkm-floured d-z4" :class="{ 'd-jkm-kneading': is('knead') }" :style="at(hand[0], hand[1], HAND, HAND, { turn })">
    <div>
      <i v-for="(g, k) in GRAINS" :key="k" :class="`g${k}`" :style="{ left: u(g[0]), top: u(g[1]), width: u(g[2]), height: u(g[2]) }" />
    <b v-for="n in 4" :key="n" :class="`f${n}`" />
    </div>
  </div>
  <svg class="s-o d-jkm-speed d-z4" :class="{ on: is('swipe', 'back'), back: is('back') }" viewBox="0 0 80 90" :style="at(is('back') ? hand[0] - 40 : hand[0] + 184, hand[1] + 40, 80, 90, { show: is('swipe', 'back') })">
    <path d="M8 16h56M20 44h52M6 72h44" />
  </svg>
</template>

<script lang="ts">
/**
 * `read` step 1. `reach` the hand comes up, its echo shows. `swipe` step 2. `aim` the echo on the timer's button.
 * `pinch` held, the ring fills. `start` the timer grows. `sent` it lands on the phone too. `knead` back to the dough.
 * `back` a swipe the other way: step 1, the timer put away.
 */
export const score = {
  beats: ['read', 'reach', 'swipe', 'aim', 'pinch', 'start', 'sent', 'knead', 'back'],
  rest: 'sent',
  pace: 950,
}
</script>

<script setup lang="ts">
import { computed } from 'vue'
import { Check, ChefHat, Timer as TimerIcon } from '@lucide/vue'
import Hand from '../stage/Hand.vue'
import { at } from '../stage/beats'
import { useScene } from '../stage/scene'

const { is, span, beat, fr } = useScene()

const HAND = 250
const u = (n: number) => `calc(var(--u) * ${n})`
// Flour stuck on the hand (left, top, size), and on the counter (x, y, radius).
const GRAINS = [[92, 34, 7], [122, 20, 5], [151, 36, 6], [176, 62, 5], [112, 112, 9], [134, 128, 5], [96, 140, 6]]
const DUST = [
  [14, 30, 3], [34, 44, 2], [52, 20, 2], [196, 36, 4], [214, 50, 2], [238, 22, 2.5], [262, 46, 3], [430, 40, 3], [452, 20, 2], [470, 48, 4], [500, 28, 2], [540, 44, 3],
]

const page = computed(() => (span('swipe', 'knead') ? 1 : 0))
const steps = computed(() => [
  {
    title: fr.value ? 'Pétrir la pâte' : 'Knead the dough',
    list: fr.value ? ['Farine et lait tiède', 'Levure, un œuf', 'Pétrir 8 min'] : ['Flour, warm milk', 'Yeast, one egg', 'Knead 8 min'],
  },
  {
    title: fr.value ? 'Étaler et rouler' : 'Roll and fill',
    list: fr.value ? ['Étaler en rectangle', 'Beurre et cannelle', 'Laisser lever'] : ['Roll it out flat', 'Butter, cinnamon', 'Let it rise'],
  },
])
// Step 1 is done; on step 2 the last line is ticked by the timer's start.
const ticked = (i: number, k: number) => i === 0 || k < 2 || span('start', 'back')

// `read` keeps the last figures while the timer and the phone fade out.
const TIMES: Record<string, string> = { sent: '11:59', knead: '11:58', back: '11:57', read: '11:57' }
const time = computed(() => TIMES[beat.value] ?? '12:00')
const ARCS: Record<string, number> = { start: 100, sent: 90, knead: 80, back: 72, read: 72 }
const arc = computed(() => ARCS[beat.value] ?? 100)
// On its way out it goes up to the header, small.
const timerStyle = computed(() => (is('back', 'read') ? at(162, -20, 276, 92, { scale: 0.4, show: is('back') }) : at(240, 232, 276, 92, { show: span('start', 'knead') })))

const pinching = computed(() => span('pinch', 'sent'))

// Where the echo is on the stage, and where the hand is (its box). The hand stays under its echo.
const ECHO: Record<string, [number, number]> = {
  read: [640, 250], reach: [580, 232], swipe: [280, 232], aim: [456, 300], pinch: [456, 300], start: [456, 300], sent: [456, 300], knead: [270, 240], back: [540, 232],
}
const echo = computed(() => ECHO[beat.value]!)
const HANDS: Record<string, [number, number]> = {
  read: [528, 336], reach: [532, 268], swipe: [236, 270], aim: [420, 336], pinch: [426, 331], start: [426, 333], sent: [438, 340], knead: [194, 322], back: [504, 272],
}
const hand = computed(() => HANDS[beat.value]!)
const TURNS: Record<string, number> = { read: 8, reach: 12, swipe: -18, aim: 0, pinch: 0, start: 0, sent: 3, knead: -24, back: 18 }
const turn = computed(() => TURNS[beat.value]!)

// The copy that crosses: it waits, unseen, on the timer, then goes to the phone.
const flyStyle = computed(() =>
  span('sent', 'back') ? at(774, 290, 44, 44, { turn: 12, show: true }) : at(660, 276, 44, 44, { show: false }),
)
</script>
