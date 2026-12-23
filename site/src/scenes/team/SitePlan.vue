<!-- The plan of a flat, 200 × 200, scaled by its parent (250 or 240 units). The same on the phone and at the office,
     with the pointers of those who are not holding the screen. -->
<template>
  <div class="d-pr-plan" :class="{ 'd-pr-plan--held': !office }">
    <svg viewBox="0 0 200 200">
      <rect class="floor" x="8" y="8" width="184" height="184" />
      <!-- Bed, sofa, table, bath. -->
      <path class="thing" d="M22 22h52v66H22zM28 28h40v16H28zM30 154h60v24H30zM146 30h30v44h-30z" />
      <circle class="thing" cx="152" cy="146" r="18" />
      <path class="wall" d="M8 8h184v184H8zM8 108h62M112 8v62M112 100v92M112 100h80" />
      <path class="door" d="M70 108a30 30 0 0 1 30 30M112 70a30 30 0 0 0 30 30" />
      <path class="window" d="M34 8h46M132 192h40M8 130v36" />
      <!-- Under the finger: the wall lights up from that point, both ways. -->
      <path class="picked" :class="{ on: span('press') }" pathLength="1" d="M112 164v-64" />
      <path class="picked" :class="{ on: span('press') }" pathLength="1" d="M112 164v28" />
      <!-- Mina's mark, drawn down the wall as the pointer arrives. -->
      <path class="mark" :class="{ on: span('mark') }" pathLength="1" d="M112 100v92" />
    </svg>
    <i class="s-o s-ping" :class="{ on: is('press', 'there') }" :style="at(112 * k, 164 * k, 0, 0, { show: is('press', 'there') })"><i /><i /></i>
    <Pointer v-if="office" class="d-pr-ptr" name="Théo" color="#1c7355" :x="span('there') ? 112 * k : 78 * k" :y="span('there') ? 164 * k : 134 * k" :show="span('there')" />
    <!-- Held, it is under the finger: beside it there is no room on a phone's screen. -->
    <div class="s-o d-pr-word d-pr-word--theo" :style="at(office ? 124 * k : 82, office ? 122 * k : 230, undefined, undefined, { show: span('there'), scale: span('there') ? 1 : 0.5 })">
      {{ fr ? 'ce mur ?' : 'this wall?' }}
    </div>
    <Pointer class="d-pr-ptr d-pr-ptr--mina" name="Mina" color="#6b41c4" :x="mina[0] * k" :y="mina[1] * k" />
    <div class="s-o d-pr-flag" :style="at(112 * k - 17, 76 * k - 17, 34, 34, { show: is('mark'), scale: is('mark') ? 1 : 0.4 })">!</div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { at } from '../../stage/beats'
import Pointer from '../../stage/Pointer.vue'
import { useScene } from '../../stage/scene'

const props = defineProps<{ office?: boolean }>()
const { is, span, fr } = useScene()
const k = props.office ? 1.25 : 1.2
// Busy in the other rooms, then over to the wall, then to its top while the mark runs down, then aside.
const mina = computed<[number, number]>(() =>
  is('plan') ? [48, 62] : is('press') ? [78, 70] : is('there') ? [68, 128] : is('join') ? [110, 102] : [80, 128],
)
</script>
