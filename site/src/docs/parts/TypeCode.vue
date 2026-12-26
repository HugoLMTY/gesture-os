<template>
  <code class="s-type" v-html="html" />
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { highlight } from '../highlight'
import { hrefOf, resolve, type Module } from '../registry'

/** A type on one line, its known names linked. `self` is the page it is drawn on, never linked to. */
const props = defineProps<{ code: string; module: Module; self?: string }>()
const html = computed(() =>
  highlight(
    props.code,
    (name) => {
      const ref = name === props.self ? undefined : resolve(name, props.module)
      return ref && hrefOf(ref.module, ref.symbol)
    },
    false,
  ),
)
</script>
