<template>
  <div class="s-wall">
    <Win title="Notes" :style="k === 4 ? at(14, 14, 281, 292) : at(40, 34, 200, 240)"><div class="s-notes"><i v-for="w in [70, 92, 84, 88, 40]" :key="w" class="s-ln" :style="{ width: `${w}%` }" /></div></Win>
    <div class="s-o d-snap" :style="at(305, 14, 281, 292, { show: k === 3 })" />
    <Win hot :title="fr ? 'Ma photo' : 'My photo'" :class="{ 's-lift': k === 2 || k === 3 }" :style="photo"><Photo light="dusk" /></Win>
    <div class="s-o d-dock" :style="at(220, 318, 160, 38)"><i v-for="c in ['blue', 'coral', 'mint', 'violet']" :key="c" :style="{ background: `var(--s-${c})` }" /></div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { at } from '../../stage/beats'
import Win from '../../stage/Win.vue'
import Photo from './Photo.vue'

const props = defineProps<{ k: number; fr: boolean }>()
const photo = computed(() => {
  if (props.k === 4) return at(305, 14, 281, 292)
  if (props.k === 3) return at(455, 152, 230, 170)
  return at(170, 112, 230, 170, { scale: props.k === 2 ? 1.03 : 1 })
})
</script>
