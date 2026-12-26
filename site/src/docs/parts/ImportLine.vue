<template>
  <div class="s-line">
    <pre tabindex="0"><code v-html="highlight(code)" /></pre>
    <CopyButton :text="code" />
  </div>
</template>

<script setup lang="ts">
import { highlight } from '../highlight'
import CopyButton from './CopyButton.vue'

defineProps<{ code: string }>()
</script>
