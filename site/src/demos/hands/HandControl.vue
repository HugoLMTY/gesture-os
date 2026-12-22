<!-- "Use my hand": the button, its two lines, and nothing of the hands code until it is pressed. -->
<template>
  <div class="hand">
    <button
      type="button"
      class="s-btn hand__button"
      :aria-disabled="state === 'loading'"
      :aria-busy="state === 'loading'"
      @click="toggle"
    >
      <!-- Every label keeps its room, so the button never changes size. -->
      <span v-for="l in labels" :key="l.name" class="hand__layer" :class="{ 'hand__layer--on': l.name === label }" :aria-hidden="l.name !== label">
        <component :is="l.icon" :size="18" aria-hidden="true" />{{ l.text }}
      </span>
    </button>
    <div class="hand__lines">
      <p>{{ t('Your camera is read in this page. No picture leaves it.', 'Votre caméra est lue dans cette page. Aucune image n’en sort.') }}</p>
      <p class="hand__status" role="status">
        <span v-for="(text, key) in statuses" :key="key" class="hand__layer" :class="{ 'hand__layer--on': key === status }" :aria-hidden="key !== status">{{ text }}</span>
      </p>
    </div>
    <Teleport v-if="layer && area" :to="area">
      <component
        :is="layer"
        :gestures="gestures"
        :area="area"
        :raise="raise"
        @live="state = 'on'"
        @seen="seen = $event"
        @error="fail"
        @leave="stop()"
      />
    </Teleport>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, shallowRef, type Component } from 'vue'
import { CameraOff, Hand, LoaderCircle } from '@lucide/vue'
import type { Gestures } from 'gesture-os'
import type { SourceErrorCode } from 'gesture-os/hands'
import { useMastokLocale } from 'mastok'
import type { HandSeen } from './HandLayer.vue'

defineProps<{ gestures: Gestures; area: HTMLElement | undefined; raise: (target: Element) => void }>()

type Problem = 'denied' | 'no-camera' | 'busy' | 'insecure' | 'disconnected' | 'failed'
type State = 'idle' | 'loading' | 'on' | Problem

const locale = useMastokLocale()
const t = (en: string, fr: string) => (locale.value === 'fr' ? fr : en)

const state = ref<State>('idle')
const seen = ref<HandSeen>('none')
const layer = shallowRef<Component>()
let attempt = 0

function stop(next: State = 'idle') {
  attempt++
  layer.value = undefined
  seen.value = 'none'
  state.value = next
}

function fail(code: SourceErrorCode | '') {
  // `insecure` is ruled out before anything is downloaded: from the camera it would be some other refusal.
  stop(code === 'denied' || code === 'no-camera' || code === 'busy' || code === 'disconnected' ? code : 'failed')
}

async function toggle() {
  if (state.value === 'loading') return
  if (state.value === 'on') return stop()
  // Said before anything is downloaded.
  if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) return stop('insecure')
  stop('loading')
  const mine = attempt
  try {
    const module = await import('./HandLayer.vue')
    if (mine === attempt) layer.value = module.default
  } catch (error) {
    console.warn(error)
    if (mine === attempt) stop('failed')
  }
}

const label = computed(() => (state.value === 'loading' ? 'loading' : state.value === 'on' ? 'stop' : 'use'))
const labels = computed(() => [
  { name: 'use', icon: Hand, text: t('Use my hand', 'Avec ma main') },
  { name: 'loading', icon: LoaderCircle, text: t('Loading the hand model…', 'Chargement du modèle de main…') },
  { name: 'stop', icon: CameraOff, text: t('Stop the camera', 'Arrêter la caméra') },
])

const status = computed(() => (state.value === 'on' ? seen.value : state.value))
const statuses = computed<Record<Exclude<State, 'on'> | HandSeen, string>>(() => ({
  idle: t('Pinch to grab a window by its bar, pinch once to press a button.', 'Pincez la barre d’une fenêtre pour la déplacer, un bouton pour l’actionner.'),
  loading: t('Everything comes from this site. Your browser will ask for the camera.', 'Tout vient de ce site. Votre navigateur va demander la caméra.'),
  none: t('Camera on. Show your hand, fingers up.', 'Caméra allumée. Montrez votre main, doigts vers le haut.'),
  seen: t('Hand seen. Pinch thumb and index on a window’s bar, then move.', 'Main vue. Pincez pouce et index sur la barre d’une fenêtre, puis bougez.'),
  pinch: t('Pinching. Open your fingers to let go.', 'Pincement. Ouvrez les doigts pour lâcher.'),
  denied: t('Camera refused. You can allow it in the browser’s settings. The mouse and touch still work.', 'Caméra refusée. Vous pouvez l’autoriser dans le navigateur. La souris et le doigt marchent toujours.'),
  'no-camera': t('No camera found. The mouse and touch still work.', 'Aucune caméra trouvée. La souris et le doigt marchent toujours.'),
  busy: t('Another app is using the camera. Close it, then try again.', 'Une autre application utilise la caméra. Fermez-la, puis réessayez.'),
  insecure: t('The camera needs a secure (https) address. The mouse and touch still work.', 'La caméra demande une adresse sécurisée (https). La souris et le doigt marchent toujours.'),
  disconnected: t('The camera was disconnected. You can try again.', 'La caméra s’est débranchée. Vous pouvez réessayer.'),
  failed: t('Hand tracking could not start here. The mouse and touch still work.', 'Le suivi de la main n’a pas pu démarrer ici. La souris et le doigt marchent toujours.'),
}))
</script>

<style scoped lang="scss">
.hand {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px 16px;
  padding: 12px 16px;
  border-bottom: 1px solid var(--s-line);
  color: var(--foreground);
}
// Layers share one cell: the largest one sizes it.
.hand__button,
.hand__status {
  display: grid;
}
.hand__layer {
  grid-area: 1 / 1;
  visibility: hidden;
  opacity: 0;
  transition: opacity 0.2s, visibility 0.2s;
}
.hand__layer--on {
  visibility: visible;
  opacity: 1;
}
.hand__button {
  min-height: 44px;
  cursor: pointer;

  &[aria-disabled='true'] {
    cursor: progress;
  }
  .hand__layer {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
  }
}
.hand__lines {
  flex: 1 1 260px;
  font-size: 14px;
  line-height: 1.4;

  p {
    margin: 0;
  }
}
.hand__status {
  color: var(--muted-foreground);
}
@media (prefers-reduced-motion: reduce) {
  .hand__layer {
    transition: none;
  }
}
</style>
