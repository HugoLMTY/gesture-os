<!-- 21:00 on the sofa: a big screen driven by a gamepad. The focus glides from tile to tile, a button acts, and the
     light of the room follows: the kitchen goes out, the lamp goes down, the film grows. -->
<template>
  <!-- The light of the two rooms: the kitchen through its door, the floor lamp of the living room -->
  <i class="s-o d-jlv-halo d-z1 d-scenery" :style="at(3, 70, 340, 340, { show: kitchen })" />
  <i class="s-o d-jlv-halo d-jlv-halo--lamp d-z1 d-scenery" :style="at(644, -20, 356, 356, { scale: 0.55 + level * 0.056, show: true })">
    <i :style="{ opacity: level / 8 }" />
  </i>

  <div class="s-o d-jlv-door d-z1 d-scenery" :class="{ on: kitchen }" :style="at(140, 84, 66, 370)">
    <span class="d-jlv-door__bulb" />
    <span class="d-jlv-door__shelf" />
    <span class="d-jlv-door__counter" />
  </div>

  <svg class="s-o d-jlv-lamp d-z1 d-scenery" viewBox="0 0 70 330" :style="at(787, 108, 70, 330)">
    <path class="pole" d="M35 56V318M14 320h42" />
    <path class="shade" d="M18 6h34l16 56H2z" />
    <path class="light" :style="{ opacity: level / 8 }" d="M18 6h34l16 56H2z" />
  </svg>

  <!-- The big screen -->
  <div class="s-o d-jlv-screen d-z2 d-scenery" :class="{ cinema: film }" :style="at(216, 18, 560, 330)">
    <div class="s-o d-jlv-tile d-jlv-clock" :style="tile('clock')">
      <b><span :style="{ translate: `0 ${late ? -50 : 0}%` }"><i>21:04</i><i>21:05</i></span></b>
      <small>{{ fr ? 'jeudi soir' : 'Thursday night' }}</small>
    </div>
    <div class="s-o d-jlv-tile d-jlv-kitchen" :class="{ lit: kitchen }" :style="tile('kitchen')">
      <span class="d-jlv-icon">
        <Lightbulb class="on" />
        <LightbulbOff class="off" />
      </span>
      <b>{{ fr ? 'Cuisine' : 'Kitchen' }}</b>
      <small class="d-jlv-state">
        <span class="on">{{ fr ? 'allumée' : 'on' }}</span>
        <span class="off">{{ fr ? 'éteinte' : 'off' }}</span>
      </small>
    </div>
    <div class="s-o d-jlv-tile d-jlv-salon" :style="tile('salon')">
      <span class="d-jlv-icon"><LampFloor /></span>
      <b>{{ fr ? 'Salon' : 'Lounge' }}</b>
      <span class="d-jlv-level">
        <i v-for="n in 8" :key="n" :class="{ on: n <= level }" :style="{ transitionDelay: `calc(var(--beat) * ${0.2 + (8 - n) * 0.07})` }" />
      </span>
      <small>{{ level * 10 }} %</small>
    </div>
    <div class="s-o d-jlv-tile d-jlv-movie" :style="tile('film')">
      <b>{{ fr ? 'Film du soir' : 'Film night' }}</b>
      <small>1 h 42</small>
    </div>

    <!-- The poster, which becomes the film -->
    <div class="s-o d-jlv-film" :class="{ playing: film }" :style="poster">
      <svg class="d-jlv-art" viewBox="0 0 300 160" preserveAspectRatio="xMidYMid slice">
        <rect class="sky" width="300" height="160" />
        <circle class="moon" cx="226" cy="40" r="17" />
        <g class="stars">
          <circle cx="40" cy="26" r="1.8" />
          <circle cx="92" cy="48" r="1.4" />
          <circle cx="150" cy="20" r="1.8" />
          <circle cx="272" cy="72" r="1.4" />
        </g>
        <path class="far" d="M-10 130L58 70l44 34 58-52 82 74 30-22 48 32v30H-10z" />
        <g class="travel" :class="{ on: span('watch', 'watch') }">
          <g class="balloon">
            <path class="rope" d="M112 70l5 14M128 70l-5 14" />
            <path class="bag" d="M120 34c13 0 21 9 21 19 0 9-8 16-13 19h-16c-5-3-13-10-13-19 0-10 8-19 21-19z" />
            <path class="stripe" d="M120 34c-7 6-9 12-9 19s3 14 5 19h8c2-5 5-12 5-19s-2-13-9-19z" />
            <rect class="basket" x="114" y="83" width="12" height="10" rx="2" />
          </g>
        </g>
        <path class="near" d="M-10 142c40-26 76-22 112-4s80 14 112-6 70-20 96-4v40H-10z" />
      </svg>
      <span class="d-jlv-play"><Play /></span>
      <span class="d-jlv-hud">
        <Play class="d-jlv-hud__icon" />
        <span class="d-jlv-bar"><i :class="{ run: film, far: is('watch') }" /></span>
        <b><span :style="{ translate: `0 ${late ? -50 : 0}%` }"><i>21:04</i><i>21:05</i></span></b>
      </span>
    </div>

    <!-- One ring, which travels -->
    <div class="s-o d-jlv-focus" :style="ring" />
    <!-- What the button does leaves from the tile it was on -->
    <i v-if="is('off')" class="d-jlv-hit" :style="hit('kitchen')" />
    <i v-if="is('play')" class="d-jlv-hit" :style="hit('film')" />
  </div>

  <!-- What the film throws on the room -->
  <i class="s-o d-jlv-cast d-z3 d-scenery" :style="at(156, 290, 680, 230, { show: film })" />

  <!-- The sofa, seen from behind -->
  <svg class="s-o d-jlv-sofa d-z3 d-scenery" viewBox="0 0 800 110" :style="[at(96, 422, 800, 110), { '--lit': `${film ? 4 : 4 + level * 2.2}%` }]">
    <path d="M0 110V62q0-22 22-22h34V34Q56 8 86 8h288q22 0 26 14 4-14 26-14h288q30 0 30 26v6h34q22 0 22 22v48z" />
    <path class="edge" d="M66 22q6-8 20-8h288q20 0 24 14M426 14h288q16 0 20 9" />
    <path class="rim" :class="{ on: film }" d="M60 26q6-14 26-14h288q22 0 26 14 4-14 26-14h288q22 0 26 16" />
  </svg>

  <!-- The gamepad in Sacha's hands: the control in use lights, and the thumb is on it -->
  <div class="s-o d-jlv-pad d-z4" :style="at(361, 346, 270, 170)">
    <div class="d-jlv-pad__float">
      <svg viewBox="0 0 270 170">
        <path class="shoulder" d="M46 22q4-16 30-16t30 12zM224 22q-4-16-30-16t-30 12z" />
        <path class="body" d="M60 14h150c32 0 44 26 52 76l6 38c4 30-28 44-46 22l-26-30H74l-26 30c-18 22-50 8-46-22l6-38c8-50 20-76 52-76z" />
        <circle class="well" cx="64" cy="56" r="28" />
        <g class="cap" :class="stick"><circle cx="64" cy="56" r="19" /><circle class="dimple" cx="64" cy="56" r="9" /></g>
        <path class="chevron" :class="{ on: stick === 'up' }" d="M55 24l9-9 9 9" />
        <path class="chevron" :class="{ on: stick === 'right' }" d="M97 47l10 9-10 9" />
        <path class="chevron" :class="{ on: stick === 'down' }" d="M55 88l9 9 9-9" />
        <g class="dpad">
          <path class="cross" d="M93 77h16v16h16v16h-16v16H93v-16H77V93h16z" />
          <path :key="beat" class="arm" :class="{ on: dimming }" d="M93 107h16v18H93z" />
        </g>
        <circle class="well" cx="170" cy="100" r="20" />
        <circle class="cap2" cx="170" cy="100" r="13" />
        <path class="menu" d="M116 42h12M142 42h12" />
        <g class="keys">
          <circle cx="206" cy="33" r="12.5" />
          <circle cx="183" cy="56" r="12.5" />
          <g :key="`a${beat}`" class="key" :class="{ on: pressA }"><circle cx="206" cy="79" r="13.5" /><text x="206" y="84">A</text></g>
          <g :key="`b${beat}`" class="key" :class="{ on: is('back') }"><circle cx="229" cy="56" r="13.5" /><text x="229" y="61">B</text></g>
        </g>

        <!-- Hands -->
        <g class="thumb" :style="{ transform: `translate(${left[0]}px, ${left[1]}px)` }"><path d="M-58 56Q-42 12-3 5" /></g>
        <g class="thumb" :style="{ transform: `translate(${right[0]}px, ${right[1]}px)` }"><path d="M42 54Q36 14 3 5" /></g>
        <path class="sleeve" d="M10 158L-46 240M260 158l56 82" />
        <path class="palm" d="M14 108c18-6 30 14 30 30s-16 34-32 30-20-16-18-32 8-25 20-28zM256 108c-18-6-30 14-30 30s16 34 32 30 20-16 18-32-8-25-20-28z" />

        <!-- The ring around what is being used -->
        <circle v-if="used" :key="`r${beat}`" class="ripple" :cx="used[0]" :cy="used[1]" r="24" />
      </svg>
    </div>
  </div>
</template>

<script lang="ts">
/** The kitchen goes out, the lamp goes down, the film grows, and B brings the tiles back: the loop then starts
 *  from the film, the stick going up to the kitchen. At rest: the kitchen off. */
export const score = {
  beats: ['kitchen', 'off', 'salon', 'dim', 'dimmer', 'film', 'play', 'watch', 'back'],
  rest: 'off',
  pace: 950,
}
</script>

<script setup lang="ts">
import { computed } from 'vue'
import { LampFloor, Lightbulb, LightbulbOff, Play } from '@lucide/vue'
import { at } from '../stage/beats'
import { useScene } from '../stage/scene'

const { is, span, beat, fr } = useScene()

type Name = 'clock' | 'kitchen' | 'salon' | 'film'
/** The tiles, in units of the screen. */
const BOX: Record<Name, [number, number, number, number]> = {
  clock: [16, 16, 200, 140],
  kitchen: [230, 16, 150, 140],
  salon: [394, 16, 150, 140],
  film: [16, 170, 528, 144],
}

const focus = computed<Name>(() => (is('kitchen', 'off') ? 'kitchen' : is('salon', 'dim', 'dimmer') ? 'salon' : 'film'))
const film = computed(() => span('play', 'watch'))
const kitchen = computed(() => is('kitchen', 'back'))
/** The lamp of the living room, in tenths: 80, 50 then 20 %. */
const level = computed(() => (is('dim') ? 5 : span('dimmer', 'watch') ? 2 : 8))
const late = computed(() => span('watch'))
const dimming = computed(() => is('dim', 'dimmer'))
const pressA = computed(() => is('off', 'play'))
const stick = computed(() => (is('kitchen') ? 'up' : is('salon') ? 'right' : is('film') ? 'down' : ''))

/** The focused tile is lifted, unless the film covers it. */
const lift = (name: Name) => (!film.value && focus.value === name ? 6 : 0)
function tile(name: Name) {
  const [x, y, w, h] = BOX[name]
  return at(x, y - lift(name), w, h, { show: !film.value })
}
const ring = computed(() => {
  if (film.value) return at(2, 2, 556, 326, { show: false })
  const [x, y, w, h] = BOX[focus.value]
  return at(x - 7, y - 13, w + 14, h + 14)
})
const poster = computed(() => (film.value ? at(0, 0, 560, 330) : at(16, 170 - lift('film'), 300, 144)))
function hit(name: Name) {
  const [x, y, w, h] = BOX[name]
  return { left: `calc(var(--u) * ${x})`, top: `calc(var(--u) * ${y - 6})`, width: `calc(var(--u) * ${w})`, height: `calc(var(--u) * ${h})` }
}

/** Where the tips of the thumbs are, on the drawing of the gamepad. */
const left = computed<[number, number]>(() => (dimming.value ? [89, 126] : stick.value === 'right' ? [65, 68] : stick.value === 'up' ? [55, 61] : stick.value === 'down' ? [55, 78] : [55, 70]))
const right = computed<[number, number]>(() => (is('back') ? [238, 68] : [218, 93]))
const used = computed<[number, number] | null>(() => {
  if (pressA.value) return [206, 79]
  if (is('back')) return [229, 56]
  if (dimming.value) return [101, 115]
  return stick.value ? [64, 56] : null
})
</script>
