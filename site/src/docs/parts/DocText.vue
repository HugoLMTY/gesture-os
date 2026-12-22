<template>
  <template v-for="(block, i) in all" :key="i">
    <pre v-if="block.kind === 'code'" class="s-docpre" tabindex="0"><code v-html="highlight(block.lines.join('\n'))" /></pre>
    <component :is="block.ordered ? 'ol' : 'ul'" v-else-if="block.kind === 'list'" class="s-doclist">
      <li v-for="(line, j) in block.lines" :key="j"><Inline :text="line" /></li>
    </component>
    <p v-else class="s-doctext"><Inline :text="block.lines.join(' ')" /></p>
  </template>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { highlight } from '../highlight'
import { blocks } from '../text'
import Inline from './Inline.vue'

/** `skip`: how many leading blocks the page already shows as its lead. */
const props = defineProps<{ text: string; skip?: number }>()
const all = computed(() => blocks(props.text).slice(props.skip ?? 0))
</script>
