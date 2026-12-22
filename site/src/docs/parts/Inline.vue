<template>
  <template v-for="(part, i) in parts" :key="i">
    <code v-if="i % 2" class="s-code">{{ part }}</code>
    <template v-else>{{ part }}</template>
  </template>
</template>

<script setup lang="ts">
import { computed } from 'vue'

/** Text where `backticks` mark code, as in the comments of the sources. */
const props = defineProps<{ text: string }>()
const parts = computed(() => props.text.split('`'))
</script>
