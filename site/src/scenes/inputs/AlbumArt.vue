<template>
  <div class="d-album">
    <b class="s-o d-album__title" :style="at(16, 22)">Photos</b>
    <Photo light="noon" class="s-o" :style="at(120, 62, 96, 122)" />
    <Photo light="sea" class="s-o" :style="at(14, 196, 96, 122)" />
    <Photo light="dawn" class="s-o" :style="at(120, 196, 96, 122)" />
    <div class="s-o d-folder" :class="{ on: k === 3 }" :style="at(14, 344, 202, 104, { scale: k === 3 ? 1.05 : 1 })">
      <Photo light="sea" /><div><b>{{ fr ? 'Vacances' : 'Holidays' }}</b><span>{{ k === 4 ? 13 : 12 }}</span></div>
    </div>
    <Photo light="dusk" class="s-o d-picked" :class="{ 's-lift': k === 2 || k === 3 }" :style="photo" />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { at } from '../../stage/beats'
import Photo from './Photo.vue'

const props = defineProps<{ k: number; fr: boolean }>()
const photo = computed(() => {
  if (props.k === 4) return at(14, 335, 96, 122, { scale: 0.2, show: false })
  if (props.k === 3) return at(66, 332, 96, 122, { scale: 0.86, turn: -5 })
  return at(14, 62, 96, 122, { scale: props.k === 2 ? 1.1 : 1, turn: props.k === 2 ? -3 : 0 })
})
</script>
