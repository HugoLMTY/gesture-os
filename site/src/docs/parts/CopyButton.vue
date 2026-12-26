<template>
  <button type="button" class="s-btn s-btn--quiet" :aria-label="done ? t.copied : t.copy" :title="t.copy" @click="copy">
    <Check v-if="done" :size="16" aria-hidden="true" />
    <Copy v-else :size="16" aria-hidden="true" />
    <span class="s-sr" role="status">{{ done ? t.copied : '' }}</span>
  </button>
</template>

<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue'
import { Check, Copy } from '@lucide/vue'
import { t } from '../i18n'

const props = defineProps<{ text: string }>()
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
