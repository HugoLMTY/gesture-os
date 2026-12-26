<!-- Malo's iron is hot: the other hand, in the air, pinches an LED from the bin on the big screen and sets it on the
     plate. The diagram (tablet) and the run panel (phone) follow, a held pinch runs the test, the real board lights up,
     and a sweep puts it all back. -->
<template>
  <!-- Behind: the little drawers of parts. -->
  <div class="s-o d-jbe-drawers d-z1 d-scenery" :style="at(24, 112, 122, 196)">
    <i v-for="(d, k) in DRAWERS" :key="k"><em :style="{ background: d }" /></i>
  </div>
  <div class="s-o d-jbe-foot d-z2 d-scenery" :style="at(353, 338, 120, 60)" />

  <!-- The big screen: the plate seen from above, the bin and the run button. -->
  <div class="s-o d-tv d-jbe-screen d-z2 d-scenery" :style="at(178, 18, 470, 322)">
    <svg viewBox="0 0 470 322">
      <defs>
        <pattern :id="holes" width="15" height="15" patternUnits="userSpaceOnUse" x="6" y="9"><circle class="d-jbe-hole" cx="7.5" cy="7.5" r="2.2" /></pattern>
      </defs>
      <text class="d-jbe-title" x="16" y="30">{{ fr ? 'Banc d’essai' : 'Test bench' }}</text>
      <g class="d-jbe-chip" :class="{ on: running }">
        <rect x="332" y="11" width="124" height="27" rx="13.5" />
        <circle cx="347" cy="24.5" r="4.5" />
        <text x="359" y="29.5">{{ running ? `${fr ? 'En essai' : 'Running'} ${clock}` : fr ? 'Prêt' : 'Ready' }}</text>
      </g>

      <rect class="d-jbe-plate" x="126" y="52" width="330" height="184" rx="12" />
      <rect x="134" y="68" width="314" height="150" :fill="`url(#${holes})`" stroke="none" />
      <path class="d-jbe-rail d-jbe-rail--plus" d="M138 61h306" />
      <path class="d-jbe-rail d-jbe-rail--minus" d="M138 227h306" />

      <path v-for="(d, k) in WIRES" :key="`w${k}`" class="d-jbe-wire" :class="`d-jbe-wire--${k}`" :d="d" />
      <g class="d-jbe-flow" :class="{ on: running }"><path v-for="(d, k) in WIRES" :key="k" :d="d" /></g>

      <!-- The board with its microcontroller. -->
      <rect class="d-jbe-pcb" x="14" y="52" width="100" height="184" rx="10" />
      <rect class="d-jbe-metal" x="44" y="44" width="40" height="22" rx="4" />
      <rect class="d-jbe-ic" x="30" y="118" width="46" height="46" rx="5" />
      <path class="d-jbe-pads" d="M24 78v144M104 78v144" />
      <circle class="d-jbe-pin" :class="{ on: running }" cx="104" cy="100" r="6" />
      <text class="d-jbe-silk" x="94" y="90" text-anchor="end">GPIO 4</text>
      <text class="d-jbe-silk" x="94" y="216" text-anchor="end">GND</text>

      <g transform="translate(348 176)">
        <path class="d-jbe-lead" d="M-46 0h92" />
        <rect class="d-jbe-res" x="-28" y="-11" width="56" height="22" rx="11" />
        <path class="d-jbe-band" d="M-13-11v22M0-11v22M14-11v22" />
      </g>
      <text class="d-jbe-note" x="348" y="207" text-anchor="middle">220 Ω</text>

      <!-- Where the LED goes. -->
      <g class="d-jbe-slot" :class="{ off: placed, aim: is('drag') }">
        <rect x="220" y="80" width="52" height="66" rx="14" />
        <text x="246" y="119" text-anchor="middle">LED</text>
      </g>

      <!-- The bin the parts come from. -->
      <rect class="d-jbe-bin" x="14" y="246" width="298" height="66" rx="14" />
      <g class="d-jbe-cell" :class="{ on: is('reach') }"><rect x="22" y="252" width="62" height="54" rx="10" /></g>
      <text class="d-jbe-note d-jbe-empty" :class="{ on: taken }" x="53" y="284" text-anchor="middle">LED</text>
      <g transform="translate(128 279)">
        <path class="d-jbe-lead" d="M-32 0h64" />
        <rect class="d-jbe-res" x="-20" y="-9" width="40" height="18" rx="9" />
        <path class="d-jbe-band" d="M-9-9v18M1-9v18M11-9v18" />
      </g>
      <g transform="translate(203 279)"><rect class="d-jbe-ic" x="-20" y="-20" width="40" height="40" rx="8" /><circle class="d-jbe-cap" r="11" /></g>
      <g transform="translate(274 279)">
        <path class="d-jbe-lead" d="M-7 8v16M7 8v16" />
        <rect class="d-jbe-elco" x="-15" y="-22" width="30" height="34" rx="7" />
        <path class="d-jbe-elco__stripe" d="M-7-18v26" />
      </g>

      <!-- Run, then Stop: the same button. -->
      <g class="d-jbe-run" :class="{ held: is('aim', 'hold'), on: running }">
        <rect x="328" y="252" width="128" height="54" rx="27" />
        <path v-if="!running" class="d-jbe-run__icon" d="M356 268v22l18-11z" />
        <path v-else class="d-jbe-run__icon" d="M356 270h18v18h-18z" />
        <text x="382" y="285">{{ running ? (fr ? 'Arrêter' : 'Stop') : fr ? 'Lancer' : 'Run' }}</text>
      </g>
    </svg>
  </div>
  <i class="s-o d-jbe-lens d-z2 d-scenery" :class="{ on: !is('idle') }" :style="at(407, 5, 12, 12)" />

  <!-- The same montage, as a diagram. -->
  <div class="s-o d-tablet d-jbe-tablet d-z2 d-scenery" :style="at(670, 24, 184, 174)">
    <svg viewBox="0 0 184 174" :class="{ placed, running }">
      <text class="d-jbe-title d-jbe-title--s" x="14" y="28">{{ fr ? 'Schéma' : 'Diagram' }}</text>
      <path class="d-jbe-line" d="M54 72h34M122 72h34v14l8 4-16 8 16 8-16 8 8 4v24H54" />
      <rect class="d-jbe-line d-jbe-mcu" x="16" y="56" width="38" height="96" rx="7" />
      <text class="d-jbe-note" x="58" y="93">GPIO 4</text>
      <text class="d-jbe-note" x="58" y="152">GND</text>
      <text class="d-jbe-note" x="142" y="114" text-anchor="end">220 Ω</text>
      <rect class="d-jbe-hollow" x="88" y="58" width="34" height="28" rx="8" />
      <circle class="d-jbe-shine" cx="105" cy="72" r="22" />
      <g class="d-jbe-sym">
        <path pathLength="1" d="M88 72h8M96 61v22l18-11-18-11" />
        <path pathLength="1" d="M114 61v22M114 72h8" />
        <path pathLength="1" d="M108 58l9-9M111 49h6v6M117 62l9-9M120 53h6v6" />
      </g>
      <g class="d-jbe-flow d-jbe-flow--s" :class="{ on: running }"><path d="M54 72h102v14l8 4-16 8 16 8-16 8 8 4v24H54" /></g>
    </svg>
  </div>

  <!-- From the screen to the two others: the edges light, the LED's twin crosses. -->
  <i class="s-o s-glow d-jbe-edge d-z2 d-scenery" :style="at(651, 54, 6, 116, { show: is('drop') })" />
  <i class="s-o s-glow d-jbe-edge d-z2 d-scenery" :style="at(661, 54, 6, 116, { show: is('drop') })" />
  <i class="s-o s-wave d-jbe-wave d-z2" :class="{ on: is('drop') }" :style="at(659, 112, 0, 0)" />
  <div class="s-o d-jbe-spark d-z2" :style="span('drop', 'sweep') ? at(761, 82, 28, 28) : at(410, 116, 28, 28, { show: false })">
    <span :class="{ on: is('drop') }" />
  </div>

  <!-- The bench, and what is on it. -->
  <div class="s-o d-jbe-bench d-z3 d-scenery" :style="at(-200, 400, 1400, 140)" />
  <svg class="s-o d-jbe-cable d-z3 d-scenery" viewBox="0 0 90 64" :style="at(342, 388, 90, 64)">
    <path d="M72 6C62 40 2 18 2 44S14 58 30 58" />
    <path class="d-jbe-pulse" :class="{ on: is('run') }" pathLength="100" d="M72 6C62 40 2 18 2 44S14 58 30 58" />
  </svg>
  <svg class="s-o d-jbe-real d-z3 d-scenery" viewBox="0 0 212 84" :style="at(368, 406, 212, 84)">
    <rect class="d-jbe-pcb" x="8" y="10" width="102" height="62" rx="8" />
    <rect class="d-jbe-metal" x="0" y="28" width="22" height="24" rx="3" />
    <rect class="d-jbe-ic" x="42" y="27" width="30" height="28" rx="3" />
    <path class="d-jbe-pads" d="M22 18h80M22 64h80" />
    <rect class="d-jbe-plate" x="122" y="14" width="86" height="58" rx="7" />
    <path class="d-jbe-jump" d="M102 18c14-20 36-6 42 24" />
    <path class="d-jbe-jump d-jbe-jump--gnd" d="M102 64c22 14 54 10 82-12" />
    <path class="d-jbe-lead" d="M162 52h24" />
    <rect class="d-jbe-res" x="164" y="47" width="20" height="10" rx="5" />
  </svg>
  <i class="s-o d-jbe-halo d-z3 d-scenery" :style="at(462, 384, 120, 100, { show: running })" />
  <svg class="s-o d-jbe-reled d-z3 d-scenery" :class="{ on: running }" viewBox="-24 -34 48 62" :style="at(504, 404, 40, 52)">
    <path class="d-jbe-lead" d="M-7 10v17M7 10v17" />
    <path class="d-jbe-dome" d="M-15 10V-7a15 15 0 0 1 30 0v17z" />
    <path class="d-jbe-rim" d="M-19 10h38" />
    <path class="d-jbe-rays" d="M0-27v-6M-18-20l-5-5M18-20l5-5M-22-5h-2M22-5h2" />
  </svg>
  <i class="s-o s-wave d-jbe-wave d-z3" :class="{ on: is('run') }" :style="at(524, 424, 0, 0)" />

  <svg class="s-o d-jbe-bits d-z3 d-scenery" viewBox="0 0 160 46" :style="at(590, 446, 146, 42, { turn: -3 })">
    <path class="d-jbe-lead" d="M4 14h50M30 36l44-6" />
    <rect class="d-jbe-res" x="17" y="8" width="24" height="12" rx="6" />
    <rect class="d-jbe-res" x="40" y="27" width="24" height="12" rx="6" transform="rotate(-8 52 33)" />
    <circle class="d-jbe-spool" cx="118" cy="24" r="19" /><circle class="d-jbe-spool__core" cx="118" cy="24" r="7" />
    <path class="d-jbe-lead" d="M137 24c14 2 10 16 22 18" />
  </svg>

  <!-- The run panel. -->
  <div class="s-o d-phone d-jbe-phone d-z3 d-scenery" :style="at(730, 224, 118, 228)">
    <svg viewBox="0 0 118 228" :class="{ running }">
      <text class="d-jbe-title d-jbe-title--s" x="59" y="26" text-anchor="middle">{{ fr ? 'Essai' : 'Test' }}</text>
      <g class="d-jbe-row" :class="{ on: placed }">
        <rect x="9" y="38" width="100" height="28" rx="9" />
        <circle cx="19" cy="52" r="5" />
        <text x="28" y="56.5">LED · GPIO 4</text>
      </g>
      <text class="d-jbe-volt" x="59" y="104" text-anchor="middle">{{ volt }}</text>
      <text class="d-jbe-note" x="59" y="122" text-anchor="middle">{{ amp }}</text>
      <path class="d-jbe-axis" d="M14 164h90" />
      <path class="d-jbe-trace" :class="{ far: is('work') }" pathLength="100" d="M14 163h12V138h16v4h14v-4h16v3h14v-3h18" />
      <g class="d-jbe-btn" :class="{ down: is('run') }">
        <rect x="12" y="176" width="94" height="38" rx="19" />
        <text x="59" y="200.5" text-anchor="middle">{{ running ? (fr ? 'Arrêter' : 'Stop') : fr ? 'Lancer' : 'Run' }}</text>
      </g>
    </svg>
  </div>

  <!-- The LED itself: in the bin, between two fingers, on the plate. -->
  <svg class="s-o d-jbe-led d-z2" :class="{ lit: running, up: is('pinch', 'drag') }" viewBox="-30 -42 60 76" :style="ledStyle">
    <circle class="d-jbe-led__halo" cx="0" cy="-6" r="29" />
    <path class="d-jbe-lead" d="M-8 10v20M8 10v20" />
    <path class="d-jbe-dome" d="M-16 10V-8a16 16 0 0 1 32 0v18z" />
    <path class="d-jbe-rim" d="M-21 10h42" />
    <path class="d-jbe-rays" d="M0-31v-8M-21-25l-6-6M21-25l6-6M-24-8h-5M24-8h5" />
  </svg>

  <!-- The echo of the free hand on the screen: a halo, the ring of a held pinch, the trail of a sweep. -->
  <div class="s-o d-jbe-trail d-z2" :class="{ on: is('drag') }" :style="at(228, 205, 200, 20, { turn: -40, show: is('drag') })"><i /></div>
  <div class="s-o d-jbe-trail d-jbe-trail--back d-z2" :class="{ on: is('sweep') }" :style="at(262, 220, 300, 22, { turn: 10, show: is('sweep') })"><i /></div>
  <div class="s-o d-jbe-echo d-z2" :class="{ pinch: pinching }" :style="at(echo[0], echo[1], 0, 0, { show: !is('idle', 'work') })">
    <i class="d-jbe-echo__halo" />
    <i class="d-jbe-dot" />
    <svg viewBox="-50 -50 100 100" :class="{ on: span('hold', 'run') }"><circle r="39" pathLength="100" /></svg>
    <i class="d-jbe-ripple" :class="{ on: is('pinch', 'drop', 'run') }" :key="beat" />
  </div>

  <!-- Malo's other hand: the iron, still hot. -->
  <div class="s-o d-jbe-iron d-z3 d-scenery" :style="at(94, 346, 290, 160)">
    <svg viewBox="0 0 290 160" :class="{ work: is('work') }">
      <g class="d-jbe-joint">
          <rect x="222" y="134" width="70" height="20" rx="4" />
          <path d="M232 144h52" />
        </g>
      <g class="d-jbe-iron__move">
        <path class="d-jbe-cord" d="M84 66C50 42 20 60-70 40" />
        <path class="d-jbe-sleeve" d="M-86 210L28 98c12-10 32-6 42 8l8 14L-14 220z" />
        <path class="d-jbe-grip" d="M84 66L172 106" />
        <path class="d-jbe-barrel" d="M172 106l44 20" />
        <path class="d-jbe-tip" d="M216 126l28 13" />
        <circle class="d-jbe-hot" cx="244" cy="139" r="15" />
        <!-- The fingers close over the handle. -->
        <g transform="translate(4 -20)">
          <path class="d-jbe-skin" d="M42 122c12-20 34-34 56-38 14-3 30 3 40 12 8 8 4 17-7 15l-19-4 15 13c9 9 1 20-11 15l-18-9 8 11c6 10-5 18-15 11l-19-13c-8 9-20 11-30 1z" />
          <path class="d-jbe-knuckle" d="M93 111l18 10M80 121l14 11M104 98l18 5" />
        </g>
        <g class="d-jbe-smoke">
          <path d="M246 128c-9-10 7-16 0-30" />
          <path d="M256 126c-8-11 8-18 0-32" />
        </g>
      </g>
      <g class="d-jbe-spatter"><path d="M262 130l8-8M266 142h11M246 118v-10" /></g>
    </svg>
  </div>

  <!-- The free hand, in the air, seen by the camera. -->
  <Hand class="d-z4" :x="hand[0]" :y="hand[1]" :pinch="pinching" :size="HAND" :turn="turn" />
</template>

<script lang="ts">
/**
 * `idle` the plate waits for its LED. `reach` the hand comes up, its echo lands on the bin. `pinch` the LED is taken.
 * `drag` to the plate. `drop` it clicks in, and crosses to the diagram and the panel. `aim` the echo on Run. `hold` the
 * ring fills. `run` the LED lights everywhere, the real board included. `work` both of Malo's hands are free of the
 * screen: the iron goes back to its joint. `sweep` a swipe in the air stops the test and puts the LED away.
 */
export const score = {
  beats: ['idle', 'reach', 'pinch', 'drag', 'drop', 'aim', 'hold', 'run', 'work', 'sweep'],
  rest: 'run',
  pace: 950,
  close: true,
}
</script>

<script setup lang="ts">
import { computed, useId } from 'vue'
import Hand from '../../stage/Hand.vue'
import { at } from '../../stage/beats'
import { useScene } from '../../stage/scene'

const { is, span, beat, fr } = useScene()

const HAND = 196
const holes = useId()
// GPIO 4 to the anode, the cathode to the resistor, the resistor back to GND.
const WIRES = ['M104 100C158 100 160 190 208 184S238 160 238 134', 'M254 134v42h48', 'M394 176c42 0 40 44-6 44H180c-42 0-34-18-76-18']
const DRAWERS = ['var(--s-coral)', 'var(--s-blue)', 'var(--s-mint)', 'var(--s-violet)', 'var(--s-blue)', 'var(--s-coral)', 'var(--s-mint)', 'var(--s-violet)', 'var(--s-coral)']

const placed = computed(() => span('drop', 'work'))
const running = computed(() => span('run', 'work'))
const taken = computed(() => span('pinch', 'work'))
const pinching = computed(() => is('pinch', 'drag', 'hold', 'run'))

const clock = computed(() => (is('work') ? '00:02' : '00:01'))
const decimal = (v: string) => (fr.value ? v.replace('.', ',') : v)
const volt = computed(() => decimal(running.value ? (is('work') ? '3.29 V' : '3.30 V') : '0.00 V'))
const amp = computed(() => (running.value ? (is('work') ? '9 mA' : '8 mA') : '0 mA'))

// The LED: in the bin, lifted and larger between the fingers, then seated on the plate.
const ledStyle = computed(() => {
  if (is('pinch')) return at(201, 241, 60, 76, { scale: 1.15, turn: -8 })
  if (is('drag')) return at(394, 78, 60, 76, { scale: 1.45, turn: 12 })
  if (placed.value) return at(394, 88, 60, 76, { scale: 1.2 })
  return at(201, 259, 60, 76, { scale: 0.82 })
})

// The echo on the screen, and the hand's box: the hand moves less than what it drives.
const ECHO: Record<string, [number, number]> = {
  idle: [508, 283], reach: [231, 297], pinch: [231, 280], drag: [424, 117], drop: [424, 127], aim: [524, 297], hold: [524, 297], run: [524, 297], work: [524, 297], sweep: [268, 250],
}
const echo = computed(() => ECHO[beat.value]!)
const HANDS: Record<string, [number, number]> = {
  idle: [562, 336], reach: [240, 306], pinch: [242, 294], drag: [396, 218], drop: [404, 232], aim: [516, 308], hold: [516, 308], run: [516, 312], work: [562, 338], sweep: [278, 270],
}
const hand = computed(() => HANDS[beat.value]!)
const TURNS: Record<string, number> = { idle: 16, reach: -8, pinch: -4, drag: 8, drop: 12, aim: 0, hold: 0, run: 0, work: 18, sweep: -26 }
const turn = computed(() => TURNS[beat.value]!)
</script>
