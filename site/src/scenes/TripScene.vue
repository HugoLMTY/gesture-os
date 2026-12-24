<template>
  <!-- How long is left: the clock of the title, one segment for each of the ten minutes. -->
  <div class="s-o d-jtr-clock d-z2" :class="{ 'd-jtr-clock--late': late }" :style="at(100, 10, 450, 56)">
    <span class="d-jtr-clock__now"><Clock3 /><span class="d-jtr-flip"><b>17:50</b><b>17:51</b></span></span>
    <span class="d-jtr-clock__left"><i v-for="n in 10" :key="n" :class="{ gone: late && n === 10 }" /></span>
    <span class="d-jtr-clock__train"><TrainFront />Train 18:00</span>
  </div>

  <div class="s-o d-tablet d-jtr-tablet d-z3" :style="at(30, 88, 590, 388)" />

  <!-- The phone: asleep until the view comes near, then it goes into a pocket with it. -->
  <div class="s-o d-phone d-jtr-phone d-z3" :class="{ 'd-jtr-phone--awake': span('drag', 'pocket') }" :style="at(690, phoneY, 264, 480)">
    <div class="d-jtr-sleep">
      <Moon />
      <b>{{ fr ? 'En veille' : 'Asleep' }}</b>
    </div>
    <div class="d-jtr-slot"><Smartphone /></div>
  </div>

  <!-- The same view twice: the one that stays on the tablet (a faded trace once it has left), and the one the finger
       takes. They are drawn alike, so the second appears over the first without a seam. -->
  <div
    v-for="v in views"
    :key="v.key"
    class="s-o d-jtr-view d-z3"
    :class="[`d-jtr-view--${v.key}`, { 'd-jtr-view--tall': v.tall, 'd-jtr-view--up': v.up, 'd-jtr-view--faded': v.faded, 'd-jtr-view--ticked': v.ticked, 'd-jtr-view--next': v.next }]"
    :style="v.style"
  >
    <div class="d-jtr-bar">
      <b>{{ fr ? 'Week-end à la mer' : 'Weekend by the sea' }}</b>
      <GripHorizontal />
    </div>
    <div class="d-jtr-map">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none">
        <path class="d-jtr-map__park" d="M0 0h34v30H0zM44 70h22v30H44z" />
        <path class="d-jtr-map__water" d="M74 0C66 22 88 34 76 56S66 88 72 100h28V0z" />
        <path class="d-jtr-map__street" d="M0 36h72M0 68h70M38 0v100" />
        <path class="d-jtr-map__route" d="M17 80C17 56 34 52 46 50S58 24 72 20" />
      </svg>
      <span v-for="s in stops" :key="s.x" class="d-jtr-stop" :style="{ left: `${s.x}%`, top: `${s.y}%` }"><i /><b>{{ s.name }}</b></span>
    </div>
    <div class="d-jtr-list">
      <div class="d-jtr-head">
        <b>{{ fr ? 'Sac' : 'Bag' }}</b>
        <span class="d-jtr-gauge"><i /></span>
        <span class="d-jtr-count"><span class="d-jtr-flip"><b>2/4</b><b>3/4</b></span></span>
      </div>
      <div v-for="(r, i) in rows" :key="i" class="d-jtr-row" :class="`d-jtr-row--${i}`">
        <span class="d-jtr-box"><Check /></span>
        <b>{{ r.name }}</b>
        <component :is="r.icon" />
      </div>
    </div>
  </div>

  <!-- On the tablet, what has left. -->
  <div class="s-o d-jtr-gone d-z3" :class="{ 'd-jtr-gone--in': is('land') }" :style="at(325, 282, 0, 0, { show: span('land', 'pocket') })">
    <span><Smartphone />{{ fr ? 'Sur le téléphone' : 'On the phone' }}</span>
  </div>

  <!-- The two edges the view goes through, and the rings as it passes. -->
  <div class="s-o d-jtr-edge d-z3" :class="{ 'd-jtr-edge--off': is('land') }" :style="at(610, 92, 12, 380, { show: is('drag', 'cross') })"><i /></div>
  <div class="s-o d-jtr-edge d-z3 d-jtr-edge--answer" :class="{ 'd-jtr-edge--off': is('land') }" :style="at(686, 32, 12, 460, { show: is('drag', 'cross') })"><i /></div>
  <div class="s-o d-jtr-wave d-z3" :class="{ on: is('cross') }" :style="at(616, 270, 0, 0)"><i /><i /></div>
  <div class="s-o d-jtr-wave d-jtr-wave--in d-z3" :class="{ on: is('cross') }" :style="at(692, 270, 0, 0)"><i /><i /></div>
  <div class="s-o d-jtr-flash d-z3" :class="{ on: is('land') }" :style="at(690, phoneY, 264, 480)"><i /></div>

  <!-- A trail behind the finger while it drags. -->
  <div v-for="n in 3" :key="n" class="s-o d-jtr-trail d-z3" :class="`d-jtr-trail--${n}`" :style="at(finger.x, finger.y, 0, 0, { show: is('drag', 'cross') })"><i /></div>

  <!-- The press: a ring fills while the finger holds, then bursts as the view comes up. -->
  <div class="s-o d-jtr-hold d-z3" :class="{ on: is('press') }" :style="at(430, 124, 0, 0, { show: is('press') })">
    <svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="28" /></svg>
  </div>
  <div class="s-o d-jtr-tap d-z3" :class="{ on: is('lift') }" :style="at(442, 116, 0, 0)"><i /><i /></div>
  <div class="s-o d-jtr-tap d-jtr-tap--late d-z3" :class="{ on: is('tick') }" :style="at(858, 419, 0, 0)"><i /><i /></div>

  <Pointer class="d-jtr-finger d-z3" :class="{ 'd-jtr-finger--late': is('tick', 'land') }" touch :x="finger.x" :y="finger.y" :show="!is('pocket', 'back')"
    :down="is('press', 'lift', 'drag', 'cross', 'tick')" />

  <!-- The pocket comes up, the phone slides in. -->
  <div class="s-o d-jtr-pocket d-z4" :style="at(650, is('pocket') ? 396 : 540, 344, 180, { show: is('pocket', 'back') })"><i /></div>
</template>

<script lang="ts">
/**
 * A trip prepared on the tablet is held by its title bar, pulled over the right edge and set on the phone, with the same
 * two boxes ticked; the third is ticked there, and the phone goes into a pocket.
 */
export const score = {
  beats: ['plan', 'press', 'lift', 'drag', 'cross', 'land', 'tick', 'late', 'pocket', 'back'],
  rest: 'drag',
  pace: 950,
}
</script>

<script setup lang="ts">
import { computed } from 'vue'
import { Check, Clock3, GripHorizontal, KeyRound, Moon, Plug, Smartphone, Ticket, TrainFront, Umbrella } from '@lucide/vue'
import Pointer from '../stage/Pointer.vue'
import { at } from '../stage/beats'
import { useScene } from '../stage/scene'

const { is, span, fr } = useScene()

const late = computed(() => span('late', 'pocket'))
const phoneY = computed(() => (is('pocket') ? 330 : 22))

const rows = computed(() => [
  { name: fr.value ? 'Billets' : 'Tickets', icon: Ticket },
  { name: fr.value ? 'Chargeur' : 'Charger', icon: Plug },
  { name: fr.value ? 'Clés' : 'Keys', icon: KeyRound },
  { name: fr.value ? 'Parapluie' : 'Umbrella', icon: Umbrella },
])
const stops = computed(() => [
  { x: 17, y: 80, name: fr.value ? 'Maison' : 'Home' },
  { x: 46, y: 50, name: fr.value ? 'Gare' : 'Station' },
  { x: 72, y: 20, name: fr.value ? 'Plage' : 'Beach' },
])

const home = () => at(42, 100, 566, 364)

const taken = computed(() => {
  // Unseen at the first and last beats: it goes back to the tablet while nothing shows it.
  if (is('plan')) return at(42, 100, 566, 364, { show: false })
  if (is('press')) return home()
  if (is('lift')) return at(62, 86, 566, 364, { scale: 0.9, turn: -2 })
  if (is('drag')) return at(272, 92, 566, 364, { scale: 0.68, turn: 3.5 })
  if (is('cross')) return at(556, 62, 300, 420, { scale: 0.82, turn: 5 })
  if (is('back')) return at(690, 330, 264, 480, { show: false })
  return at(690, phoneY.value, 264, 480)
})

const views = computed(() => [
  { key: 'stays', style: home(), tall: false, up: false, faded: span('lift', 'pocket'), ticked: false, next: false },
  { key: 'taken', style: taken.value, tall: span('cross'), up: is('lift', 'drag', 'cross'), faded: false, ticked: span('tick'), next: span('late') },
])

const finger = computed(() => {
  if (is('plan')) return { x: 540, y: 212 }
  if (is('press')) return { x: 430, y: 124 }
  if (is('lift')) return { x: 442, y: 116 }
  if (is('drag')) return { x: 628, y: 172 }
  if (is('cross')) return { x: 792, y: 126 }
  if (is('land')) return { x: 942, y: 62 }
  if (is('tick')) return { x: 858, y: 419 }
  if (is('late')) return { x: 976, y: 470 }
  return { x: 540, y: 420 }
})
</script>
