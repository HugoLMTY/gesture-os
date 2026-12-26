<!-- 21:00, quiz night: one question on the big screen, two players and two means of input. Zoé holds a gamepad
     (coral), Mia a phone (blue). Each has a focus of their own colour on the same four tiles, at the same time. -->
<template>
  <i class="s-o d-jqz-halo d-z1 d-scenery" :style="at(-80, 20, 340, 340)" />
  <svg class="s-o d-jqz-lamp d-z1 d-scenery" viewBox="0 0 70 330" :style="at(56, 120, 70, 330)">
    <path class="pole" d="M35 56V318M14 320h42" />
    <path class="shade" d="M18 6h34l16 56H2z" />
  </svg>

  <!-- The big screen -->
  <div class="s-o d-jqz-screen d-z2 d-scenery" :class="{ coral: won === 0, blue: won === 1 }" :style="at(148, 14, 572, 340)">
    <!-- One panel for each question: the next one always comes from the right -->
    <div v-for="(q, r) in QUESTIONS" :key="r" class="s-o d-jqz-panel" :style="at(slide[r]!, 0, 572, 340, { show: slide[r] === 0 })">
      <p class="d-jqz-question">
        <small>Question {{ r + 1 }}</small>
        <span>{{ fr ? q.fr : q.en }}</span>
      </p>
      <div v-for="(a, i) in q.answers" :key="i" class="d-jqz-tile" :class="tileState(r, i)" :style="box(BOXES[i]!)">
        <span class="d-jqz-shape" :class="`d-jqz-shape--${i}`"><component :is="SHAPES[i]" /></span>
        <b>{{ fr ? a[1] : a[0] }}</b>
        <span v-for="(p, k) in PLAYERS" :key="k" class="d-jqz-mark" :class="[`d-jqz-p${k}`, { on: lockedOn(k, r) === i }]">
          <component :is="p.icon" />
        </span>
        <span class="d-jqz-verdict" :class="{ on: r === round && revealed && (i === RIGHT || lockedOn(0, r) === i || lockedOn(1, r) === i), no: i !== RIGHT }">
          <component :is="i === RIGHT ? Check : X" />
        </span>
      </div>
    </div>

    <!-- The two scores -->
    <div v-for="(p, k) in PLAYERS" :key="p.name" class="s-o d-jqz-score" :class="[`d-jqz-p${k}`, { up: won === k }]" :style="at(k ? 466 : 14, 14, 92, 66)">
      <span><component :is="p.icon" />{{ p.name }}</span>
      <b><span :style="{ translate: `0 ${points[k] ? -50 : 0}%` }"><i>0</i><i>1</i></span></b>
    </div>

    <!-- The countdown melts -->
    <div class="s-o d-jqz-time" :style="at(16, 92, 500, 10)"><i :class="{ low: seconds <= 4 }" :style="{ transform: `scaleX(${seconds / 10})` }" /></div>
    <b class="s-o d-jqz-seconds" :class="{ low: seconds <= 4 }" :style="at(524, 82, 32, 30)"><span :key="seconds">{{ seconds }}</span></b>

    <!-- One focus for each player, with the sign of what moves it -->
    <div v-for="(p, k) in PLAYERS" :key="`f${p.name}`" class="s-o d-jqz-focus" :class="[`d-jqz-p${k}`, { locked: lockedOn(k, round) !== undefined, fresh: is('ask', 'next') }]" :style="ring(k)">
      <span><component :is="p.icon" /></span>
    </div>
    <i v-if="hitA !== undefined" :key="`ha${beat}`" class="d-jqz-hit d-jqz-p0" :style="box(BOXES[hitA]!)" />
    <i v-if="hitB !== undefined" :key="`hb${beat}`" class="d-jqz-hit d-jqz-p1" :style="box(BOXES[hitB]!)" />

    <!-- The point flies from the right answer to its score -->
    <b v-if="is('party', 'party2')" :key="`p${beat}`" class="d-jqz-plus" :class="`d-jqz-p${won}`" :style="box(won ? [488, 62, 48, 34] : [36, 62, 48, 34])"
      ><span :style="{ '--fx': won ? -88 : 364, '--fy': 82 }">+1</span></b
    >
    <span v-if="is('party', 'party2')" :key="`c${beat}`" class="d-jqz-confetti">
      <i v-for="n in 22" :key="n" :style="confetti(n)" />
    </span>
  </div>

  <!-- The sofa, seen from behind, and the popcorn on its back -->
  <svg class="s-o d-jqz-sofa d-z3 d-scenery" viewBox="0 0 800 110" :style="at(96, 426, 800, 110)">
    <path d="M0 110V62q0-22 22-22h34V34Q56 8 86 8h288q22 0 26 14 4-14 26-14h288q30 0 30 26v6h34q22 0 22 22v48z" />
    <path class="edge" d="M66 22q6-8 20-8h288q20 0 24 14M426 14h288q16 0 20 9" />
  </svg>
  <svg class="s-o d-jqz-popcorn d-z3 d-scenery" :class="{ hop: is('party', 'party2') }" viewBox="0 0 120 100" :style="at(536, 366, 116, 97)">
    <g class="corn">
      <circle v-for="([cx, cy, r], n) in CORN" :key="n" :cx="cx" :cy="cy" :r="r" :style="{ animationDelay: `${n * 40}ms` }" />
    </g>
    <path class="bowl" d="M10 40h100l-14 50a8 8 0 0 1-8 6H32a8 8 0 0 1-8-6z" />
    <path class="stripe" d="M32 43l8 52M60 43v52M88 43l-8 52" />
  </svg>

  <!-- Zoé: the gamepad. What is used lights, the thumb is on it. -->
  <div class="s-o d-jqz-pad d-z4" :style="at(232, 356, 260, 164)">
    <div class="d-jqz-float">
      <div :class="{ rumble: is('party') }">
        <svg viewBox="0 0 270 170">
          <path class="shoulder" d="M46 22q4-16 30-16t30 12zM224 22q-4-16-30-16t-30 12z" />
          <path class="body" d="M60 14h150c32 0 44 26 52 76l6 38c4 30-28 44-46 22l-26-30H74l-26 30c-18 22-50 8-46-22l6-38c8-50 20-76 52-76z" />
          <path class="light" d="M120 16h30" />
          <circle class="well" cx="64" cy="56" r="28" />
          <g class="cap" :class="stick"><circle cx="64" cy="56" r="19" /><circle class="dimple" cx="64" cy="56" r="9" /></g>
          <path class="chevron" :class="{ on: stick === 'right' }" d="M97 47l10 9-10 9" />
          <path class="chevron" :class="{ on: stick === 'down' }" d="M55 88l9 9 9-9" />
          <path class="cross" d="M93 77h16v16h16v16h-16v16H93v-16H77V93h16z" />
          <path :key="`u${beat}`" class="arm" :class="{ on: is('pick') }" d="M93 77h16v18H93z" />
          <circle class="well" cx="170" cy="100" r="20" />
          <circle class="cap2" cx="170" cy="100" r="13" />
          <path class="menu" d="M116 42h12M142 42h12" />
          <g class="keys">
            <circle cx="206" cy="33" r="12.5" />
            <circle cx="183" cy="56" r="12.5" />
            <circle cx="229" cy="56" r="12.5" />
            <g :key="`a${beat}`" class="key" :class="{ on: pressA }"><circle cx="206" cy="79" r="14.5" /><text x="206" y="84">A</text></g>
          </g>
          <g class="thumb" :style="{ transform: `translate(${left[0]}px, ${left[1]}px)` }"><path d="M-58 56Q-42 12-3 5" /></g>
          <g class="thumb" :style="{ transform: `translate(${right[0]}px, ${right[1]}px)` }"><path d="M42 54Q36 14 3 5" /></g>
          <path class="sleeve" d="M10 158L-46 240M260 158l56 82" />
          <path class="palm" d="M14 108c18-6 30 14 30 30s-16 34-32 30-20-16-18-32 8-25 20-28zM256 108c-18-6-30 14-30 30s16 34 32 30 20-16 18-32-8-25-20-28z" />
          <circle v-if="used" :key="`r${beat}`" class="ripple" :cx="used[0]" :cy="used[1]" r="24" />
        </svg>
      </div>
    </div>
  </div>

  <!-- Mia: the phone as a remote, the same four shapes in the same places, and OK -->
  <div class="s-o d-jqz-phone d-z4" :style="at(714, 206, 150, 300)">
    <div class="d-jqz-float d-jqz-float--late">
      <div :class="{ rumble: is('party2') }">
        <svg viewBox="0 0 150 300">
          <path class="sleeve" d="M118 278l46 70" />
          <path class="palm" d="M28 232c-4 30 18 56 56 58s60-20 60-52l-4-60-30 30z" />
          <rect class="case" x="6" y="4" width="128" height="256" rx="24" />
          <rect class="glass" x="12" y="10" width="116" height="244" rx="19" />
          <rect class="notch" x="52" y="17" width="36" height="8" rx="4" />
          <g v-for="(s, i) in SHAPES" :key="i" class="pkey" :class="keyState(i)" :transform="`translate(${KEYS[i]![0]} ${KEYS[i]![1]})`">
            <rect class="bg" width="50" height="58" rx="12" />
            <component :is="s" :x="12" :y="16" width="26" height="26" :class="`d-jqz-shape--${i}`" />
          </g>
          <g class="ok" :class="{ sent: lockedOn(1, round) !== undefined }">
            <circle cx="70" cy="200" r="30" />
            <text x="70" y="208">OK</text>
          </g>
          <circle v-if="tap" :key="`t${beat}`" class="ripple" :cx="tap[0]" :cy="tap[1]" r="20" />
          <circle v-if="tap" :key="`d${beat}`" class="dot" :cx="tap[0]" :cy="tap[1]" r="13" />
          <!-- Fingers round the far edge, the thumb over the glass -->
          <path class="fingers" d="M2 150h12M0 176h14M2 202h12M8 227h12" />
          <path class="thumb" :d="thumb" :style="{ d: `path('${thumb}')` }" />
          <ellipse class="nail" rx="6.5" ry="8.5" :style="{ transform: `translate(${tip[0] + 1}px, ${tip[1] + 2}px) rotate(-38deg)` }" />
        </svg>
      </div>
    </div>
  </div>

  <!-- Who holds what -->
  <div v-for="(p, k) in PLAYERS" :key="`n${p.name}`" class="s-o d-jqz-name d-z4" :class="`d-jqz-p${k}`" :style="k ? at(738, 164, 100, 32) : at(146, 392, 100, 32)">
    <component :is="p.icon" />{{ p.name }}
  </div>
</template>

<script lang="ts">
/** Two questions, one point each, then a rematch: the first beat brings question 1 back from the right and rolls the
 *  scores to zero. At rest: the first point just won. */
export const score = {
  beats: ['ask', 'move', 'think', 'pick', 'lockA', 'lockB', 'reveal', 'party', 'next', 'move2', 'lock2', 'reveal2', 'party2'],
  rest: 'party',
  pace: 950,
  close: true,
}
</script>

<script setup lang="ts">
import { computed } from 'vue'
import { Check, Circle, Diamond, Gamepad2, Smartphone, Square, Triangle, X } from '@lucide/vue'
import { at } from '../../stage/beats'
import { useScene } from '../../stage/scene'

const { is, span, beat, fr } = useScene()

const PLAYERS = [
  { name: 'Zoé', icon: Gamepad2 },
  { name: 'Mia', icon: Smartphone },
]
const SHAPES = [Triangle, Circle, Square, Diamond]
/** Answers as [en, fr]. The right one is the second tile both times. */
const QUESTIONS = [
  {
    en: 'Which planet is closest to the Sun?',
    fr: 'Quelle planète est la plus proche du Soleil ?',
    answers: [['Venus', 'Vénus'], ['Mercury', 'Mercure'], ['Mars', 'Mars'], ['Jupiter', 'Jupiter']],
  },
  {
    en: 'How many legs does a spider have?',
    fr: 'Combien de pattes a une araignée ?',
    answers: [['6', '6'], ['8', '8'], ['10', '10'], ['12', '12']],
  },
]
const RIGHT = 1
type Box = [number, number, number, number]
const BOXES: Box[] = [[16, 114, 263, 99], [293, 114, 263, 99], [16, 226, 263, 99], [293, 226, 263, 99]]
const box = ([x, y, w, h]: Box) => ({ left: `calc(var(--u) * ${x})`, top: `calc(var(--u) * ${y})`, width: `calc(var(--u) * ${w})`, height: `calc(var(--u) * ${h})` })

const second = computed(() => span('next'))
const round = computed(() => (second.value ? 1 : 0))
/** Where each panel is: it leaves to the left, and goes back to the right while nothing shows it. */
const slide = computed(() => [!second.value ? 0 : span('reveal2') ? 580 : -580, second.value ? 0 : is('ask') ? -580 : 580])
const revealed = computed(() => is('reveal', 'party', 'reveal2', 'party2'))
/** Who has just won the round, once the answer shows. */
const won = computed(() => (is('party', 'reveal') ? 0 : is('reveal2', 'party2') ? 1 : undefined))
const points = computed(() => [span('party') ? 1 : 0, is('party2') ? 1 : 0])

/** The tile under each focus. Zoé's: stick down, stick right, cross up. Mia's: wherever the thumb taps. */
const FOCUS: Record<string, [number, number]> = {
  ask: [0, 3], move: [2, 1], think: [3, 0], pick: [1, 0], lockA: [1, 0], lockB: [1, 0], reveal: [1, 0], party: [1, 0],
  next: [0, 3], move2: [2, 1], lock2: [2, 1], reveal2: [2, 1], party2: [2, 1],
}
const lockedOn = (k: number, r: number) => {
  if (r === 0) return span(k ? 'lockB' : 'lockA') ? (second.value ? (k ? 0 : 1) : FOCUS[beat.value]![k]) : undefined
  return span('lock2') ? FOCUS[beat.value]![k] : undefined
}
function tileState(r: number, i: number) {
  const [a, b] = [lockedOn(0, r) === i, lockedOn(1, r) === i]
  const done = r === 0 ? span('reveal') : revealed.value && second.value
  if (!done) return { zoe: a, lou: b }
  return i === RIGHT ? { right: true } : { wrong: true, zoe: a, lou: b }
}
/** Hidden by the answer, the focuses already go to where the next question finds them. */
function ring(k: number) {
  const [x, y, w, h] = BOXES[(is('party', 'party2') ? FOCUS.ask! : FOCUS[beat.value]!)[k]!]!
  return at(x - 6, y - 6, w + 12, h + 12, { show: !revealed.value })
}
const hitA = computed(() => (is('lockA') ? 1 : is('lock2') ? 2 : undefined))
const hitB = computed(() => (is('lockB') ? 0 : is('lock2') ? 1 : undefined))

const SECONDS: Record<string, number> = { ask: 10, move: 8, think: 6, pick: 5, lockA: 4, lockB: 3, reveal: 3, party: 3, next: 10, move2: 7, lock2: 5, reveal2: 5, party2: 5 }
const seconds = computed(() => SECONDS[beat.value]!)

// ---- the gamepad
const stick = computed(() => (is('move', 'move2') ? 'down' : is('think') ? 'right' : ''))
const pressA = computed(() => is('lockA', 'lock2'))
const left = computed<[number, number]>(() => (is('pick') ? [92, 90] : stick.value === 'right' ? [65, 68] : stick.value === 'down' ? [55, 78] : [55, 70]))
const right = computed<[number, number]>(() => (pressA.value ? [208, 89] : [218, 96]))
const used = computed<[number, number] | null>(() => (pressA.value ? [206, 79] : is('pick') ? [101, 85] : stick.value ? [64, 56] : null))

// ---- the phone
/** The keys, in the drawing of the phone. */
const KEYS: [number, number][] = [[18, 36], [72, 36], [18, 100], [72, 100]]
const centre = (i: number): [number, number] => [KEYS[i]![0] + 25, KEYS[i]![1] + 29]
const OK: [number, number] = [70, 200]
const tap = computed<[number, number] | null>(() => (is('move', 'move2') ? centre(1) : is('think') ? centre(0) : is('lockB', 'lock2') ? OK : null))
/** From the palm to the point touched, a little low and right so that the shape stays readable. */
const tip = computed<[number, number]>(() => (tap.value ? [tap.value[0] + 9, tap.value[1] + 13] : [106, 204]))
const thumb = computed(() => {
  const [x, y] = tip.value
  return `M138 254 Q ${Math.round((x + 138) / 2 + 24)} ${Math.round((y + 254) / 2 + 6)} ${x} ${y}`
})
function keyState(i: number) {
  const r = round.value
  const picked = FOCUS[beat.value]![1] === i
  const sent = lockedOn(1, r) === i
  return { sel: picked && !sent, sent, right: sent && revealed.value && i === RIGHT, wrong: sent && revealed.value && i !== RIGHT }
}

// ---- the party
const CORN: [number, number, number][] = [[28, 34, 13], [46, 24, 15], [68, 20, 14], [88, 30, 14], [60, 34, 16], [40, 40, 13], [80, 40, 13]]
const COLORS = ['var(--s-coral)', 'var(--s-blue)', 'var(--s-mint)', 'var(--s-violet)', 'var(--foreground)']
/** Pieces thrown from the middle of the right tile, the same at each loop. */
function confetti(n: number) {
  const angle = (n / 22) * Math.PI * 2
  const far = 70 + ((n * 37) % 80)
  return {
    '--cx': Math.round(Math.cos(angle) * far * 1.5),
    '--cy': Math.round(Math.sin(angle) * far),
    '--turn': `${(n * 97) % 360}deg`,
    background: COLORS[n % COLORS.length],
  }
}
</script>
