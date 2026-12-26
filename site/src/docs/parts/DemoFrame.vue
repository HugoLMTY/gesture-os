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
import { LOG_ROW } from '../demos/define'
import { t } from '../i18n'

/**
 * The live example of a file of docs/examples: its stage page in a frame, loaded when the card comes near and removed
 * once it has been far away for a while.
 */
const props = defineProps<{ file: string; variant: 'gos' | 'mastok'; title: string }>()

const info = computed(() => demos[props.file]!)
// A demo that said something without having declared it: its row is kept from then on.
const said = ref(false)
const height = computed(() => {
  const mastok = props.variant === 'mastok'
  const own = (mastok ? info.value.mastokHeight : info.value.height)!
  return own + ((mastok ? info.value.mastokLog : info.value.log) || said.value ? LOG_ROW : 0)
})

const addressWith = (mode: string) =>
  `./stage.html?live=${props.file}&variant=${props.variant}&lang=${locale.value}&theme=${mode}${said.value ? '&log=1' : ''}`
const alone = computed(() => addressWith(theme.value))
// The theme is not watched here: the frame is told, and keeps what was done in it.
const address = ref(addressWith(theme.value))
const loaded = ref(false)
const generation = ref(0)
watch([() => props.file, () => props.variant], () => (said.value = false))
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

function onMessage(event: MessageEvent) {
  if (event.source && event.source === frame.value?.contentWindow && (event.data as { gosLog?: boolean } | null)?.gosLog) said.value = true
}

/** How long a frame stays far out of view before it is removed. */
const UNLOAD_AFTER = 4000
let loading = 0
let leaving = 0
let loader: IntersectionObserver | undefined
let keeper: IntersectionObserver | undefined

function unload() {
  if (!near.value) return
  // Never under the reader's hands: try again later.
  if (document.activeElement === frame.value || box.value?.matches(':hover')) {
    leaving = window.setTimeout(unload, UNLOAD_AFTER)
    return
  }
  near.value = false
  loaded.value = false
  // The theme may have changed since this address was made.
  address.value = addressWith(theme.value)
}

/** Far is more than two viewports away: measured again when the window changes size. */
function watchFar() {
  keeper?.disconnect()
  keeper = new IntersectionObserver(
    (entries) => {
      clearTimeout(leaving)
      if (!entries.at(-1)?.isIntersecting) leaving = window.setTimeout(unload, UNLOAD_AFTER)
    },
    { rootMargin: `${2 * innerHeight}px 0px` },
  )
  keeper.observe(box.value!)
}

onMounted(() => {
  loader = new IntersectionObserver(
    (entries) => {
      // A moment's wait: a card only passed by while the page scrolls to another one loads nothing.
      clearTimeout(loading)
      if (entries.at(-1)?.isIntersecting) loading = window.setTimeout(() => (near.value = true), 150)
    },
    { rootMargin: '240px' },
  )
  loader.observe(box.value!)
  watchFar()
  addEventListener('resize', watchFar)
  addEventListener('message', onMessage)
})
onBeforeUnmount(() => {
  clearTimeout(loading)
  clearTimeout(leaving)
  loader?.disconnect()
  keeper?.disconnect()
  removeEventListener('resize', watchFar)
  removeEventListener('message', onMessage)
})
</script>
