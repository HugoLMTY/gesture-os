<!-- 21:00, curtains drawn: the finished pair on the big screen, handled from the sofa with a gamepad. The stick turns it,
     RB goes from one detail to the next and every detail is blacked out, RT held opens it into its parts. -->
<template>
  <!-- What the screen throws on the wall. -->
  <i class="s-o l-reveal-halo d-z1 d-scenery" :class="{ on: lit }" :style="at(60, -110, 880, 580)" />

  <!-- Curtains, drawn. -->
  <svg class="s-o l-reveal-curtain d-z1 d-scenery" :style="at(-30, -10, 176, 530)" viewBox="0 0 176 530">
    <path d="M0 0h150c-8 180 22 340 4 530H0z" />
    <path class="fold" d="M30 0c-10 190 14 350 2 530h26c14-190-12-350 0-530zM92 0c-8 180 18 340 4 530h24c16-190-12-360-2-530z" />
  </svg>
  <svg class="s-o l-reveal-curtain d-z1 d-scenery" :style="at(854, -10, 176, 530)" viewBox="0 0 176 530">
    <path d="M176 0H26c8 180-22 340-4 530h154z" />
    <path class="fold" d="M146 0c10 190-14 350-2 530h-26c-14-190 12-350 0-530zM84 0c8 180-18 340-4 530H56c-16-190 12-360 2-530z" />
  </svg>

  <!-- The big screen. -->
  <div class="s-o d-tv l-reveal-tv d-z2 d-scenery" :class="{ on: lit }" :style="at(...TV)"><Set v-model:marks="marks" :build="reveal" :beat="beat" /></div>

  <!-- The turn: an arc under the pair that fills toward where the stick leans. -->
  <svg class="s-o l-reveal-arc d-z2" :class="{ left: is('left'), right: is('right') }" :style="at(350, 276, 300, 56, { show: is('left', 'right') })" viewBox="0 0 300 56">
    <path class="rail" d="M12 8C40 56 260 56 288 8" />
    <path class="fill fill--left" d="M150 44C91 44 33 37 12 8" pathLength="100" />
    <path class="fill fill--right" d="M150 44C209 44 267 37 288 8" pathLength="100" />
    <path class="head head--left" d="M10 25 12 8 28 14" />
    <path class="head head--right" d="M290 25 288 8 272 14" />
  </svg>

  <!-- From each detail to its place on the pair. -->
  <svg class="s-o l-reveal-leads l-live d-z2" :style="at(0, 0, 1000, 520)" viewBox="0 0 1000 520">
    <g v-for="l in tags" :key="l.key" :class="{ on: l.on }">
      <line :x1="l.from[0]" :y1="l.from[1]" :x2="l.to[0]" :y2="l.to[1]" />
      <circle :cx="l.to[0]" :cy="l.to[1]" r="5" />
    </g>
  </svg>
  <div v-for="l in tags" :key="l.key" class="s-o d-z2" :style="at(l.x, l.y, l.w, 36, { show: l.on })">
    <div class="l-reveal-tag" :class="{ on: l.on, hot: l.hot }">{{ l.label }}<i :style="{ width: u(l.ink) }" />{{ l.unit }}</div>
  </div>

  <!-- The focus of the gamepad. -->
  <div class="s-o l-reveal-focus d-z2" :style="at(focus.x - 8, focus.y - 8, focus.w + 16, 52, { show: span('tag1', 'tag2') })"><i /><i /><i /><i /></div>

  <!-- Close enough to see, and that is when the bar arrives. -->
  <div class="s-o l-reveal-bar d-z2" :class="{ on: is('nope') }" :style="at(262, 130, 476, 100)">
    <i /><b>{{ fr ? 'Bien tenté.' : 'Nice try.' }}</b>
  </div>

  <!-- The button, echoed on the screen next to what it did. -->
  <div class="s-o l-reveal-echo d-z2" :style="at(echo[0], echo[1], 0, 0, { show: !span('half', 'close') })">
    <div v-if="!span('half', 'close')" :key="beat" class="l-reveal-echo__in" :class="{ held: is('zoom'), full: is('nope') }">
      <svg viewBox="-30 -30 60 60"><circle r="26" pathLength="100" /></svg>
      <span>
        <ChevronLeft v-if="is('left')" /><template v-if="is('left', 'right')">L</template><ChevronRight v-if="is('right')" />
        <template v-if="is('zoom', 'nope')">R<ChevronUp /></template>
        <template v-else-if="!is('left', 'right')">{{ button }}</template>
      </span>
      <i />
    </div>
  </div>

  <!-- The trigger, and how far it is pressed. -->
  <div class="s-o l-reveal-gauge d-z2" :style="at(690, 312, 0, 0, { show: span('half', 'close') })">
    <svg viewBox="-30 -30 60 60">
      <circle class="rail" r="26" />
      <circle class="fill" r="26" pathLength="100" :style="{ strokeDashoffset: 100 - press * 100 }" />
    </svg>
    <span>RT</span>
  </div>

  <!-- The sofa, seen from behind. -->
  <svg class="s-o l-reveal-sofa d-z3 d-scenery" :class="{ on: lit }" :style="at(96, 420, 800, 110)" viewBox="0 0 800 110">
    <path class="back" d="M0 110V62q0-22 22-22h34V34Q56 8 86 8h288q22 0 26 14 4-14 26-14h288q30 0 30 26v6h34q22 0 22 22v48z" />
    <path class="rim" d="M58 30q4-22 28-22h288q22 0 26 14 4-14 26-14h288q28 0 30 24" />
  </svg>

  <!-- The gamepad, in two hands: the control in use lights up, and a finger is on it. -->
  <div class="s-o l-reveal-pad d-z4" :style="at(350, 328, 300, 189)">
    <div class="l-reveal-pad__float">
      <svg viewBox="0 0 270 170">
        <path class="sleeve" d="M14 164-30 236M256 164l44 72" />

        <!-- Behind the shell, a thin lip of each: the trigger, the two bumpers, and the forefinger on them. -->
        <path class="rt" :class="{ on: press > 0 }" :style="{ transform: `translate(0, ${press * 7}px)` }" d="M170 20C173 6 182-1 196-1s26 5 30 21z" />
        <path class="lb" d="M100 16C94 9 80 8 60 9C37 10 22 21 16 38l14 3z" />
        <path :key="`rb${beat}`" class="rb" :class="{ on: span('tag1', 'tag2') }" d="M216 12c20-2 34 10 40 28l-14 3z" />
        <path class="finger" :d="finger" :style="{ d: `path('${finger}')` }" />

        <path class="body" d="M60 14h150c32 0 44 26 52 76l6 38c4 30-28 44-46 22l-24-18H72l-24 18c-18 22-50 8-46-22l6-38c8-50 20-76 52-76z" />

        <circle class="well" cx="68" cy="60" r="32" />
        <g class="cap" :class="stick"><circle cx="68" cy="60" r="21" /><circle class="dimple" cx="68" cy="60" r="10" /></g>
        <path class="cross" d="M99 80h14v14h14v14h-14v14H99v-14H85V94h14z" />
        <circle class="well" :class="{ on: is('zoom', 'nope') }" cx="163" cy="100" r="21" />
        <g class="cap2" :class="{ on: is('zoom', 'nope') }"><circle cx="163" cy="100" r="13" /></g>
        <path class="menu" d="M116 46h12M142 46h12" />
        <g class="keys">
          <circle cx="202" cy="40" r="11" />
          <circle cx="180" cy="62" r="11" />
          <circle cx="202" cy="84" r="11" />
          <g :key="`b${beat}`" class="key" :class="{ on: is('shut', 'back') }"><circle cx="224" cy="62" r="12" /><text x="224" y="67">B</text></g>
        </g>

        <!-- The two thumbs. -->
        <path class="palm" d="M14 108c18-6 30 14 30 30s-16 34-32 30-20-16-18-32 8-25 20-28zM256 108c-18-6-30 14-30 30s16 34 32 30 20-16 18-32-8-25-20-28z" />
        <g class="thumb" :style="{ transform: `translate(${left}px, 66px)` }"><path d="M-55 62Q-44 18-4 6" /></g>
        <path class="thumb thumb--right" :d="thumb" :style="{ d: `path('${thumb}')` }" />

        <circle v-if="used" :key="`r${beat}`" class="ripple" :cx="used[0]" :cy="used[1]" r="14" />
      </svg>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { ChevronLeft, ChevronRight, ChevronUp } from '@lucide/vue'
import { at } from '../../stage/beats'
import { useScene } from '../../stage/scene'
import { useMarks } from './marks'
import { PRESS, reveal } from './sets/reveal'
import Set from './three/Set.vue'

const { is, span, beat, fr } = useScene()
const TV: [number, number, number, number] = [152, 16, 696, 352]
const { marks, spot } = useMarks(TV)
const u = (n: number) => `calc(var(--u) * ${n})`

const lit = computed(() => !is('left', 'right', 'back'))
// The two details: where each label is, and the edge its line starts from. They arrive one by one and stay.
const tags = computed(() => {
  const all = [
    { key: 'does', label: fr.value ? 'Sert à :' : 'Does:', unit: '', ink: 84, x: 620, y: 58, w: fr.value ? 194 : 176, mark: 'lens', from: 'bottom', first: 'tag1' },
    { key: 'battery', label: fr.value ? 'Autonomie :' : 'Battery:', unit: 'h', ink: 26, x: 182, y: 248, w: fr.value ? 180 : 156, mark: 'arm', from: 'top', first: 'tag2' },
  ]
  return all.map((t) => ({
    ...t,
    on: span(t.first, 'tag2'),
    hot: is(t.first),
    from: [t.x + t.w / 2, t.from === 'top' ? t.y : t.y + 36] as [number, number],
    to: spot(t.mark),
  }))
})
const focus = computed(() => tags.value[is('tag2') ? 1 : 0]!)

const ECHO: Record<string, [number, number]> = {
  left: [318, 294], right: [682, 294], tag1: [586, 76], tag2: [392, 268], shut: [500, 302], zoom: [776, 290], nope: [776, 290], back: [500, 302],
  // Hidden while the trigger has its gauge: it waits where the right stick will want it.
  half: [776, 290], open: [776, 290], close: [776, 290],
}
const echo = computed(() => ECHO[beat.value] ?? ECHO.back!)
const button = computed(() => (is('shut', 'back') ? 'B' : 'RB'))
const press = computed(() => PRESS[beat.value] ?? 0)

const stick = computed(() => (is('left') ? 'west' : is('right') ? 'east' : ''))
const left = computed(() => (is('left') ? 58 : is('right') ? 80 : 69))
/** The forefinger comes from behind: it rides the trigger down, and goes to the bumper for the details. */
const finger = computed(() => {
  if (span('tag1', 'tag2')) return 'M236 46C245 36 245 25 236 19'
  const y = (n: number) => n + press.value * 7
  return `M242 44C242 ${y(18)} 225 ${y(6)} 205 ${y(6)}`
})
/** The right thumb, from the palm to what it uses: its tip and the way there. */
const thumb = computed(() => {
  if (is('shut', 'back')) return 'M258 140Q262 98 228 72'
  if (is('zoom', 'nope')) return 'M258 140Q218 92 165 95'
  return 'M258 140Q246 98 206 84'
})
const used = computed<[number, number] | undefined>(() => {
  if (is('left', 'right')) return [68, 60]
  if (is('shut', 'back')) return [224, 62]
  if (is('zoom')) return [163, 100]
  if (span('tag1', 'tag2')) return [236, 22]
  return undefined
})
</script>
