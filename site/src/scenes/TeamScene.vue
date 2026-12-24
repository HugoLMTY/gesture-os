<!-- One team board on three screens. The wall shows all of it, the tablet and the phone each their own part. Lin moves a
     card with a finger, Ada points at a spot with the mouse, the others follow, and Ada brings the card back. -->
<template>
  <div v-for="s in screens" :key="s.id" class="s-o d-jtm-dev d-scenery" :class="[`d-jtm-dev--${s.id}`, s.depth]" :style="at(s.x, s.y, s.w, s.h)">
    <header class="d-jtm-head">
      <template v-if="s.id === 'wall'">
        <b class="d-jtm-title">{{ fr ? 'Notre semaine' : 'Our week' }}</b>
        <span class="d-jtm-crew">
          <span v-for="p in PEOPLE" :key="p.id" class="d-jtm-face" :style="{ '--c': p.color }">{{ p.name[0] }}<i /></span>
        </span>
      </template>
      <template v-else>
        <span class="d-jtm-face" :style="{ '--c': s.color }">{{ s.name[0] }}</span>
        <b>{{ s.name }}</b>
        <span class="d-jtm-follows" :class="{ on: following }">{{ fr ? 'suit Ada' : 'follows Ada' }}</span>
      </template>
    </header>

    <div class="d-jtm-view">
      <div class="s-o d-jtm-world" :style="at(-s.view[0] * s.zoom, -s.view[1] * s.zoom, BOARD[0], BOARD[1], { scale: s.zoom })">
        <div v-for="(c, k) in columns" :key="k" class="s-o d-jtm-col" :style="at(6 + k * 168, 6, 162, 300)">
          <b>{{ c.title }}</b><em>{{ c.count }}</em>
        </div>

        <div
          v-for="c in cards" :key="c.id" class="s-o d-jtm-card" :class="{ held: c.held, hot: c.id === 'demo' && spot }" :data-id="c.id"
          :style="[at(c.x, c.y, 150, 46, { turn: c.held ? 4 : 0, scale: c.held ? 1.07 : 1 }), { '--by': c.by }]"
        >
          <i :style="{ background: c.dot }" /><span>{{ c.word }}</span>
          <u v-if="c.id === 'demo'" :class="{ on: liked }"><ThumbsUp /></u>
        </div>

        <!-- On the wall only: where Lin and Sam are looking. -->
        <template v-if="s.id === 'wall'">
          <div v-for="v in frames" :key="v.id" class="s-o d-jtm-frame" :class="`d-jtm-frame--${v.id}`" :style="[at(v.view[0], v.view[1], v.size[0], v.size[1]), { '--c': v.color }]">
            <span><component :is="v.icon" /></span>
          </div>
        </template>

        <i v-for="r in rings" :key="r.id" class="s-o d-jtm-ring" :class="{ on: r.on, loop: r.loop }" :style="[at(r.at[0], r.at[1], 0, 0), { '--c': r.color }]"><b /><b /></i>

        <div v-for="p in cursorsOn(s.id)" :key="p.id" class="s-o d-jtm-cur" :class="[`d-jtm-cur--${p.id}`, { down: p.down }]" :style="at(p.at[0], p.at[1])">
          <div :class="`d-jtm-drift d-jtm-drift--${p.id}`" :style="{ '--c': p.color }">
            <svg viewBox="0 0 20 22"><path d="M2 2l15 7.5-6.6 1.8L7 18z" /></svg>
            <span>{{ p.name }}</span>
          </div>
        </div>

        <div class="s-o d-jtm-say" :style="at(pos.ada[0] + 4, pos.ada[1] - 54, undefined, undefined, { show: spot, scale: spot ? 1 : 0.5 })">
          {{ fr ? 'ici !' : 'here!' }}
        </div>
        <div class="s-o d-jtm-say d-jtm-say--lin" :style="at(pos.lin[0] - 46, pos.lin[1] - 38, undefined, undefined, { show: is('ok'), scale: is('ok') ? 1 : 0.5 })">
          {{ fr ? 'vu !' : 'got it!' }}
        </div>
      </div>

      <!-- Ada points out of this screen: which way to look. -->
      <div v-if="s.id !== 'wall'" class="s-o d-jtm-off" :style="at(s.id === 'lin' ? 184 : 10, s.id === 'lin' ? (is('point') ? 172 : 186) : (is('point') ? 168 : 182), undefined, undefined, { show: is('point') })">
        <ChevronDown :class="s.id" />Ada
      </div>
    </div>

    <!-- The finger on the tablet, the thumb on the phone: over the screen, past its edge. -->
    <div v-if="s.id !== 'wall'" class="s-o d-jtm-hand" :class="[`d-jtm-hand--${s.id}`, { down: s.down }]" :style="[at(s.finger[0], s.finger[1], 0, 0), { '--c': s.color }]">
      <i class="d-jtm-touch" />
      <i class="d-jtm-finger"><b /><u /></i>
    </div>
  </div>

  <!-- Ada's desk, under the wall: the mouse moves with the pointer. -->
  <i class="s-o d-jtm-desk d-z2 d-scenery" :style="at(14, 488, 610, 9)" />
  <div class="s-o d-jtm-place d-z3 d-scenery" :style="at(26, 458)"><Building2 />{{ fr ? 'au bureau' : 'at the office' }}</div>
  <div class="s-o d-jtm-mouse d-z3" :class="{ down: adaDown }" :style="at(290 + pos.ada[0] * 0.4, 444 + pos.ada[1] * 0.06, 38, 58, { turn: -8 })">
    <b /><i />
  </div>
  <div class="s-o d-jtm-place d-jtm-place--home d-z3 d-scenery" :style="at(638, 372, 124)"><House />{{ fr ? 'à la maison' : 'at home' }}</div>
</template>

<script lang="ts">
export const score = {
  beats: ['home', 'press', 'drag', 'drop', 'point', 'follow', 'there', 'ok', 'return', 'grab'],
  rest: 'there',
  pace: 950,
}
</script>

<script setup lang="ts">
import { computed } from 'vue'
import { Building2, ChevronDown, House, Smartphone, Tablet, ThumbsUp } from '@lucide/vue'
import { at } from '../stage/beats'
import { useScene } from '../stage/scene'

const { is, span, beat, fr } = useScene()

type Point = [number, number]
type Id = 'ada' | 'lin' | 'sam'

/** The board, in its own units. Every screen shows a part of it. */
const BOARD: Point = [510, 312]
const PEOPLE = [
  { id: 'ada' as Id, name: 'Ada', color: 'var(--s-coral)' },
  { id: 'lin' as Id, name: 'Lin', color: 'var(--s-blue)' },
  { id: 'sam' as Id, name: 'Sam', color: 'var(--s-mint)' },
]

const spot = computed(() => span('point', 'ok'))
const following = computed(() => span('follow', 'ok'))
const liked = computed(() => span('there', 'ok'))
const done = computed(() => span('drop', 'grab'))
const linHolds = computed(() => span('press', 'drag'))
const adaDown = computed(() => is('grab', 'home'))

// ---- the cards
const SLOT_TODO: Point = [12, 40]
const SLOT_DOING: Point = [180, 40]
const mockup = computed<Point>(() => (is('drag') ? [96, 20] : done.value ? SLOT_DOING : SLOT_TODO))

const columns = computed(() => [
  { title: fr.value ? 'À faire' : 'To do', count: done.value ? 3 : 4 },
  { title: fr.value ? 'En cours' : 'Doing', count: done.value ? 5 : 4 },
  { title: fr.value ? 'Fait' : 'Done', count: 3 },
])

const V = 'var(--s-violet)'
const P = 'var(--primary)'
const G = 'color-mix(in srgb, var(--foreground) 35%, transparent)'
const cards = computed(() => {
  const card = (id: string, [x, y]: Point, en: string, french: string, dot: string) => ({ id, x, y, word: fr.value ? french : en, dot, held: false, by: 'var(--s-blue)' })
  // One column closes the gap the mockup leaves, the other makes room for it.
  const up = done.value ? 54 : 0
  return [
    card('poster', [12, 94 - up], 'Poster', 'Affiche', P),
    card('budget', [12, 148 - up], 'Budget', 'Budget', G),
    card('quote', [12, 202 - up], 'Quote', 'Devis', G),
    card('site', [180, 40 + up], 'Website', 'Site', P),
    card('tests', [180, 94 + up], 'Tests', 'Tests', G),
    card('photos', [180, 148 + up], 'Photos', 'Photos', V),
    card('demo', [180, 248], 'Demo', 'Démo', P),
    card('logo', [348, 40], 'Logo', 'Logo', V),
    card('room', [348, 94], 'Room', 'Salle', P),
    card('tickets', [348, 148], 'Tickets', 'Billets', G),
    { ...card('mockup', mockup.value, 'Mockup', 'Maquette', V), held: linHolds.value || is('grab'), by: is('grab') ? 'var(--s-coral)' : 'var(--s-blue)' },
  ]
})

// ---- where each one points, on the board
type Score = Record<string, Point>
const WHERE: Record<Id, Score> = {
  ada: {
    home: [108, 68], press: [96, 262], drag: [132, 244], drop: [112, 270], point: [282, 262],
    follow: [286, 266], there: [268, 268], ok: [280, 264], return: [306, 152], grab: [278, 66],
  },
  lin: {
    home: [300, 134], press: [144, 68], drag: [228, 48], drop: [312, 68], point: [316, 160],
    follow: [334, 206], there: [332, 202], ok: [334, 206], return: [300, 170], grab: [316, 160],
  },
  sam: {
    home: [436, 140], press: [420, 152], drag: [446, 164], drop: [424, 150], point: [440, 134],
    follow: [328, 246], there: [312, 268], ok: [320, 284], return: [428, 150], grab: [446, 162],
  },
}
const pos = computed(() => ({ ada: WHERE.ada[beat.value]!, lin: WHERE.lin[beat.value]!, sam: WHERE.sam[beat.value]! }))

// ---- what each screen looks at
const linView = computed<Point>(() => (following.value ? [169, 106] : [1, 2]))
const samView = computed<Point>(() => (following.value ? [166, 125] : [334, 8]))

const screens = computed(() => {
  const device = (id: Id, x: number, y: number, w: number, h: number, head: number, view: Point, zoom: number, down: boolean) => {
    const p = PEOPLE.find((q) => q.id === id)!
    const finger: Point = [(pos.value[id][0] - view[0]) * zoom, head + (pos.value[id][1] - view[1]) * zoom]
    return { id, x, y, w, h, view, zoom, finger, down, name: p.name, color: p.color, depth: id === 'lin' ? 'd-z2' : 'd-z3' }
  }
  return [
    { id: 'wall' as const, x: 14, y: 12, w: 610, h: 420, view: [-5.7, 0] as Point, zoom: 1.17, depth: 'd-z1', finger: [0, 0] as Point, down: false, name: '', color: '' },
    device('lin', 646, 10, 340, 248, 38, linView.value, 1.03, linHolds.value),
    device('sam', 770, 272, 196, 244, 38, samView.value, 1.1, is('there')),
  ]
})

const frames = computed(() => [
  { id: 'lin', icon: Tablet, color: 'var(--s-blue)', view: linView.value, size: [330, 204] as Point },
  { id: 'sam', icon: Smartphone, color: 'var(--s-mint)', view: samView.value, size: [178, 187] as Point },
])

// On its own screen a person is a finger: the others see a pointer.
function cursorsOn(screen: string) {
  return PEOPLE.filter((p) => p.id !== screen).map((p) => ({
    ...p,
    at: pos.value[p.id],
    down: (p.id === 'ada' && adaDown.value) || (p.id === 'lin' && linHolds.value) || (p.id === 'sam' && is('there')),
  }))
}

// Rings where something is done: Lin's press and drop, Ada's spot and drop, Sam's tap.
const rings = computed(() => [
  { id: 'press', at: WHERE.lin.press!, color: 'var(--s-blue)', on: is('press'), loop: false },
  { id: 'drop', at: WHERE.lin.drop!, color: 'var(--s-blue)', on: is('drop'), loop: false },
  { id: 'spot', at: WHERE.ada.point!, color: 'var(--s-coral)', on: span('point', 'there'), loop: true },
  { id: 'tap', at: WHERE.sam.there!, color: 'var(--s-mint)', on: is('there'), loop: false },
  { id: 'grab', at: WHERE.ada.grab!, color: 'var(--s-coral)', on: is('grab'), loop: false },
  { id: 'back', at: WHERE.ada.home!, color: 'var(--s-coral)', on: is('home'), loop: false },
])
</script>
