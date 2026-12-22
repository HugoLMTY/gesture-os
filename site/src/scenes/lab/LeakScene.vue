<!-- Teardown, before its time: a real project, shown here as a file someone forgot to lock. -->
<template>
  <div class="s-o d-file" :class="{ cut: is('cut') }" :style="at(170, 20, 660, 450)">
    <svg class="s-o d-holo d-file__peek" :class="{ clear: is('peek') }" viewBox="0 0 660 270" :style="at(0, 170, 660, 270)">
      <rect class="skin" x="150" y="80" width="360" height="150" rx="12" /><path class="holes" v-for="y in [98, 112, 140, 154, 168, 196, 210]" :key="y" :d="`M170 ${y}h322`" />
      <rect class="chip" x="190" y="124" width="120" height="58" rx="6" /><rect x="222" y="138" width="34" height="30" rx="3" /><rect class="chip" x="400" y="112" width="74" height="74" rx="8" /><circle cx="437" cy="149" r="20" />
      <path class="wire a" d="M300 124C310 40 420 40 430 112" /><path class="wire b" d="M280 124C280 10 450 10 456 112" /><path class="wire c" d="M250 182c10 70 170 70 180 4" />
    </svg>
    <p class="s-o d-file__top" :style="at(34, 26)">{{ fr ? 'DOSSIER 07 · NE PAS OUVRIR' : 'FILE 07 · DO NOT OPEN' }}</p>
    <b class="s-o d-file__name" :style="at(34, 58)">TEARDOWN</b>
    <p class="s-o d-file__line" :style="at(34, 136)">{{ fr ? 'Un établi 3D pour l’électronique' : 'A 3D workbench for electronics' }}</p>
    <i class="s-o d-bar" :style="at(open ? 640 : 30, 60, open ? 0 : 420, 64)" /><i class="s-o d-bar" :style="at(peek ? 640 : 30, 136, peek ? 0 : 330, 26)" />
    <div class="s-o d-stamp" :style="at(436, 140, 200, 54, { show: is('peek', 'cut'), turn: 8, scale: is('peek', 'cut') ? 1 : 1.6 })">{{ fr ? 'PAS ENCORE SORTI' : 'NOT OUT YET' }}</div>
    <div class="s-o d-static" :style="at(0, 0, 660, 450, { show: is('cut') })"><b>{{ fr ? 'Signal perdu' : 'Signal lost' }}</b></div>
  </div>
  <Hand :x="is('sealed') ? 200 : is('sweep') ? 700 : is('name') ? 230 : 740" :y="is('sealed', 'sweep') ? 100 : 190" :size="210" :turn="is('sweep', 'peek') ? 12 : -6" :show="!is('cut')" />
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { at } from '../../stage/beats'
import { useScene } from '../../stage/scene'
import Hand from '../../stage/Hand.vue'

const { is, span, fr } = useScene()
const open = computed(() => span('sweep'))
const peek = computed(() => span('peek'))
</script>
