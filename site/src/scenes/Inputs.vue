<!-- One gesture, grab, carry, let go, played with five tools. Each tool has its own screen and its own thing to move. The
     tools take turns until someone picks one. -->
<template>
  <div ref="root" class="d-tools5">
    <div class="d-stage d-stage--close" aria-hidden="true">
      <div class="s-stage" :class="{ 's-stage--still': still }">
        <div class="s-o d-foot" :style="at(430, 380, 140, 70, { show: tool === 'mouse' })" />
        <!-- One screen, which takes the shape of the next one. -->
        <div class="s-o d-device" :class="`d-device--${tool}`" :style="at(...SCREEN[tool])">
          <component :is="scene" v-for="(scene, id) in SCENES" :key="id" class="d-layer" :class="{ on: tool === id }" :k="tool === id ? moment : 0" :fr="fr" />
        </div>
        <!-- The gamepad leads two screens at once. -->
        <div class="s-o d-device d-device--wall" :style="at(...WALL, { show: tool === 'pad' })"><WallArt :k="tool === 'pad' ? moment : 0" /></div>

        <Pointer :x="arrow[0]" :y="arrow[1]" :down="moment === 2 || moment === 3" :show="tool === 'mouse'" />
        <Pointer touch :x="finger[0]" :y="finger[1]" :down="moment === 2 || moment === 3" :show="tool === 'finger'" />
        <div class="s-o d-pen" :class="{ round: tool === 'pen' && moment === 2 }" :style="at(pen[0], pen[1], undefined, undefined, { show: tool === 'pen' })">
          <i><svg viewBox="0 0 120 120"><path class="d-pen__body" d="M2 2l9-25L84-96a10 10 0 0 1 15 15L26-9z" transform="translate(0 0)" /><path class="d-pen__tip" d="M2 2l9-25L26-9z" /></svg></i>
        </div>
        <svg class="s-o d-gamepad" viewBox="0 0 200 130" :style="at(400, tool === 'pad' ? 388 : 440, 200, 130, { show: tool === 'pad' })">
          <path class="d-gamepad__body" d="M52 14h96c24 0 38 18 42 44l7 38c5 28-24 38-40 18l-18-22H61l-18 22C27 134-2 124 3 96l7-38c4-26 18-44 42-44z" />
          <path d="M52 38v24M40 50h24" />
          <circle class="d-gamepad__well" cx="76" cy="74" r="13" />
          <circle class="d-gamepad__stick" cx="76" cy="74" r="8" :style="{ transform: `translate(${stick[0]}px, ${stick[1]}px)` }" />
          <circle class="d-gamepad__a" :class="{ on: moment === 2 || moment === 3 }" cx="146" cy="60" r="10" /><circle cx="146" cy="34" r="5" /><circle cx="124" cy="50" r="5" />
        </svg>
        <Hand :x="hand[0]" :y="hand[1]" :pinch="moment === 2 || moment === 3" :size="220" :turn="moment === 1 ? 4 : -4" :show="tool === 'hand'" />
      </div>
    </div>

    <div class="d-choose" role="group" :aria-label="fr ? 'Choisir un outil' : 'Choose a tool'">
      <button v-for="t in TOOLS" :key="t.id" type="button" :aria-pressed="tool === t.id" @click="pick(t.id)">
        <svg viewBox="0 0 48 48" aria-hidden="true"><path :d="t.art" /></svg>{{ tr(t.name) }}
      </button>
    </div>
    <div class="d-says">
      <p v-for="t in TOOLS" :key="t.id" :class="{ on: tool === t.id }" :aria-hidden="tool !== t.id">{{ tr(t.says) }}</p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import { tr } from '../shell/i18n'
import { locale } from '../shell/prefs'
import { at, still, stopped, useBeats } from '../stage/beats'
import Hand from '../stage/Hand.vue'
import Pointer from '../stage/Pointer.vue'
import DesktopArt from './inputs/DesktopArt.vue'
import AlbumArt from './inputs/AlbumArt.vue'
import PlanArt from './inputs/PlanArt.vue'
import GameArt from './inputs/GameArt.vue'
import WallArt from './inputs/WallArt.vue'
import SkyArt from './inputs/SkyArt.vue'

type Tool = 'mouse' | 'finger' | 'pen' | 'pad' | 'hand'
type Point = [number, number]
type Box = [number, number, number, number]

const fr = computed(() => locale.value === 'fr')
const SCENES = { mouse: DesktopArt, finger: AlbumArt, pen: PlanArt, pad: GameArt, hand: SkyArt }
// On a phone the sides of the stage are cut: the two screens of the gamepad are smaller there.
const narrow = matchMedia('(max-width: 700px)')
const small = ref(narrow.matches)
const resized = () => (small.value = narrow.matches)
narrow.addEventListener('change', resized)
onBeforeUnmount(() => narrow.removeEventListener('change', resized))
const WALL = computed<Box>(() => (small.value ? [507, 70, 340, 255] : [512, 16, 466, 350]))
const SCREEN = computed<Record<Tool, Box>>(() => ({
  mouse: [200, 24, 600, 366],
  finger: [385, 14, 230, 470],
  pen: [200, 40, 600, 410],
  pad: small.value ? [153, 70, 340, 255] : [22, 16, 466, 350],
  hand: [150, 24, 700, 450],
}))
const TOOLS: { id: Tool; name: { fr: string; en: string }; says: { fr: string; en: string }; art: string }[] = [
  { id: 'mouse', name: { fr: 'Souris', en: 'Mouse' }, says: { fr: 'Une fenêtre tirée vers le bord prend la moitié de l’écran.', en: 'A window pulled to the edge takes half of the screen.' }, art: 'M24 5a12 12 0 0 1 12 12v14a12 12 0 0 1-24 0V17A12 12 0 0 1 24 5zM24 12v7' },
  { id: 'finger', name: { fr: 'Doigt', en: 'Finger' }, says: { fr: 'Une photo glisse dans l’album des vacances.', en: 'A photo slides into the holiday album.' }, art: 'M19 26V11a4 4 0 0 1 8 0v11l9 2.500a4 4 0 0 1 3 4.500l-1.500 8A8 8 0 0 1 29.500 43H25a8 8 0 0 1-6-2.700L10.500 31a3.500 3.500 0 0 1 5-5L19 29M13 12a10 10 0 0 1 20 0' },
  { id: 'pen', name: { fr: 'Stylet', en: 'Pen' }, says: { fr: 'On entoure le fauteuil, il part près de la fenêtre.', en: 'Circle the armchair, and it moves by the window.' }, art: 'M8 40l3-11L33 7a4 4 0 0 1 6 0l2 2a4 4 0 0 1 0 6L19 37zM29 11l8 8M11 29l8 8' },
  { id: 'pad', name: { fr: 'Manette', en: 'Gamepad' }, says: { fr: 'Un curseur dans le sac, un bonhomme sur le mur du salon : le même joystick mène les deux.', en: 'A cursor in the bag, a little fellow on the living room wall: one stick moves both.' }, art: 'M15 14h18a10 10 0 0 1 10 9l1.500 9a5 5 0 0 1-9 3.500L31 31H17l-4.500 4.500a5 5 0 0 1-9-3.500L5 23a10 10 0 0 1 10-9zM15 19v7M11.500 22.500h7M31 20h.1M35 25h.1' },
  { id: 'hand', name: { fr: 'Main nue', en: 'Bare hand' }, says: { fr: 'Sans rien toucher, une planète retrouve son orbite.', en: 'Without touching a thing, a planet finds its orbit.' }, art: 'M14 27V13a3 3 0 0 1 6 0v9V8a3 3 0 0 1 6 0v14V10a3 3 0 0 1 6 0v13-8a3 3 0 0 1 6 0v15a13 13 0 0 1-24 7L7.500 27.500a3 3 0 0 1 5-3L14 27' },
]

// Four moments a tool: reach, grab, carry, let go.
const MOMENTS = 4
const beats = TOOLS.flatMap((t) => Array.from({ length: MOMENTS }, (_, i) => (i ? `${t.id}:${i + 1}` : t.id)))
const root = ref<HTMLElement>()
const { step, current, hold } = useBeats({ beats, rest: 'hand:3' }, root)
const tool = computed(() => current.value as Tool)
const moment = computed(() => (step.value % MOMENTS) + 1)

function pick(id: Tool) {
  hold(id)
  // From its beginning, or at its best moment when nothing may move.
  step.value = beats.indexOf(stopped.value ? `${id}:3` : id)
}

// Where each tool is, at each moment. The scenes put their things at the same places.
const of = (list: Point[]) => computed<Point>(() => list[moment.value - 1]!)
const arrow = of([[470, 150], [470, 150], [755, 190], [700, 250]])
const finger = of([[450, 150], [450, 150], [500, 408], [540, 340]])
const pen = of([[482, 300], [482, 300], [712, 160], [770, 250]])
const stick = of([[6, 3], [0, 0], [-7, 1], [0, 0]])
const hand = of([[330, 250], [272, 212], [527, 76], [610, 190]])
</script>
