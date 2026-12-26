<!-- One floor plan on two screens. Théo holds it on the building site, Maud has it at the office. A thumb marks a wall,
     Maud's screen follows, the mouse moves the wall on both, the thumb approves, and a swipe brings the next flat. -->
<template>
  <!-- ---- the site: a crane, a wall going up, a hard hat -->
  <svg class="s-o d-jsi-crane d-z1 d-scenery" viewBox="0 0 260 520" :style="at(0, 0, 260, 520)">
    <path class="mast" d="M30 26v500M62 26v500M30 60l32 34M62 94l-32 34M30 128l32 34M62 162l-32 34M30 196l32 34M62 230l-32 34M30 264l32 34M62 298l-32 34M30 332l32 34M62 366l-32 34" />
    <path class="mast" d="M0 26h230M0 46h230M30 46l20-20 20 20 20-20 20 20 20-20 20 20 20-20 20 20 20-20M62 4v22M62 4L190 26M62 4L4 26" />
  </svg>
  <!-- The block on the hook: it comes down on the wall once the change is approved. -->
  <div class="s-o d-jsi-hoist d-z1 d-scenery" :style="at(72, 46, 73, is('done', 'next') ? 337 : 130)">
    <div class="d-jsi-swing" :class="{ calm: is('done', 'next') }"><i class="rope" /><i class="hook" /><i class="d-jsi-block" /></div>
  </div>
  <i v-for="(b, k) in BLOCKS" :key="k" class="s-o d-jsi-block d-z1 d-scenery" :style="at(b[0], b[1], b[2], 31)" />
  <svg class="s-o d-jsi-hat d-z2 d-scenery" viewBox="0 0 100 62" :style="at(-6, 305, 82, 51, { turn: -6 })">
    <path d="M14 46a36 38 0 0 1 72 0z" />
    <path class="rib" d="M42 10h16v24H42z" />
    <rect x="3" y="44" width="94" height="12" rx="6" />
  </svg>

  <!-- ---- the office: a desk, a mug, a keyboard -->
  <svg class="s-o d-jsi-desk d-z1 d-scenery" viewBox="0 0 470 196" :style="at(466, 326, 470, 196)">
    <path class="stand" d="M172 0h36l6 40h-48z" />
    <rect class="stand" x="138" y="37" width="104" height="9" rx="4" />
    <path class="leg" d="M26 60v136M440 60v136" />
    <rect class="top" x="0" y="46" width="470" height="15" rx="5" />
  </svg>
  <div class="s-o d-jsi-mug d-z2 d-scenery" :style="at(486, 342, 28, 30)"><i /><i /></div>
  <div class="s-o d-jsi-keys d-z2 d-scenery" :style="at(528, 362, 118, 11)" />
  <div class="s-o d-jsi-mouse d-z3" :class="{ down: span('drag', 'drag') || is('arrive') }" :style="at(674 + (maud[0] - 190) * 0.55, 346 + (maud[1] - 160) * 0.06, 30, 44, { turn: -8 })">
    <b /><i />
  </div>
  <div class="s-o d-jsi-place d-z3 d-scenery" :style="at(588, 424)"><Building2 />{{ fr ? 'Maud, au bureau' : 'Maud, at the office' }}</div>

  <!-- A lamp over the drawings, and the rolled ones. -->
  <i class="s-o d-jsi-halo d-z1 d-scenery" :style="at(850, 190, 190, 190)" />
  <svg class="s-o d-jsi-lamp d-z2 d-scenery" viewBox="0 0 110 200" :style="at(872, 174, 110, 200)">
    <path class="arm" d="M70 194L94 112 56 44" />
    <rect class="solid" x="40" y="188" width="60" height="12" rx="6" />
    <path class="solid" d="M62 24L20 46q-10 26 10 40l48-38q2-20-16-24z" />
  </svg>
  <div class="s-o d-jsi-rolls d-z2 d-scenery" :style="at(790, 340, 76, 32)"><i /><i /><i /></div>

  <!-- ---- Théo's left hand, behind the phone -->
  <svg class="s-o d-jsi-glove d-z3" viewBox="0 0 320 180" :style="at(70, 380, 320, 180)">
    <path class="sleeve" d="M0 180L26 100l92 40-14 40z" />
    <path class="stripe" d="M15 134l94 36" />
    <path class="palm" d="M26 100Q50 30 120 16l180 20q28 20 8 48L118 140z" />
  </svg>

  <!-- ---- the two screens: the same plan -->
  <div v-for="s in screens" :key="s.id" class="s-o d-jsi-dev" :class="`d-jsi-dev--${s.id} ${s.depth}`" :style="at(s.x, s.y, s.w, s.h)">
    <header class="d-jsi-head">
      <b>{{ s.title }}</b>
      <span v-if="s.id === 'desk'" class="d-jsi-follows" :class="{ on: span('follow', 'done') }"><Eye />{{ fr ? 'suit Théo' : 'follows Théo' }}</span>
      <span class="d-jsi-crew"><span class="d-jsi-face theo">T<i /></span><span class="d-jsi-face maud">M<i /></span></span>
    </header>

    <div class="d-jsi-view">
      <div class="s-o d-jsi-world" :style="at(-s.vx * s.zoom, -s.vy * s.zoom, 400, 320, { scale: s.zoom })">
        <div v-for="f in flats" :key="f.id" class="s-o d-jsi-flat" :class="{ 'd-jsi-snap': is('walk') }" :style="at(f.x, 0, 400, 320)">
          <i class="s-o d-jsi-bath" :style="at(f.part, 170, 400 - f.part, 150)" />
          <svg viewBox="0 0 400 320">
            <path class="thing" d="M22 22h96v34H22zM22 56h34v46H22zM78 76h46v34H78zM244 10v34h146M262 14h26v24h-26zM344 14h34v24h-34z" />
            <path class="thing" d="M12 200h82v108H12zM20 208h30v24H20zM56 208h30v24H56zM12 244h82M352 184h40v128h-40zM362 196h20v104h-20z" />
            <circle class="thing" cx="300" cy="298" r="13" />
            <path class="wall" d="M0 0h400v320H0zM230 0v112M0 170h142M190 170h78M316 170h84" />
            <path class="door" d="M190 170a48 48 0 0 1-48 48v-48M316 170a48 48 0 0 1-48 48v-48M230 112a58 58 0 0 0-58 58" />
            <path class="window" d="M40 0h90M290 0h76M0 210v70M400 40v60" />
          </svg>
          <b class="d-jsi-room" style="--x: 172; --y: 42">{{ fr ? 'Séjour' : 'Living' }}</b>
          <b class="d-jsi-room" style="--x: 316; --y: 86">{{ fr ? 'Cuisine' : 'Kitchen' }}</b>
          <b class="d-jsi-room" style="--x: 174; --y: 198">{{ fr ? 'Chambre' : 'Bedroom' }}</b>
          <b class="d-jsi-room" style="--x: 330; --y: 214">{{ fr ? 'Bain' : 'Bath' }}</b>
          <em class="d-jsi-area" style="--x: 330; --y: 235"><span class="d-jsi-flip" :class="{ on: f.wide }"><i>{{ fr ? '4,8' : '4.8' }} m²</i><i>{{ fr ? '5,2' : '5.2' }} m²</i></span></em>

          <!-- The dimension of the bath, and the wall in question. -->
          <i class="s-o d-jsi-dim" :style="at(f.part + 7, 283, 345 - f.part - 7, 0)" />
          <div class="s-o d-jsi-cote" :class="{ changed: f.wide }" :style="at((f.part + 352) / 2 - 38, 270, 76, 27)">
            <span class="d-jsi-flip" :class="{ on: f.wide }"><i>{{ fr ? '2,40' : '2.40' }} m</i><i>{{ fr ? '2,60' : '2.60' }} m</i></span>
          </div>
          <div class="s-o d-jsi-part" :class="f.hot" :style="at(f.part - 6, 170, 12, 150)">
            <span><MoveHorizontal /></span>
          </div>
        </div>

        <!-- Théo's mark, born under the thumb, the same on both screens. -->
        <i class="s-o d-jsi-ring theo" :class="{ on: is('mark') }" :style="at(250, 262, 0, 0)"><b /><b /></i>
        <div class="s-o d-jsi-pin" :style="at(part, 262, 0, 0, { show: span('mark', 'ok') })">
          <div class="d-jsi-pop" :class="{ on: span('mark', 'ok') }">
            <i />
            <span>Théo · {{ fr ? 'ici ?' : 'here?' }}</span>
          </div>
        </div>

        <!-- Approved: the same tick on both. -->
        <i class="s-o d-jsi-ring ok" :class="{ on: is('done') }" :style="at(230, 262, 0, 0)"><b /><b /></i>
        <div class="s-o d-jsi-tick" :style="at(part - 19, 243, 38, 38, { show: is('done'), scale: is('done') ? 1 : 0.3 })"><Check /></div>

        <!-- Maud's pointer: a mouse at her desk, a named arrow on the site. -->
        <div class="s-o d-jsi-cur" :class="{ down: is('drag') }" :style="at(maud[0], maud[1], 0, 0)">
          <div class="d-jsi-drift">
            <svg viewBox="0 0 20 22"><path d="M2 2l15 7.5-6.6 1.8L7 18z" /></svg>
            <span>Maud</span>
          </div>
        </div>
      </div>

      <div v-if="s.id === 'desk'" class="s-o d-jsi-toast" :style="at(10, is('done') ? 214 : 232, undefined, undefined, { show: is('done') })">
        <Check />{{ fr ? 'Validé par Théo' : 'Approved by Théo' }}
      </div>
    </div>
  </div>

  <!-- ---- under the plan on the phone: what is being checked -->
  <div class="s-o d-jsi-sheet d-z3" :style="at(160, 382, 264, 116)">
    <p>
      <b>{{ fr ? 'Cloison du bain' : 'Bathroom wall' }}</b>
      <span class="d-jsi-state" :class="sheet.tone">{{ sheet.state }}</span>
    </p>
    <div class="d-jsi-btn" :class="{ ready: span('drop', 'ok'), down: is('ok'), done: is('done') }">
      <Check />{{ is('done') ? (fr ? 'Validé' : 'Approved') : fr ? 'Valider' : 'Approve' }}
    </div>
  </div>

  <!-- ---- what goes from one screen to the other: both edges light up -->
  <div class="s-o d-jsi-edge d-z3" :style="at(432, 90, 7, 270, { show: is('mark') || is('drag') })"><i class="s-glow" /></div>
  <div class="s-o d-jsi-edge d-z3" :style="at(459, 60, 7, 250, { show: is('mark') || is('drag') })"><i class="s-glow" /></div>
  <div class="s-o d-jsi-wave d-z3" :class="{ on: is('mark'), back: is('drag') }" :style="at(435, 225, 0, 0)"><i /><i /></div>
  <div class="s-o d-jsi-wave in d-z3" :class="{ on: is('mark'), back: is('drag') }" :style="at(462, 185, 0, 0)"><i /><i /></div>

  <!-- ---- the thumb, its hold ring, its tap, and the other fingers over the edge -->
  <div class="s-o d-jsi-hold d-z3" :class="{ on: is('press') }" :style="at(press[0], press[1], 0, 0, { show: is('press') })">
    <svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="28" /></svg>
  </div>
  <i class="s-o d-jsi-tap d-z3" :class="{ on: is('ok') }" :style="at(232, 462, 0, 0)"><b /><b /></i>
  <i v-for="n in 3" :key="n" class="s-o d-jsi-trail d-z3" :class="`d-jsi-trail--${n}`" :style="at(thumb.tip[0], thumb.tip[1], 0, 0, { show: is('next') })"><i /></i>
  <div class="s-o d-jsi-thumb d-z3" :class="{ down: span('press', 'mark') || is('ok', 'next') }" :style="at(thumb.tip[0] - 4, thumb.tip[1] - 20, thumb.length, 40, { turn: thumb.angle })">
    <i /><b />
  </div>
  <svg class="s-o d-jsi-glove d-z3" viewBox="0 0 60 120" :style="at(408, 388, 60, 120)">
    <path v-for="y in [6, 42, 78]" :key="y" class="palm" :d="`M46 ${y}H20a15 15 0 0 0 0 30h26z`" />
  </svg>
  <div class="s-o d-jsi-place d-z4 d-scenery" :style="at(462, 478)"><HardHat />{{ fr ? 'Théo, au chantier' : 'Théo, on site' }}</div>
</template>

<script lang="ts">
export const score = {
  beats: ['walk', 'press', 'mark', 'follow', 'arrive', 'drag', 'drop', 'ok', 'done', 'next'],
  rest: 'done',
  pace: 950,
  close: true,
}
</script>

<script setup lang="ts">
import { computed } from 'vue'
import { Building2, Check, Eye, HardHat, MoveHorizontal } from '@lucide/vue'
import { at } from '../../stage/beats'
import { useScene } from '../../stage/scene'

const { is, span, beat, fr } = useScene()

type Point = [number, number]

// The wall of blocks: [x, y, width]. Courses from the ground up, the top one still open.
const BLOCKS: [number, number, number][] = [0, 1, 2, 3, 4].flatMap((row) => {
  const end = [560, 560, 480, 230, 70][row]!
  const list: [number, number, number][] = []
  for (let x = row % 2 ? -42 : -4; x < end; x += 76) list.push([x, 488 - row * 34, 73])
  return list
})

// ---- the plan
const wide = computed(() => span('drag', 'next'))
const part = computed(() => (wide.value ? 230 : 250))
/** The next flat stands beside this one; a swipe brings it, drawn as this one was at the start. */
const flats = computed(() => {
  const shift = is('next') ? 560 : 0
  const hot = { theo: span('press', 'follow'), maud: span('arrive', 'drop'), ok: is('ok', 'done', 'next') }
  return [
    { id: 'a', x: shift, part: part.value, wide: wide.value, hot },
    { id: 'b', x: shift - 560, part: 250, wide: false, hot: {} },
  ]
})

// Where Maud points, on the plan.
const MAUD: Record<string, Point> = {
  walk: [150, 100], press: [188, 122], mark: [210, 150], follow: [282, 144], arrive: [254, 230],
  drag: [234, 230], drop: [234, 230], ok: [262, 148], done: [268, 136], next: [208, 84],
}
const maud = computed(() => MAUD[beat.value]!)

// ---- the screens: the phone looks at one part, the office at all of it, then follows Théo
const screens = computed(() => {
  const near = span('follow', 'done')
  return [
    { id: 'desk', title: fr.value ? 'Plan · étage 2' : 'Plan · floor 2', x: 468, y: 26, w: 384, h: 294, depth: 'd-z2', vx: near ? 98 : -52, vy: near ? 124 : -8, zoom: near ? 1.15 : 0.76 },
    { id: 'phone', title: fr.value ? 'Étage 2' : 'Floor 2', x: 160, y: 12, w: 264, h: 486, depth: 'd-z3', vx: 103, vy: -10, zoom: 0.89 },
  ]
})

const sheet = computed(() => {
  const say = (en: string, french: string, tone = '') => ({ state: fr.value ? french : en, tone })
  if (span('mark', 'arrive')) return say('Maud is coming', 'Maud arrive', 'maud')
  if (is('drag')) return say('Maud is moving it', 'Maud la déplace', 'maud')
  if (span('drop', 'ok')) return say('2.60 m, to approve', '2,60 m, à valider', 'maud')
  if (is('done')) return say('Sent to the office', 'Envoyé au bureau', 'ok')
  return say('2.40 m, to check', '2,40 m, à vérifier')
})

// ---- the thumb: its tip goes where it acts, its base stays in the hand
const press: Point = [291, 306]
const BASE: Point = [112, 434]
const TIPS: Record<string, Point> = {
  walk: [190, 392], press, mark: press, follow: [188, 394], arrive: [182, 400],
  drag: [180, 402], drop: [190, 398], ok: [232, 462], done: [188, 396], next: [350, 340],
}
const thumb = computed(() => {
  const tip = TIPS[beat.value]!
  const dx = BASE[0] - tip[0]
  const dy = BASE[1] - tip[1]
  return { tip, length: Math.hypot(dx, dy) + 10, angle: (Math.atan2(dy, dx) * 180) / Math.PI }
})
</script>
