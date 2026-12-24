<!-- 21:00, curtains drawn: the finished pair on the big screen, turned from the sofa with a gamepad. The stick turns it,
     A lights it, RB goes from one detail to the next, and every detail is blacked out. The neighbours saw the light. -->
<template>
  <!-- What the screen throws on the wall. -->
  <i class="s-o l-reveal-halo d-z1 d-scenery" :class="{ on: lit }" :style="at(60, -110, 880, 580)" />

  <!-- Curtains, drawn but not quite: the blue shows through the gap, on the street side. -->
  <i class="s-o l-reveal-gap d-z1 d-scenery" :class="{ on: lit }" :style="at(917, 0, 7, 530)" />
  <svg class="s-o l-reveal-curtain d-z1 d-scenery" :style="at(-30, -10, 176, 530)" viewBox="0 0 176 530">
    <path d="M0 0h150c-8 180 22 340 4 530H0z" />
    <path class="fold" d="M30 0c-10 190 14 350 2 530h26c14-190-12-350 0-530zM92 0c-8 180 18 340 4 530h24c16-190-12-360-2-530z" />
  </svg>
  <svg class="s-o l-reveal-curtain d-z1 d-scenery" :style="at(852, -10, 60, 530)" viewBox="0 0 60 530">
    <path d="M14 0h46v530H4C24 340 4 180 14 0z" />
    <path class="fold" d="M30 0c-8 190 12 350-4 530h20c14-190-6-350 2-530z" />
  </svg>
  <svg class="s-o l-reveal-curtain d-z1 d-scenery" :style="at(928, -10, 90, 530)" viewBox="0 0 90 530">
    <path d="M0 0h90v530H10C-6 340 12 160 0 0z" />
    <path class="fold" d="M30 0c10 190-10 350 6 530h22c-14-190 8-350-6-530z" />
  </svg>
  <div class="s-o l-reveal-hanger d-z2 d-scenery" :style="at(22, 84, 84, 130, { turn: 3 })">
    <i /><b>{{ fr ? 'Ne pas déranger' : 'Do not disturb' }}</b>
  </div>

  <!-- The big screen. -->
  <div class="s-o d-tv l-reveal-tv d-z2 d-scenery" :class="{ on: lit }" :style="at(...TV)"><Set v-model:marks="marks" :build="reveal" :beat="beat" /></div>

  <div class="s-o l-reveal-head d-z2" :style="at(192, 30, 240, 26)"><i />{{ fr ? 'Présentation privée' : 'Private screening' }}</div>
  <div class="s-o l-reveal-count d-z2" :style="at(582, 30, 226, 26)">
    <span>{{ fr ? 'détails' : 'details' }}<b :key="count">{{ count }}</b></span>
    <span>{{ fr ? 'lisibles' : 'readable' }}<b>0</b></span>
  </div>
  <div class="s-o l-reveal-angle d-z2" :style="at(192, 296, 74, 24)">{{ angle }}</div>

  <!-- The turn: an arc under the pair that fills toward where the stick leans. -->
  <svg class="s-o l-reveal-arc d-z2" :class="{ left: is('left'), right: is('right') }" :style="at(350, 262, 300, 56, { show: is('left', 'right') })" viewBox="0 0 300 56">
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
  <div class="s-o l-reveal-focus d-z2" :style="at(focus.x - 8, focus.y - 8, focus.w + 16, 52, { show: span('tag1', 'tag3') })"><i /><i /><i /><i /></div>

  <!-- Close enough to see, and that is when the bar arrives. -->
  <div class="s-o l-reveal-bar d-z2" :class="{ on: is('nope') }" :style="at(262, 122, 476, 96)">
    <i /><b>{{ fr ? 'Bien tenté.' : 'Nice try.' }}</b>
  </div>

  <!-- The button, echoed on the screen next to what it did. -->
  <div class="s-o l-reveal-echo d-z2" :style="at(echo[0], echo[1], 0, 0)">
    <div :key="beat" class="l-reveal-echo__in" :class="{ held: is('zoom'), full: is('nope') }">
      <svg viewBox="-30 -30 60 60"><circle r="26" pathLength="100" /></svg>
      <span>
        <ChevronLeft v-if="is('left')" /><template v-if="is('left', 'right')">L</template><ChevronRight v-if="is('right')" />
        <template v-else-if="!is('left')">{{ button }}</template>
      </span>
      <i />
    </div>
  </div>

  <!-- The sofa, seen from behind. -->
  <svg class="s-o l-reveal-sofa d-z3 d-scenery" :class="{ on: lit }" :style="at(96, 420, 800, 110)" viewBox="0 0 800 110">
    <path class="back" d="M0 110V62q0-22 22-22h34V34Q56 8 86 8h288q22 0 26 14 4-14 26-14h288q30 0 30 26v6h34q22 0 22 22v48z" />
    <path class="rim" d="M58 30q4-22 28-22h288q22 0 26 14 4-14 26-14h288q28 0 30 24" />
  </svg>

  <!-- What the evening has left, and what nobody uses. -->
  <svg class="s-o l-reveal-pizza d-z3 d-scenery" :style="at(146, 394, 156, 96, { turn: -4 })" viewBox="0 0 156 96">
    <path class="lid" d="M20 34 34 4h104l-12 30z" />
    <path class="box" d="M4 36h132v48H4z" />
    <ellipse class="crust" cx="70" cy="52" rx="56" ry="19" />
    <ellipse class="cheese" cx="70" cy="51" rx="48" ry="15" />
    <path class="gone" d="M70 51 122 42c8 8 6 18-6 23z" />
    <path class="cut" d="M70 51 30 42M70 51 46 66M70 51 84 66M70 51 58 36" />
    <circle cx="50" cy="50" r="4" /><circle cx="72" cy="42" r="4" /><circle cx="66" cy="62" r="4" /><circle cx="94" cy="56" r="4" />
  </svg>
  <svg class="s-o l-reveal-remote d-z3 d-scenery" :style="at(262, 472, 110, 34, { turn: 14 })" viewBox="0 0 110 34">
    <rect x="2" y="4" width="106" height="26" rx="12" />
    <circle cx="18" cy="17" r="6" class="power" /><circle cx="40" cy="17" r="4" /><circle cx="54" cy="17" r="4" /><circle cx="68" cy="17" r="4" />
    <path d="M82 17h16" />
  </svg>

  <!-- The phone on the arm of the sofa: the neighbours saw the light. Their question gets blacked out too. -->
  <div class="s-o d-phone l-reveal-phone d-z3 d-scenery" :style="at(730, 344, 122, 164, { turn: 4 })">
    <div class="l-reveal-phone__in" :class="{ buzz: is('tag1') }">
      <time>21:0{{ span('zoom') ? 1 : 0 }}</time>
      <div class="l-reveal-note" :class="{ on: asked, inked: span('tag2', 'nope') }">
        <em><MessageSquare />{{ fr ? '3ᵉ étage' : '3rd floor' }}</em>
        <p><span>{{ fr ? 'C’est quoi,' : 'What’s the' }}</span><span>{{ fr ? 'le bleu ?' : 'blue light?' }}</span></p>
      </div>
    </div>
  </div>
  <div class="s-o l-reveal-ping d-z3" :class="{ on: is('tag1') }" :style="at(792, 410, 0, 0)"><i /><i /></div>

  <!-- The gamepad, in two hands: the control in use lights up, and a finger is on it. -->
  <div class="s-o l-reveal-pad d-z4" :style="at(350, 326, 300, 189)">
    <div class="l-reveal-pad__float">
      <svg viewBox="0 0 270 170">
        <path class="shoulder" d="M42 24q6-18 32-18t32 14z" />
        <g class="rt" :class="{ on: is('zoom', 'nope') }">
          <path d="M184 2q2-18 20-18t22 20l-2 8h-40z" />
          <text x="205" y="-1">RT</text>
        </g>
        <path class="body" d="M60 14h150c32 0 44 26 52 76l6 38c4 30-28 44-46 22l-26-30H74l-26 30c-18 22-50 8-46-22l6-38c8-50 20-76 52-76z" />
        <g :key="`rb${beat}`" class="rb" :class="{ on: span('tag1', 'tag3') }">
          <path d="M170 12q8-9 30-9t38 17l-4 8q-30-10-64-6z" />
          <text x="202" y="19">RB</text>
        </g>

        <circle class="well" cx="68" cy="60" r="32" />
        <g class="cap" :class="stick"><circle cx="68" cy="60" r="22" /><circle class="dimple" cx="68" cy="60" r="11" /></g>
        <path class="cross" d="M98 88h15v15h15v15h-15v15H98v-15H83v-15h15z" />
        <circle class="well" cx="164" cy="108" r="19" />
        <circle class="cap2" cx="164" cy="108" r="12" />
        <path class="menu" d="M116 46h12M142 46h12" />
        <g class="keys">
          <circle cx="204" cy="41" r="12" />
          <circle cx="181" cy="63" r="12" />
          <g :key="`a${beat}`" class="key" :class="{ on: is('lit') }"><circle cx="204" cy="85" r="14" /><text x="204" y="90">A</text></g>
          <g :key="`b${beat}`" class="key" :class="{ on: is('back') }"><circle cx="228" cy="63" r="14" /><text x="228" y="68">B</text></g>
        </g>

        <!-- Hands: two thumbs, and the right forefinger over the shoulder. -->
        <path class="sleeve" d="M14 164-30 236M256 164l44 72" />
        <path class="palm" d="M14 108c18-6 30 14 30 30s-16 34-32 30-20-16-18-32 8-25 20-28zM256 108c-18-6-30 14-30 30s16 34 32 30 20-16 18-32-8-25-20-28z" />
        <g class="thumb" :style="{ transform: `translate(${left}px, 66px)` }"><path d="M-55 62Q-44 18-4 6" /></g>
        <g class="thumb" :style="{ transform: `translate(${right[0]}px, ${right[1]}px)` }"><path d="M46 56Q42 14 5 5" /></g>
        <path class="finger" :style="{ transform: `translate(0, ${is('zoom', 'nope') ? 0 : span('tag1', 'tag3') ? 14 : 5}px)` }" d="M272 92C276 40 252-4 218-6" />

        <circle :key="`r${beat}`" class="ripple" :cx="used[0]" :cy="used[1]" r="24" />
      </svg>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { ChevronLeft, ChevronRight, MessageSquare } from '@lucide/vue'
import { at } from '../../stage/beats'
import { useScene } from '../../stage/scene'
import { useMarks } from './marks'
import { reveal, TURN } from './sets/reveal'
import Set from './three/Set.vue'

const { is, span, beat, fr } = useScene()
const TV: [number, number, number, number] = [176, 18, 648, 316]
const { marks, spot } = useMarks(TV)
const u = (n: number) => `calc(var(--u) * ${n})`

const lit = computed(() => !is('left', 'right', 'back'))
const asked = computed(() => span('tag1', 'nope'))
const count = computed(() => (is('tag1') ? 1 : is('tag2') ? 2 : span('tag3', 'nope') ? 3 : 0))
const angle = computed(() => {
  const deg = Math.round(((TURN[beat.value] ?? 0) * 180) / Math.PI)
  return `${deg > 0 ? '+' : deg < 0 ? '−' : ''}${Math.abs(deg)}°`
})

// The three details: where each label is, and the edge its line starts from. They arrive one by one and stay.
const tags = computed(() => {
  const all = [
    { key: 'does', label: fr.value ? 'Sert à :' : 'Does:', unit: '', ink: 84, x: 612, y: 76, w: fr.value ? 194 : 176, mark: 'lens', from: 'bottom', first: 'tag1' },
    { key: 'battery', label: fr.value ? 'Autonomie :' : 'Battery:', unit: 'h', ink: 26, x: 196, y: 222, w: fr.value ? 180 : 156, mark: 'arm', from: 'top', first: 'tag2' },
    { key: 'neighbours', label: fr.value ? 'Aux voisins, dire :' : 'Tell the neighbours:', unit: '', ink: 58, x: 566, y: 270, w: 240, mark: 'brow', from: 'top', first: 'tag3' },
  ]
  return all.map((t) => ({
    ...t,
    on: span(t.first, 'tag3'),
    hot: is(t.first),
    from: [t.x + t.w / 2, t.from === 'top' ? t.y : t.y + 36] as [number, number],
    to: spot(t.mark),
  }))
})
const focus = computed(() => tags.value[is('tag2') ? 1 : span('tag3') ? 2 : 0]!)

const ECHO: Record<string, [number, number]> = {
  left: [318, 280], right: [682, 280], lit: [704, 190], tag1: [578, 94], tag2: [398, 222], tag3: [532, 288], zoom: [748, 268], nope: [748, 268], back: [500, 286],
}
const echo = computed(() => ECHO[beat.value]!)
const button = computed(() => (is('lit') ? 'A' : is('back') ? 'B' : is('zoom', 'nope') ? 'RT' : 'RB'))

const stick = computed(() => (is('left') ? 'west' : is('right') ? 'east' : ''))
const left = computed(() => (is('left') ? 55 : is('right') ? 83 : 69))
const right = computed<[number, number]>(() => (is('lit') ? [212, 96] : is('back') ? [235, 74] : [214, 106]))
const used = computed<[number, number]>(() => {
  if (is('left', 'right')) return [68, 60]
  if (is('lit')) return [204, 85]
  if (is('back')) return [228, 63]
  return is('zoom', 'nope') ? [205, -4] : [202, 14]
})
</script>
