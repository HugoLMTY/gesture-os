<template>
  <div class="s-live">
    <div ref="box" class="s-live__box" :style="{ height: `${height}px` }">
      <!-- A new frame for a new address or a Reset: changing `src` in place would add a history entry. -->
      <iframe
        v-if="near"
        ref="frame"
        :key="`${address} ${generation}`"
        :src="address"
        :title="`${t.liveExample}: ${title}`"
        :class="{ 'is-loaded': loaded }"
        @load="onLoad"
      />
    </div>
    <div class="s-live__tools">
      <slot name="tools" />
      <button type="button" class="s-btn s-btn--quiet" @click="reset">
        <RotateCcw :size="16" aria-hidden="true" />
        {{ t.reset }}
      </button>
      <a class="s-btn s-btn--quiet" :href="alone" target="_blank" rel="noopener">
        {{ t.openAlone }}
        <ExternalLink :size="15" aria-hidden="true" />
      </a>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { ExternalLink, RotateCcw } from '@lucide/vue'
import { demos } from 'virtual:gos-demos'
import { locale, theme } from '../../shell/prefs'
import { t } from '../i18n'

/** The live example of a file of docs/examples: its stage page in a frame, loaded when the card comes near. */
const props = defineProps<{ file: string; variant: 'gos' | 'mastok'; title: string }>()

const info = computed(() => demos[props.file]!)
const height = computed(() => (props.variant === 'mastok' ? (info.value.mastokHeight ?? info.value.height) : info.value.height))

const addressWith = (mode: string) => `./stage.html?live=${props.file}&variant=${props.variant}&lang=${locale.value}&theme=${mode}`
const alone = computed(() => addressWith(theme.value))
// The theme is not watched here: the frame is told, and keeps what was done in it.
const address = ref(addressWith(theme.value))
const loaded = ref(false)
const generation = ref(0)
watch([() => props.file, () => props.variant, locale], () => (address.value = addressWith(theme.value)))
watch([address, generation], () => (loaded.value = false))

const frame = ref<HTMLIFrameElement>()
const tell = () => frame.value?.contentWindow?.postMessage({ gosTheme: theme.value }, location.origin)
watch(theme, tell)
function onLoad() {
  loaded.value = true
  tell()
}

/** What the example saved goes with it (the stage keeps it under this prefix). */
function reset() {
  try {
    const prefix = `gos-demo:${props.file}:${props.variant}:`
    for (const key of Object.keys(localStorage)) if (key.startsWith(prefix)) localStorage.removeItem(key)
  } catch {
    /* nothing was saved */
  }
  address.value = addressWith(theme.value)
  generation.value++
}

const box = ref<HTMLElement>()
const near = ref(false)
let observer: IntersectionObserver | undefined
let waiting = 0
onMounted(() => {
  observer = new IntersectionObserver(
    (entries) => {
      // A moment's wait: a card only passed by while the page scrolls to another one loads nothing.
      clearTimeout(waiting)
      if (!entries.at(-1)?.isIntersecting) return
      waiting = window.setTimeout(() => {
        near.value = true
        observer!.disconnect()
      }, 150)
    },
    { rootMargin: '240px' },
  )
  observer.observe(box.value!)
})
onBeforeUnmount(() => {
  clearTimeout(waiting)
  observer?.disconnect()
})
</script>
