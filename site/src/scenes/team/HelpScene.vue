<!-- At the help desk: Max is stuck on a parcel return. Jade's screen mirrors Max's phone; Jade's pointer shows up live on
     it and says where to tap, Max's finger shows up on Jade's screen. The same app is drawn twice from one state, so both
     move as one. Everything sits between x = 140 and 860. -->
<template>
  <!-- Jade's desk. -->
  <i class="s-o d-jhe-desk d-z1 d-scenery" :style="at(140, 446, 400, 11)" />
  <i class="s-o d-jhe-foot d-z1 d-scenery" :style="at(316, 410, 52, 36)" />
  <div class="s-o d-jhe-mug d-z2 d-scenery" :style="at(166, 414, 30, 32)"><i /><i /><b /></div>
  <div class="s-o d-jhe-tag d-z2 d-scenery" :style="at(214, 468)"><Headset />Jade · {{ fr ? 'au support' : 'help desk' }}</div>
  <div class="s-o d-jhe-mouse d-z3" :class="{ down: is('here') }" :style="at(430 + ptr[0] * 0.28, 414 + ptr[1] * 0.03, 34, 50, { turn: -10 })"><b /><i /></div>

  <div class="s-o d-tv d-jhe-monitor d-z1 d-scenery" :style="at(147, 22, 392, 382)">
    <header class="d-jhe-bar">
      <b>{{ fr ? 'Écran de Max' : 'Max’s screen' }}</b>
      <span class="d-jhe-live"><i />{{ fr ? 'en direct' : 'live' }}</span>
    </header>
  </div>
  <!-- Who is on the line. -->
  <div class="s-o d-jhe-side d-z2 d-scenery" :style="at(353, 74, 172, 316)">
    <div class="d-jhe-who">
      <span class="d-jhe-face">M<i /></span>
      <p><b>Max</b><em>{{ fr ? 'chez Max' : 'at home' }}</em></p>
    </div>
    <div class="d-jhe-status" :class="`d-jhe-status--${status.id}`">
      <component :is="status.icon" />{{ status.word }}
    </div>
    <div class="d-jhe-progress">
      <p><span>{{ fr ? 'Formulaire' : 'Form' }}</span><b>{{ filled ? '3/3' : '2/3' }}</b></p>
      <span class="d-jhe-gauge" :class="{ full: filled }"><i /></span>
    </div>
    <div class="d-jhe-call">
      <Phone />
      <span class="d-jhe-sound"><i v-for="n in 7" :key="n" :style="{ animationDelay: `${n * -0.37}s` }" /></span>
      <b>{{ time }}</b>
    </div>
  </div>

  <!-- The same app, small on Jade's screen and large in Max's hand. -->
  <div v-for="s in SCREENS" :key="s.id" class="s-o d-jhe-screen" :class="[`d-jhe-screen--${s.id}`, s.id === 'phone' ? 'd-phone d-z3 d-scenery' : 'd-z2']"
    :style="at(s.x, s.y, 276, 500, { scale: s.scale })">
    <div class="d-jhe-os"><b>10:00</b><span><i /><i /><i /></span></div>
    <header class="d-jhe-title"><ChevronLeft />{{ fr ? 'Retour colis' : 'Return a parcel' }}</header>
    <div class="d-jhe-shared"><span>J</span>{{ fr ? 'Jade voit l’écran' : 'Jade is with you' }}</div>

    <div class="d-jhe-item">
      <span><Lamp /></span>
      <p><b>{{ fr ? 'Lampe de bureau' : 'Desk lamp' }}</b><em>{{ fr ? 'Commande' : 'Order' }} 4821</em></p>
    </div>

    <div class="d-jhe-field" style="--y: 184">
      <label>{{ fr ? 'Motif' : 'Reason' }}</label>
      <b>{{ fr ? 'Mauvaise couleur' : 'Wrong colour' }}</b>
      <Check />
    </div>
    <div class="d-jhe-field d-jhe-field--drop" :class="{ empty: !filled, focus: span('here', 'pick'), done: filled }" style="--y: 250">
      <label>{{ fr ? 'Point relais' : 'Drop-off' }}</label>
      <span class="d-jhe-value">
        <em :class="{ off: filled }">{{ fr ? 'Choisir…' : 'Choose…' }}</em>
        <b :class="{ on: filled }">{{ shop }}</b>
      </span>
      <Check v-if="filled" /><ChevronDown v-else />
    </div>
    <div class="d-jhe-field" style="--y: 316">
      <label>{{ fr ? 'Remboursement' : 'Refund to' }}</label>
      <b>{{ fr ? 'Carte' : 'Card' }} ··42</b>
      <Check />
    </div>

    <div class="d-jhe-error" :class="{ on: is('miss') }"><CircleAlert />{{ fr ? 'Formulaire incomplet' : 'Not complete yet' }}</div>
    <div class="d-jhe-send" :class="{ ready: filled, miss: is('miss'), pressed: is('send') }">{{ fr ? 'Obtenir l’étiquette' : 'Get the label' }}</div>

    <div class="d-jhe-list" :class="{ open: is('tap', 'pick'), late: is('tap') }">
      <p :class="{ picked: is('pick') }"><MapPin /><span>{{ shop }}</span><em>200 m</em></p>
      <p><MapPin /><span>{{ fr ? 'La gare' : 'Station' }}</span><em>1 km</em></p>
    </div>

    <!-- The label: it covers the form, which empties again underneath. -->
    <div class="s-o d-jhe-sheet" :class="{ rise: is('send'), fall: is('back') }" :style="at(0, span('send', 'done') ? 72 : 504, 276, 428)">
      <span class="d-jhe-ok"><Check /></span>
      <b>{{ fr ? 'Étiquette prête' : 'Label ready' }}</b>
      <div class="d-jhe-label">
        <svg viewBox="0 0 100 34" preserveAspectRatio="none"><path v-for="(b, i) in BARS" :key="i" :d="`M${b[0]} 0v34`" :style="{ strokeWidth: b[1] }" /></svg>
        <em>{{ shop }} · 4821</em>
      </div>
      <span class="d-jhe-close">{{ fr ? 'Terminé' : 'Done' }}</span>
    </div>

    <!-- Where something is done. -->
    <i v-for="r in rings" :key="r.id" class="d-jhe-ring" :class="[`d-jhe-ring--${r.who}`, { on: r.on, loop: r.loop }]" :style="{ '--x': r.at[0], '--y': r.at[1] }"><b /><b /></i>

    <!-- On Jade's screen, Max's finger is a named dot. -->
    <div v-if="s.id === 'mirror'" class="s-o d-jhe-dot" :class="{ down: touching }" :style="at(finger[0], finger[1], 0, 0)"><i /><span>Max</span></div>

    <Pointer class="d-jhe-ptr" name="Jade" color="var(--d-jhe-jade)" :x="ptr[0]" :y="ptr[1]" :down="is('here')" />
    <div class="s-o d-jhe-word" :style="at(176, 222, undefined, undefined, { show: is('here'), scale: is('here') ? 1 : 0.4 })">{{ fr ? 'ici !' : 'here!' }}</div>
  </div>

  <!-- Jade's headset, set down on the desk. -->
  <svg class="s-o d-jhe-headset d-z2 d-scenery" viewBox="0 0 90 96" :style="at(234, 409, 44, 46, { turn: -8 })">
    <path class="band" d="M16 52V40a29 29 0 0 1 58 0v12" />
    <rect x="8" y="46" width="18" height="30" rx="8" />
    <rect x="64" y="46" width="18" height="30" rx="8" />
  </svg>

  <!-- What crosses from one screen to the other: the two edges light up, rings leave and arrive. -->
  <div class="s-o d-jhe-edge d-z3" :class="`d-jhe-edge--${from}`" :style="at(543, 70, 7, 300, { show: crossing })"><i class="s-glow" /></div>
  <div class="s-o d-jhe-edge d-z3" :class="`d-jhe-edge--${from}`" :style="at(563, 70, 7, 300, { show: crossing })"><i class="s-glow" /></div>
  <div class="s-o d-jhe-cross d-z4" :class="{ on: is('point') }" :style="at(546, 220, 0, 0)"><i /><i /></div>
  <div class="s-o d-jhe-cross d-jhe-cross--max d-z4" :class="{ on: is('tap') }" :style="at(566, 220, 0, 0)"><i /><i /></div>
  <div class="s-o d-jhe-packet d-z4" :class="`d-jhe-edge--${from}`" :style="at(from === 'jade' ? 562 : 542, 214, 12, 12, { show: crossing })"><i /></div>

  <!-- Max's finger, over the phone and past its edge. -->
  <div class="s-o d-jhe-hand d-z4" :class="{ down: touching }" :style="at(PHONE[0] + finger[0], PHONE[1] + finger[1], 0, 0)">
    <span class="d-jhe-hover" :class="{ lost: is('stuck') }"><i class="d-jhe-finger"><b /><u /><u /></i></span>
  </div>
  <div class="s-o d-jhe-lost d-z4" :style="at(814, 92, 42, 42, { show: is('stuck', 'miss'), scale: is('stuck', 'miss') ? 1 : 0.3 })"><span>?</span></div>
</template>

<script lang="ts">
export const score = {
  beats: ['stuck', 'miss', 'point', 'here', 'tap', 'pick', 'filled', 'send', 'done', 'back'],
  rest: 'here',
  pace: 950,
  close: true,
}
</script>

<script setup lang="ts">
import { computed } from 'vue'
import { Check, ChevronDown, ChevronLeft, CircleAlert, CircleCheck, Headset, Lamp, MapPin, MousePointer2, Phone } from '@lucide/vue'
import Pointer from '../../stage/Pointer.vue'
import { at } from '../../stage/beats'
import { useScene } from '../../stage/scene'

const { is, span, beat, fr } = useScene()

type Point = [number, number]
const PHONE: Point = [574, 10]
const SCREENS = [
  { id: 'mirror', x: 161, y: 70, scale: 0.65 },
  { id: 'phone', x: PHONE[0], y: PHONE[1], scale: 1 },
]
// The label's barcode: place and width of each bar.
const BARS: Point[] = [[2, 2], [6, 1], [9, 3], [15, 1], [19, 2], [24, 4], [30, 1], [34, 2], [39, 1], [43, 3], [49, 2], [54, 1], [58, 4], [65, 1], [69, 2], [74, 3], [80, 1], [84, 2], [89, 1], [94, 4]]

// Where each one points, in the app's units.
const FINGER: Record<string, Point> = {
  stuck: [196, 368], miss: [224, 446], point: [216, 484], here: [232, 452], tap: [172, 284],
  pick: [172, 336], filled: [224, 390], send: [224, 446], done: [216, 484], back: [192, 454],
}
const PTR: Record<string, Point> = {
  stuck: [196, 96], miss: [200, 214], point: [186, 280], here: [180, 270], tap: [198, 250],
  pick: [196, 340], filled: [200, 290], send: [204, 402], done: [204, 150], back: [200, 110],
}
const finger = computed(() => FINGER[beat.value]!)
const ptr = computed(() => PTR[beat.value]!)

const filled = computed(() => span('filled', 'done'))
const touching = computed(() => is('miss', 'tap', 'pick', 'send', 'back'))
const shop = computed(() => (fr.value ? 'Épicerie' : 'Corner shop'))

const status = computed(() => {
  if (is('done', 'back')) return { id: 'ok', icon: CircleCheck, word: fr.value ? 'Réglé' : 'Solved' }
  if (is('stuck', 'miss')) return { id: 'stuck', icon: CircleAlert, word: fr.value ? 'Ça bloque' : 'Stuck' }
  return { id: 'help', icon: MousePointer2, word: fr.value ? 'Jade guide' : 'Guiding' }
})
const time = computed(() => `0:${String(12 + ['stuck', 'miss', 'point', 'here', 'tap', 'pick', 'filled', 'send', 'done', 'back'].indexOf(beat.value) * 2).padStart(2, '0')}`)

// Jade's pointer goes to Max, then Max's touch comes back to Jade.
const crossing = computed(() => is('point', 'here', 'tap', 'pick'))
const from = computed(() => (span('tap', 'back') ? 'max' : 'jade'))

const rings = computed(() => [
  { id: 'miss', who: 'bad', at: FINGER.miss!, on: is('miss'), loop: false },
  { id: 'spot', who: 'jade', at: PTR.here!, on: is('here'), loop: true },
  { id: 'tap', who: 'max', at: FINGER.tap!, on: is('tap'), loop: false },
  { id: 'pick', who: 'max', at: FINGER.pick!, on: is('pick'), loop: false },
  { id: 'send', who: 'max', at: FINGER.send!, on: is('send'), loop: false },
  { id: 'close', who: 'max', at: FINGER.back!, on: is('back'), loop: false },
])
</script>
