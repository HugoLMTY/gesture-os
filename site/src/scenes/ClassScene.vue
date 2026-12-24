<!-- 14:00, in class. Two hands in front of a camera unfold a house model on the big screen, floor by floor, then one
     pinches the rooms to look at what is behind the wall. -->
<template>
  <!-- The class's screen and its camera -->
  <div class="s-o d-jcl-screen d-z1 d-scenery" :style="at(138, 4, 724, 512)">
    <svg viewBox="0 0 680 488" preserveAspectRatio="none">
      <path class="d-jcl-grid" d="M40 394L340 270l300 124M90 434L390 310M190 462L490 338M590 434L290 310M490 462L190 338" />
    </svg>
  </div>
  <div class="s-o d-jcl-cam d-z1 d-scenery" :style="at(722, 14, 126, 30)">
    <i class="d-jcl-cam__lens" />
    <span :class="{ on: span('grip', 'drop') || is('close') }">{{ fr ? '2 mains' : '2 hands' }}</span>
  </div>

  <!-- How far apart the hands are -->
  <i class="s-o d-jcl-line d-z2" :style="at(line[0], line[2], line[1] - line[0], 0, { show: tracking })" />
  <div class="s-o d-jcl-gauge d-z3" :style="at(gauge[0], gauge[1], 112, 34, { show: tracking })">
    <MoveHorizontal /><b>{{ gauge[2] }} cm</b>
  </div>

  <i class="s-o d-jcl-shade d-z2" :style="at(280, 452, 440, 60, { scale: up ? 1.12 : open ? 0.7 : 0.95, show: true })" />

  <!-- Foundations -->
  <svg class="s-o d-jcl-layer d-jcl-found d-z2" viewBox="0 0 400 320" :style="place(baseFound, scale)">
    <g class="d-jcl-fade" :class="{ off: up }">
      <path class="d-jcl-fl" v-bind="d(found.left)" />
      <path class="d-jcl-fr" v-bind="d(found.right)" />
      <path class="d-jcl-ft" v-bind="d(found.top)" />
      <path class="d-jcl-footing" v-bind="d(found.ring)" />
      <path class="d-jcl-hatch" v-bind="d(found.hatch)" />
      <path class="d-jcl-pipe" v-bind="d(found.pipe)" />
    </g>
  </svg>

  <!-- The rooms: the one that is caught -->
  <svg class="s-o d-jcl-layer d-jcl-rooms d-z2" :class="{ 'd-jcl-rooms--held': held, 'd-jcl-rooms--up': up }" viewBox="0 0 400 320" :style="roomsStyle">
    <path class="d-jcl-wl" v-bind="d(room.left)" />
    <path class="d-jcl-wr" v-bind="d(room.right)" />
    <path class="d-jcl-glass" v-bind="d(room.windows)" />
    <path class="d-jcl-door" v-bind="d(room.door)" />
    <path class="d-jcl-wall" v-bind="d(room.top)" />
    <path class="d-jcl-floor" v-bind="d(room.floor)" />
    <path class="d-jcl-behind" :class="{ on: up }" v-bind="d(room.bedroom)" />
    <g class="d-jcl-inside">
      <path v-for="(f, i) in room.solids" :key="i" :class="f[0]" v-bind="d(f[1])" />
    </g>
    <path class="d-jcl-that" :class="{ on: up }" v-bind="d(room.that)" />
    <path class="d-jcl-hold" :class="{ on: held }" v-bind="d(room.outline)" />
    <g class="d-jcl-names" :class="{ on: up }">
      <g v-for="n in names" :key="n.text" :style="{ transform: `translate(${n.at[0]}px, ${n.at[1]}px)` }">
        <text>{{ n.text }}</text>
      </g>
    </g>
  </svg>

  <!-- The frame -->
  <svg class="s-o d-jcl-layer d-jcl-timber d-z2" :class="{ 'd-jcl-late': is('close') }" viewBox="0 0 400 320" :style="place(baseFrame, scale)">
    <g class="d-jcl-fade" :class="{ off: up, 'd-jcl-fade--in': !open }">
      <path class="d-jcl-beam d-jcl-beam--back" :d="FRAME.back" />
      <path class="d-jcl-beam" :d="FRAME.trusses" />
      <path class="d-jcl-beam d-jcl-beam--thin" :d="FRAME.struts" />
      <path class="d-jcl-beam" :d="FRAME.front" />
    </g>
  </svg>

  <!-- The roof -->
  <svg class="s-o d-jcl-layer d-jcl-roof d-z2" :class="{ 'd-jcl-later': is('close') }" viewBox="0 0 400 320" :style="place(baseRoof, scale)">
    <g class="d-jcl-fade" :class="{ off: up }">
      <path class="d-jcl-slope d-jcl-slope--back" :d="ROOF.back" />
      <path class="d-jcl-gable" :d="ROOF.gable" />
      <circle class="d-jcl-glass" :cx="ROOF.eye[0]" :cy="ROOF.eye[1]" r="11" />
      <path class="d-jcl-chimney" :d="ROOF.chimneySide" />
      <path class="d-jcl-slope" :d="ROOF.front" />
      <path class="d-jcl-tiles" :d="ROOF.tiles" />
      <path class="d-jcl-chimney" :d="ROOF.chimney" />
      <path class="d-jcl-verge" :d="ROOF.verge" />
      <g :style="{ transform: `translate(${ROOF.smoke[0]}px, ${ROOF.smoke[1]}px)` }">
        <circle v-for="i in 3" :key="i" class="d-jcl-smoke" r="7" :style="{ animationDelay: `${-i * 1.1}s` }" />
      </g>
    </g>
  </svg>

  <!-- The question, on the wall it is about -->
  <div class="s-o d-jcl-ask d-z2" :style="at(askAt[0], askAt[1], 40, 40, { show: is('shut', 'grip'), scale: is('shut', 'grip') ? 1 : 0.4 })"><b>?</b></div>

  <!-- The names of the floors, one by one -->
  <template v-for="(l, i) in labels" :key="i">
    <i class="s-o d-jcl-lead d-z2" :class="{ 'd-jcl-in': l.show }" :style="at(324, l.y - 1, l.to - 324, 2, { show: l.show })" />
    <div class="s-o d-jcl-label d-z2" :class="{ 'd-jcl-in': l.show, 'd-jcl-label--on': i === 2 && held }" :style="at(l.show ? 154 : 174, l.y - 17, 170, 34, { show: l.show })">
      <span>{{ l.text }}</span>
    </div>
  </template>

  <!-- What the close look answers -->
  <div class="s-o d-jcl-answer d-z3" :style="at(335, is('peek') ? 458 : 478, 330, 46, { show: is('peek') })">
    <BedDouble />{{ fr ? 'Derrière : une chambre' : 'Behind it: a bedroom' }}
  </div>

  <!-- The pinch, where it takes hold -->
  <div class="s-o d-jcl-ring d-z3" :class="{ 'd-jcl-ring--got': held }" :style="at(grab[0], grab[1], 0, 0, { show: is('reach') || held })">
    <i /><span />
  </div>

  <Hand class="d-jcl-hand d-z3" :x="left[0]" :y="left[1]" :size="200" :turn="open ? -6 : 0" mirror />
  <Hand class="d-jcl-hand d-jcl-hand--b d-z3" :x="right[0]" :y="right[1]" :size="200" :turn="held ? -10 : open ? 6 : 0" :pinch="held" />
</template>

<script lang="ts">
export const score = {
  beats: ['shut', 'grip', 'roof', 'frame', 'rooms', 'reach', 'pinch', 'look', 'peek', 'drop', 'close'],
  rest: 'rooms',
  pace: 950,
}
</script>

<script setup lang="ts">
import { computed } from 'vue'
import { BedDouble, MoveHorizontal } from '@lucide/vue'
import { at } from '../stage/beats'
import Hand from '../stage/Hand.vue'
import { useScene } from '../stage/scene'

const { is, span, beat, fr } = useScene()

// ---- the isometric drawing: `x` goes down to the right, `y` down to the left, `z` up. The centre of the footprint, at
// height 0, is at (200, 200) of every layer's box.
const A = 240
const B = 160
type P = [number, number, number]
const proj = (s: number, zf = 1) => ([x, y, z]: P): [number, number] => [200 + (x - y - (A - B) / 2) * 0.866, 200 + (x + y - (A + B) / 2) * s - z * zf]
const FLAT = proj(0.36)
const poly = (q: (p: P) => [number, number], pts: P[], close = true) =>
  'M' + pts.map((p) => q(p).map((n) => n.toFixed(1)).join(' ')).join('L') + (close ? 'Z' : '')
/** Paths are also set as CSS, so that they move from one view to the next. */
const d = (path: string) => ({ d: path, style: { d: `path('${path}')` } })

// ---- where each floor is
const open = computed(() => is('roof', 'frame', 'rooms', 'reach', 'pinch', 'look', 'peek', 'drop'))
const held = computed(() => is('pinch', 'look', 'peek'))
const up = computed(() => is('look', 'peek'))
const scale = computed(() => (open.value ? 0.82 : 1.18))
/** Heights on the stage of the bottom of each floor. */
const baseFound = computed(() => (open.value ? 456 : 418))
const baseRooms = computed(() => (span('rooms', 'drop') ? 382 : open.value ? 398 : 394.4))
const baseFrame = computed(() => (span('frame', 'drop') ? 252 : is('roof') ? 296 : 300))
const baseRoof = computed(() => (span('frame', 'drop') ? 124 : is('roof') ? 164 : 290.5))
/** A layer's box, so that its bottom centre lands on `y` of the stage. */
const place = (y: number, k: number) => at(300, y - 160 - 40 * k, 400, 320, { scale: k })

// ---- the rooms, seen from the side, then from higher once they are held
const view = computed(() => (up.value ? { s: 0.6, zf: 0.8, h: 30 } : { s: 0.36, zf: 1, h: span('rooms', 'drop') ? 40 : 80 }))
const roomsStyle = computed(() => {
  if (up.value) return at(300, 312 - 160 - 40 * 1.42, 400, 320, { scale: 1.42, turn: is('peek') ? -2.5 : 0 })
  if (is('pinch')) return place(362, 0.9)
  return place(baseRooms.value, scale.value)
})

const room = computed(() => {
  const { s, zf, h } = view.value
  const q = proj(s, zf)
  const face = (pts: P[]) => poly(q, pts)
  const flat = (x0: number, y0: number, x1: number, y1: number, z = h) => face([[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]])
  const box = (kind: string, x0: number, y0: number, x1: number, y1: number, tall: number): [string, string][] => [
    [`${kind} d-jcl-l`, face([[x0, y1, h], [x1, y1, h], [x1, y1, h + tall], [x0, y1, h + tall]])],
    [`${kind} d-jcl-r`, face([[x1, y0, h], [x1, y1, h], [x1, y1, h + tall], [x1, y0, h + tall]])],
    [kind, flat(x0, y0, x1, y1, h + tall)],
  ]
  // Windows and door, in the share of the wall's height.
  const onFront = (x0: number, x1: number, z0: number, z1: number) => face([[x0, B, h * z0], [x1, B, h * z0], [x1, B, h * z1], [x0, B, h * z1]])
  const onSide = (y0: number, y1: number, z0: number, z1: number) => face([[A, y0, h * z0], [A, y1, h * z0], [A, y1, h * z1], [A, y0, h * z1]])
  const stairs: [string, string][] = [0, 1, 2, 3, 4, 5].flatMap((i) => box('d-jcl-stair', 52 + i * 13, 10, 63 + i * 13, 44, 3 + i * 3))
  // Back to front.
  const solids: [string, string][] = [
    ...stairs,
    ...box('d-jcl-sofa', 14, 52, 30, 128, 18),
    ...box('d-jcl-sofa', 30, 52, 48, 128, 9),
    ...box('d-jcl-part', 146, 9, 154, 46, 18),
    ...box('d-jcl-part', 146, 78, 154, B - 9, 18),
    ...box('d-jcl-table', 80, 82, 118, 120, 11),
    ...box('d-jcl-bed', 178, 14, 230, 64, 9),
    ...box('d-jcl-pillow', 214, 20, 227, 58, 13),
    ...box('d-jcl-part', 154, 76, A - 9, 84, 18),
    ...box('d-jcl-table', 170, 108, 194, 134, 11),
    ...box('d-jcl-counter', 212, 92, A - 11, B - 12, 15),
  ]
  return {
    left: face([[0, B, 0], [A, B, 0], [A, B, h], [0, B, h]]),
    right: face([[A, 0, 0], [A, B, 0], [A, B, h], [A, 0, h]]),
    windows: [onFront(20, 66, 0.3, 0.76), onFront(166, 212, 0.3, 0.76), onSide(20, 62, 0.3, 0.76), onSide(100, 142, 0.3, 0.76)].join(''),
    door: onFront(100, 132, 0, 0.72),
    top: flat(0, 0, A, B),
    floor: flat(9, 9, A - 9, B - 9),
    bedroom: flat(154, 9, A - 9, 76),
    solids,
    that: poly(q, [[A, 0, h], [A, 80, h], [A, 80, 0], [A, 0, 0]]),
    outline: poly(q, [[0, 0, h], [A, 0, h], [A, B, h], [A, B, 0], [0, B, 0], [0, B, h]]),
  }
})
const names = computed(() => {
  const { s, zf, h } = view.value
  const q = proj(s, zf)
  const text = fr.value ? ['Salon', 'Chambre', 'Cuisine'] : ['Lounge', 'Bedroom', 'Kitchen']
  return [q([112, 126, h]), q([196, 46, h + 24]), q([186, 142, h + 2])].map((p, i) => ({ text: text[i]!, at: p }))
})

// ---- the floors that do not change shape
const found = (() => {
  const o = 8
  const t = 20
  const side = (pts: P[]) => poly(FLAT, pts)
  return {
    left: side([[-o, B + o, 0], [A + o, B + o, 0], [A + o, B + o, t], [-o, B + o, t]]),
    right: side([[A + o, -o, 0], [A + o, B + o, 0], [A + o, B + o, t], [A + o, -o, t]]),
    top: side([[-o, -o, t], [A + o, -o, t], [A + o, B + o, t], [-o, B + o, t]]),
    ring: side([[8, 8, t], [A - 8, 8, t], [A - 8, B - 8, t], [8, B - 8, t]]) + poly(FLAT, [[150, 8, t], [150, B - 8, t]], false),
    hatch: [20, 56, 92, 128, 164, 200, 236].map((x) => poly(FLAT, [[x - 16, B + o, 3], [x, B + o, t - 3]], false)).join(''),
    pipe: poly(FLAT, [[40, B - 30, t], [110, B - 30, t], [110, 36, t], [200, 36, t]], false),
  }
})()

const FRAME = (() => {
  const H = 8
  const R = 62
  const seg = (...pts: P[]) => poly(FLAT, pts, false)
  const xs = [4, 82, 160, A - 4]
  return {
    back: seg([0, B, H], [0, 0, H], [A, 0, H]),
    front: seg([0, B, H], [A, B, H], [A, 0, H]),
    trusses: xs.map((x) => seg([x, 0, H], [x, B / 2, H + R], [x, B, H], [x, 0, H])).join('') + seg([4, B / 2, H + R], [A - 4, B / 2, H + R]),
    struts: xs.map((x) => seg([x, B / 2, H + R], [x, B / 2, H]) + seg([x, B / 4, H + R / 2], [x, B / 2, H], [x, (B * 3) / 4, H + R / 2])).join(''),
  }
})()

const ROOF = (() => {
  const o = 14
  const R = 76
  const face = (pts: P[]) => poly(FLAT, pts)
  const line = (...pts: P[]) => poly(FLAT, pts, false)
  // A point of the front slope: `v` from the eave (0) to the ridge (1).
  const on = (x: number, v: number): P => [x, B + o - (B / 2 + o) * v, R * v]
  return {
    back: face([[-o, -o, 0], [A + o, -o, 0], [A + o, B / 2, R], [-o, B / 2, R]]),
    front: face([on(-o, 0), on(A + o, 0), on(A + o, 1), on(-o, 1)]),
    gable: face([[A, 0, 0], [A, B, 0], [A, B / 2, R - 6]]),
    eye: FLAT([A, B / 2, 30]),
    tiles: [0.25, 0.5, 0.75].map((v) => line(on(-o, v), on(A + o, v))).join(''),
    verge: line([A + o, -o, 0], [A + o, B / 2, R], [A + o, B + o, 0]) + line([-o, B / 2, R], [A + o, B / 2, R]),
    chimney: face([[52, 112, 44], [78, 112, 44], [78, 112, 92], [52, 112, 92]]) + face([[52, 92, 92], [78, 92, 92], [78, 112, 92], [52, 112, 92]]),
    chimneySide: face([[78, 92, 50], [78, 112, 40], [78, 112, 92], [78, 92, 92]]),
    smoke: FLAT([65, 102, 104]),
  }
})()

// ---- on the stage
/** A point of a layer's box, once the layer is placed. */
const onStage = (p: [number, number], base: number, k: number): [number, number] => [500 + (p[0] - 200) * k, base + (p[1] - 200) * k]
const askAt = computed<[number, number]>(() => {
  const p = onStage(FLAT([A, 42, 42]), baseRooms.value, 1.18)
  return [p[0] - 20, p[1] - 22]
})

const labels = computed(() => {
  const text = fr.value ? ['Le toit', 'La charpente', 'Les pièces', 'Les fondations'] : ['Roof', 'Frame', 'Rooms', 'Foundations']
  const rows: [number, number, boolean][] = [
    [350, 126, span('roof', 'pinch') || is('drop')],
    [360, 237, span('frame', 'pinch') || is('drop')],
    [360, 360, span('rooms', 'pinch') || is('drop')],
    [354, 442, span('rooms', 'pinch') || is('drop')],
  ]
  return rows.map(([to, y, show], i) => ({ to, y, show, text: text[i]! }))
})

/** Where the pinch takes hold: the right corner of the rooms. */
const grab = computed<[number, number]>(() => (up.value ? (is('peek') ? [748, 300] : [746, 312]) : is('pinch') ? [656, 339] : [642, 361]))

// Hands: a pinch is at (60, 62) of the right hand's box.
const HANDS: Record<string, [number, number, number, number]> = {
  shut: [70, 292, 730, 292],
  grip: [136, 262, 664, 262],
  roof: [100, 224, 700, 224],
  frame: [42, 196, 758, 196],
  rooms: [-14, 176, 814, 176],
  reach: [-14, 186, 582, 299],
  pinch: [-14, 186, 596, 277],
  look: [-14, 222, 686, 250],
  peek: [-14, 214, 688, 238],
  drop: [-14, 190, 704, 236],
  close: [140, 270, 660, 270],
}
const left = computed(() => [HANDS[beat.value]![0], HANDS[beat.value]![1]])
const right = computed(() => [HANDS[beat.value]![2], HANDS[beat.value]![3]])

const tracking = computed(() => span('grip', 'rooms') || is('close'))
const CM: Record<string, number> = { shut: 30, grip: 30, roof: 48, frame: 66, rooms: 84, close: 32 }
/** The line from one index tip to the other (from x, to x, y), then the value above the left hand. */
const line = computed(() => {
  const [lx, y, rx] = HANDS[is('grip', 'roof', 'frame', 'rooms', 'close') ? beat.value : is('shut') ? 'grip' : 'rooms']!
  return [lx + 128, rx + 72, y + 23]
})
const gauge = computed(() => {
  const [x0, , y] = line.value
  return [x0! - 74, y! - 62, CM[beat.value] ?? 84] as const
})
</script>
