<template>
  <div class="s-pre">
    <pre tabindex="0"><code v-html="html" /></pre>
    <CopyButton :text="code" />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { highlight, type Linker } from '../highlight'
import CopyButton from './CopyButton.vue'

const props = defineProps<{ code: string; link?: Linker }>()
// highlight() escapes everything it returns.
const html = computed(() => highlight(props.code, props.link))
</script>
