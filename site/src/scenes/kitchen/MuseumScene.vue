<!-- Iris stands behind the rope: a sweep in the air turns the story's step on the panel (and the light in the case), a
     held pinch draws the helmet's card out of its picture, which also goes to the audio guide in the other hand, and a
     sweep back closes the loop. Nobody touches anything. -->
<template>
  <!-- The gallery: a painting on the wall, the floor. -->
  <svg class="s-o d-jmu-painting d-z1 d-scenery" :style="at(752, 40, 96, 128)" viewBox="0 0 96 128">
    <rect class="frame" x="0" y="0" width="96" height="128" rx="4" />
    <rect class="sky" x="8" y="8" width="80" height="112" />
    <circle class="sun" cx="66" cy="32" r="10" />
    <path class="sail" d="M42 36v42H20zM48 46l20 32H48z" />
    <path class="hull" d="M14 80h66l-10 14H26z" />
    <path class="sea" d="M8 92q10-7 20 0t20 0 20 0 20 0v28H8z" />
  </svg>
  <div class="s-o d-jmu-floor d-z1 d-scenery" :style="at(-200, 458, 1400, 74)" />

  <!-- The display case: its lamp, its light, the helmet as it is today. -->
  <svg class="s-o d-jmu-case d-z2 d-scenery" :class="`step${page}`" :style="at(150, 34, 196, 448)" viewBox="0 0 196 448">
    <path class="plinth" d="M10 282h176v166H10z" />
    <path class="lip" d="M2 272h192v18H2z" />
    <rect class="glass" x="10" y="22" width="176" height="250" />
    <path class="light" d="M78 28h40l60 244H18z" />
    <path class="cap" d="M2 6h192v18H2z" />
    <path class="bulb" d="M76 24h44l-6 9H82z" />
    <path class="stand" d="M72 272v-14h16v-30h20v30h16v14z" />
    <g transform="translate(20 72) scale(1.3)">
      <path class="helm" :d="HELM" />
      <path class="ridge" d="M60 12v40M22 66c6-30 20-44 38-46M98 66c-6-30-20-44-38-46" />
      <path class="patina" :d="PATINA" />
      <path class="patch" :d="PATCH" />
      <path class="zone zone0" :d="HELM" />
      <g class="zone zone1">
        <circle cx="30" cy="42" r="14" /><circle cx="90" cy="34" r="11" />
      </g>
      <circle class="zone zone2" cx="91" cy="98" r="22" />
    </g>
    <path class="shine" d="M24 44v104M36 44v56M172 190v62" />
    <rect class="plate" x="44" y="318" width="108" height="40" rx="5" />
    <text x="98" y="343">Bronze</text>
  </svg>

  <!-- The rope. -->
  <svg class="s-o d-jmu-rope d-z3 d-scenery" viewBox="0 0 250 112" :style="at(140, 396, 250, 112)">
    <path class="cord" d="M18 16C60 72 190 72 232 16" />
    <path class="post" d="M18 14v88M232 14v88M5 103h26M219 103h26" />
    <circle class="knob" cx="18" cy="12" r="9" /><circle class="knob" cx="232" cy="12" r="9" />
  </svg>

  <!-- The panel. Everything in it is in panel units. -->
  <div class="s-o d-jmu-leg d-z2 d-scenery" :style="at(510, 354, 72, 116)" />
  <div class="s-o d-tablet d-jmu-panel d-z2 d-scenery" :style="at(376, 24, 340, 336)">
    <header class="d-jmu-head">
      <b>{{ fr ? 'Casque en bronze' : 'Bronze helmet' }}</b>
      <em>{{ page + 1 }} / 3</em>
    </header>

    <div class="d-jmu-pages">
      <section v-for="(s, i) in steps" :key="i" class="s-o d-jmu-page" :style="at((i - page) * 340, 0, 340, 232)">
        <svg class="d-jmu-art" :class="`a${i}`" viewBox="0 0 316 164">
          <rect class="bg" width="316" height="164" />
          <template v-if="i === 0">
            <path class="anvil" d="M86 126h144v12l-30 6v10h14v10h-112v-10h14v-10l-30-6z" />
            <g transform="translate(105 15) scale(0.92)">
              <path class="gold" :d="HELM" /><path class="gleam" d="M28 58c3-22 12-32 24-36" />
            </g>
            <g class="hammer">
              <path class="haft" d="M262 104 222 56" /><rect class="head" x="196" y="34" width="46" height="24" rx="5" transform="rotate(-40 219 46)" />
            </g>
            <path class="sparks" d="M200 30l6-14M214 36l14-10M186 26l-2-14" />
          </template>
          <template v-else-if="i === 1">
            <path class="ray" d="M70 0h30L60 164H6zM190 0h24l26 164h-52z" />
            <path class="surf" d="M0 16q20-10 40 0t40 0 40 0 40 0 40 0 40 0 40 0 40 0" />
            <g transform="translate(100 34) rotate(-22 60 65) scale(0.95)">
              <path class="helm" :d="HELM" /><path class="patina" :d="PATINA" />
            </g>
            <path class="sand" d="M0 132q46-18 92-8t96-2 128 0v42H0z" />
            <path class="weed" d="M44 140c-12-18 8-24-4-46M64 142c8-14-6-20 4-34M276 138c10-18-8-24 4-44" />
            <g class="fish"><path d="M222 56c12-12 30-12 40 0-10 12-28 12-40 0zm40 0 14-10v20z" /></g>
            <g class="bubbles"><circle cx="170" cy="72" r="5" /><circle cx="180" cy="52" r="3.5" /><circle cx="172" cy="34" r="6" /></g>
          </template>
          <template v-else>
            <path class="base" d="M108 154h100v10H108zM144 132h28v22h-28z" />
            <g transform="translate(98 12) scale(1.03)">
              <path class="helm" :d="HELM" /><path class="patina" :d="PATINA" /><path class="patch" :d="PATCH" /><path class="stitch" :d="PATCH" />
            </g>
            <g class="brush"><path class="haft" d="m262 46-30 36" /><path class="bristle" d="m236 74 10 9-20 22-14-12z" /></g>
            <path class="spark s1" d="M70 36v22M59 47h22" /><path class="spark s2" d="M250 112v16M242 120h16" />
          </template>
        </svg>
        <p><b>{{ s.title }}</b><em>{{ s.sub }}</em></p>
      </section>
    </div>

    <!-- The frieze of the story. -->
    <div class="d-jmu-frieze">
      <i class="d-jmu-line"><i :style="{ transform: `scaleX(${page / 2})` }" /></i>
      <span v-for="(s, i) in steps" :key="i" :class="{ on: i === page, done: i < page }" :style="{ left: u(56 + i * 114) }"><i /><em>{{ s.short }}</em></span>
    </div>

    <!-- The card, drawn out of the picture by the pinch. -->
    <div class="s-o d-jmu-card" :style="at(9, 52, 322, 220)">
      <div class="d-jmu-card__in" :class="{ on: open }">
        <b>{{ fr ? 'Casque en bronze' : 'Bronze helmet' }}</b>
        <ul>
          <li><Hammer aria-hidden="true" />{{ fr ? 'Martelé dans le bronze' : 'Hammered from bronze' }}</li>
          <li><Waves aria-hidden="true" />{{ fr ? 'Retrouvé en mer' : 'Found at sea' }}</li>
          <li><Brush aria-hidden="true" />{{ fr ? 'Joue restaurée' : 'Cheek restored' }}</li>
        </ul>
        <div class="d-jmu-audio" :class="{ sent: span('sent', 'back') }">
          <span><Headphones aria-hidden="true" /></span>
          <strong>{{ span('sent', 'back') ? (fr ? 'Sur l’audioguide' : 'On the audio guide') : (fr ? 'Écouter' : 'Listen') }}</strong>
        </div>
      </div>
    </div>

    <!-- The echo of the hand: a halo that follows it, the trail of a sweep, the ring of a held pinch. -->
    <div class="s-o d-jmu-trail" :class="{ on: is('swipe', 'swipe2') }" :style="at(echo[0] + 6, 156, 190, 20, { show: is('swipe', 'swipe2') })"><i /></div>
    <div class="s-o d-jmu-trail d-jmu-trail--back" :class="{ on: is('back') }" :style="at(60, 156, 200, 20, { show: is('back') })"><i /></div>
    <div class="s-o d-jmu-echo" :class="{ pinch: pinching, quiet: is('card') }" :style="at(echo[0], echo[1], 0, 0, { show: !is('look') })">
      <i class="d-jmu-halo" />
      <i class="d-jmu-dot" />
      <svg viewBox="-50 -50 100 100" :class="{ on: is('pinch', 'card'), gone: is('card') }"><circle r="40" pathLength="100" /></svg>
      <i class="d-jmu-ripple" :class="{ on: is('card') }" />
    </div>
  </div>

  <!-- Glass in front of the screen too: nothing here can be touched. -->
  <div class="s-o d-jmu-pane d-z2 d-scenery" :style="at(362, 10, 368, 364)">
    <i class="c1" /><i class="c2" /><i class="c3" /><i class="c4" />
    <svg viewBox="0 0 368 372"><path d="M312 92 350 34M326 116l26-40M16 330l26-42" /></svg>
  </div>
  <div class="s-o d-jmu-cam d-z2 d-scenery" :class="{ on: !is('look') }" :style="at(510, -1, 72, 24)"><i /><b /></div>

  <!-- The audio guide in the other hand. -->
  <svg class="s-o d-jmu-hold d-z3 d-scenery" viewBox="0 0 130 200" :style="at(738, 350, 130, 200)">
    <path class="sleeve" d="M46 100h64l16 100H62z" />
    <path class="skin" d="M22 50c-4 34 8 62 28 74l54-4c10-18 12-46 8-70z" />
  </svg>
  <div class="s-o d-phone d-jmu-phone d-z3 d-scenery" :style="at(752, 218, 96, 188)">
    <div class="d-jmu-phone__in" :class="{ bump: is('sent') }">
      <div class="d-jmu-idle" :class="{ off: span('sent', 'back') }"><Headphones aria-hidden="true" /><b>{{ fr ? 'Audioguide' : 'Audio guide' }}</b></div>
      <div class="d-jmu-player" :class="{ on: span('sent', 'back') }">
        <svg viewBox="0 0 120 130"><path class="helm" :d="HELM" /><path class="patina" :d="PATINA" /><path class="patch" :d="PATCH" /></svg>
        <span class="d-jmu-bars"><i v-for="(h, n) in BARS" :key="n" :style="{ height: `${h}%`, animationDelay: `${-n * 0.23}s` }" /></span>
        <span class="d-jmu-bar"><i :style="{ transform: `scaleX(${progress})` }" /></span>
        <em>{{ time }}</em>
      </div>
    </div>
  </div>
  <svg class="s-o d-jmu-grip d-z3 d-scenery" viewBox="0 0 130 200" :style="at(738, 350, 130, 200)">
    <path d="M22 50c-8-2-12-18-5-24s17 2 18 20c2 14 6 24 14 32-12 6-24-6-27-28z" />
    <rect x="102" y="6" width="22" height="15" rx="7.5" /><rect x="103" y="24" width="22" height="15" rx="7.5" /><rect x="102" y="42" width="21" height="15" rx="7.5" />
  </svg>

  <!-- From the panel to the phone: both edges light up, and the card crosses. -->
  <i class="s-o s-glow d-jmu-edge d-z3 d-scenery" :style="at(718, 222, 6, 120, { show: is('card', 'sent') })" />
  <i class="s-o s-glow d-jmu-edge d-z3 d-scenery" :style="at(744, 256, 6, 110, { show: is('sent') })" />
  <i class="s-o s-wave d-jmu-wave d-z3" :class="{ on: is('sent') }" :style="at(722, 284, 0, 0)" />
  <div class="s-o d-jmu-fly d-z3" :style="flyStyle">
    <span :class="{ on: is('sent') }"><Headphones aria-hidden="true" /></span>
  </div>

  <!-- Iris's hand in the air, seen by the camera. -->
  <i class="s-o d-jmu-sleeve d-z4" :style="sleeveStyle" />
  <Hand class="d-z4" :x="hand[0]" :y="hand[1]" :pinch="pinching" :size="HAND" :turn="turn" mirror />
  <svg class="s-o d-jmu-speed d-z4" :class="{ on: is('swipe', 'swipe2', 'back'), back: is('back') }" viewBox="0 0 80 90" :style="at(is('back') ? hand[0] - 56 : hand[0] + 192, hand[1] + 24, 80, 90, { show: is('swipe', 'swipe2', 'back') })">
    <path d="M8 16h56M20 44h52M6 72h44" />
  </svg>
</template>

<script lang="ts">
/**
 * `look` step 1, the hand low. `reach` it comes up, its echo shows. `swipe` step 2. `again` the hand comes back.
 * `swipe2` step 3. `aim` the echo on the helmet. `pinch` held, the ring fills. `card` the card grows. `sent` it goes to
 * the audio guide too. `back` a sweep the other way: step 1, the card put away.
 */
export const score = {
  beats: ['look', 'reach', 'swipe', 'again', 'swipe2', 'aim', 'pinch', 'card', 'sent', 'back'],
  rest: 'sent',
  pace: 950,
  close: true,
}
</script>

<script setup lang="ts">
import { computed } from 'vue'
import { Brush, Hammer, Headphones, Waves } from '@lucide/vue'
import Hand from '../../stage/Hand.vue'
import { at } from '../../stage/beats'
import { useScene } from '../../stage/scene'

const { is, span, beat, fr } = useScene()

const HAND = 210
const u = (n: number) => `calc(var(--u) * ${n})`

// A closed bronze helmet (eyes and nose guard), in a box of 120 × 130; its green crust and its repaired cheek.
const HELM = 'M60 8C28 8 14 32 14 62V112C14 119 20 122 26 120L46 114L50 82C51 75 46 72 37 72C29 72 27 60 36 57C47 53 55 56 56 68L57 96H63L64 68C65 56 73 53 84 57C93 60 91 72 83 72C74 72 69 75 70 82L74 114L94 120C100 122 106 119 106 112V62C106 32 92 8 60 8Z'
const PATINA = 'M22 38c8-10 16-8 16 2s-10 8-12 16-10 4-4-18zM82 26c10 4 14 14 8 16s-10-4-14-8 0-10 6-8zM18 96c8-4 14 4 10 10s-10 2-10-10zM58 20c6-2 10 4 4 6s-10-2-4-6z'
const PATCH = 'M80 84l24-6v32l-4 7-22-5-2-16z'

const BARS = [40, 70, 100, 60, 85, 50, 95, 65, 35]

const page = computed(() => (is('swipe', 'again') ? 1 : span('swipe2', 'sent') ? 2 : 0))
const open = computed(() => is('card', 'sent'))
const pinching = computed(() => is('pinch', 'card'))
const steps = computed(() => [
  { title: fr.value ? 'Façonné' : 'Made', short: fr.value ? 'Façonné' : 'Made', sub: fr.value ? 'Martelé dans le bronze' : 'Hammered from bronze' },
  { title: fr.value ? 'Retrouvé en mer' : 'Found at sea', short: fr.value ? 'En mer' : 'At sea', sub: fr.value ? 'Longtemps sous le sable' : 'Long under the sand' },
  { title: fr.value ? 'Restauré' : 'Restored', short: fr.value ? 'Restauré' : 'Restored', sub: fr.value ? 'Nettoyé, joue réparée' : 'Cleaned, cheek repaired' },
])

// Where the echo is on the panel, and where the hand is (its box). The hand stays under its echo.
const ECHO: Record<string, [number, number]> = {
  look: [230, 250], reach: [256, 166], swipe: [84, 166], again: [250, 176], swipe2: [84, 166], aim: [170, 130], pinch: [170, 130], card: [170, 130], sent: [272, 128], back: [272, 166],
}
const echo = computed(() => ECHO[beat.value]!)
const HANDS: Record<string, [number, number]> = {
  look: [480, 420], reach: [540, 348], swipe: [378, 346], again: [532, 356], swipe2: [378, 346], aim: [442, 350], pinch: [442, 346], card: [442, 346], sent: [468, 364], back: [540, 348],
}
const hand = computed(() => HANDS[beat.value]!)
const TURNS: Record<string, number> = { look: -4, reach: 8, swipe: -20, again: 12, swipe2: -20, aim: -4, pinch: -4, card: -4, sent: 2, back: 20 }
const turn = computed(() => TURNS[beat.value]!)
// The sleeve hangs from the wrist, which turns with the hand around the middle of its box.
const sleeveStyle = computed(() => {
  const a = (turn.value * Math.PI) / 180
  const x = hand.value[0] + HAND / 2 - 32 * Math.sin(a)
  const y = hand.value[1] + HAND / 2 + 32 * Math.cos(a)
  return at(x - 32, y - 6, 64, 190, { turn: turn.value * 0.4 })
})

// The audio guide plays on; `back` and `look` keep the last figures while it fades.
const progress = computed(() => ({ sent: 0.12, back: 0.3, look: 0.3 })[beat.value as 'sent'] ?? 0.04)
const time = computed(() => ({ sent: '0:01', back: '0:03', look: '0:03' })[beat.value as 'sent'] ?? '0:00')

// The copy that crosses: it waits, unseen, on the card, then goes to the phone.
const flyStyle = computed(() =>
  span('sent', 'back') ? at(778, 290, 44, 44, { turn: 10, show: true }) : at(650, 242, 44, 44, { show: false }),
)
</script>
