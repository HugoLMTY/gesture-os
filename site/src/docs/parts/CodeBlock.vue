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

/** `plain`: no colours, for what is not code. */
const props = defineProps<{ code: string; link?: Linker; plain?: boolean }>()
// highlight() escapes everything it returns.
const html = computed(() => highlight(props.code, props.link, !props.plain))
</script>
