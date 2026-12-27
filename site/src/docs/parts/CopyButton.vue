<template>
  <button
    type="button"
    class="s-btn"
    :class="{ 's-btn--quiet': !label }"
    :aria-label="label ? undefined : done ? t.copied : t.copy"
    :title="label ? undefined : t.copy"
    @click="copy"
  >
    <Check v-if="done" :size="16" aria-hidden="true" />
    <Copy v-else :size="16" aria-hidden="true" />
    <template v-if="label">{{ label }}</template>
    <span class="s-sr" role="status">{{ done ? t.copied : '' }}</span>
  </button>
</template>

<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue'
import { Check, Copy } from '@lucide/vue'
import { t } from '../i18n'

/** `label`: a button with words, for what is copied without being shown. */
const props = defineProps<{ text: string; label?: string }>()
const done = ref(false)
let timer: ReturnType<typeof setTimeout> | undefined

async function copy() {
  try {
    await navigator.clipboard.writeText(props.text)
  } catch {
    // No clipboard API over plain http.
    const area = Object.assign(document.createElement('textarea'), { value: props.text })
    document.body.append(area)
    area.select()
    const ok = document.execCommand('copy')
    area.remove()
    if (!ok) return
  }
  done.value = true
  clearTimeout(timer)
  timer = setTimeout(() => (done.value = false), 1600)
}

onBeforeUnmount(() => clearTimeout(timer))
</script>
