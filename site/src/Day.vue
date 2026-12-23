<!-- A day in five moments, and another one behind it: hold an hour long enough and the inventor's day takes its place. -->
<template>
  <section id="day" class="d-day" :class="{ 'd-day--lab g-lines': lab, 'd-day--turn': turning }" tabindex="-1" :aria-label="lab ? (fr ? 'Une journée au labo' : 'A day in the lab') : (fr ? 'Une journée' : 'A day')">
    <DayRail :hours="(lab ? LAB : DAY).map((m) => m.hour)" />
    <article v-for="(m, i) in lab ? LAB : DAY" :key="`${lab}-${i}`" class="d-moment" data-rise-group>
      <div class="d-moment__text" data-rise-group>
        <!-- Always on its node of the rail: only what is under it rises. -->
        <p class="d-hour" data-rise-off>
          <button type="button" class="d-key" :class="{ held: held === i, hint: !lab && i === DAY.length - 1 && !stopped }" :aria-label="m.hour"
            @pointerdown="press(i, $event)" @pointerup="release" @pointerleave="release" @pointercancel="release" @contextmenu.prevent
            @keydown.enter.prevent="!$event.repeat && press(i)" @keydown.space.prevent="!$event.repeat && press(i)" @keyup="release" @blur="release" @click="tap(i, $event)">
            <time>{{ m.hour }}</time><i v-if="!lab" aria-hidden="true">03:47</i>
          </button>
          <span>{{ almost === i ? (fr ? 'Encore un peu…' : 'A little longer…') : tr(m.place) }}</span>
        </p>
        <h2>{{ tr(m.title) }}</h2>
        <p>{{ tr(m.text) }}</p>
        <!-- A group for `v-rise`: the row and the lists each rise like the paragraph, however tall together. -->
        <div v-if="m.people" class="d-people" data-rise-group>
          <div class="d-people__who" role="group" :aria-label="fr ? 'Qui' : 'Who'">
            <button v-for="(p, k) in m.people" :key="p.id" type="button" :aria-pressed="k === (chosen[i] ?? 0)" @click="chosen[i] = k">
              <component :is="ICONS[p.input]" :size="18" aria-hidden="true" />
              <span>{{ tr(p.name) }} <small>{{ tr(p.place) }}</small></span>
            </button>
          </div>
          <!-- Everyone's list in one cell: the block is as tall as the tallest, so a choice moves nothing. -->
          <div class="d-people__does">
            <div v-for="(p, k) in m.people" :key="p.id" :class="{ on: k === (chosen[i] ?? 0) }" :inert="k !== (chosen[i] ?? 0)">
              <p>{{ tr(p.how) }}</p>
              <ul>
                <li v-for="(a, n) in p.actions" :key="n">
                  <button type="button" :class="{ now: k === (chosen[i] ?? 0) && a.on.includes(playing[i]!) }" @click="stages[i]?.go(a.on[0]!)">{{ tr(a.text) }}</button>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </div>
      <Stage :ref="(el) => (stages[i] = el as InstanceType<typeof Stage> | null)" :scene="m.people?.[chosen[i] ?? 0]?.scene ?? m.scene"
        :beats="(m.people?.[chosen[i] ?? 0] ?? m).beats" :rest="(m.people?.[chosen[i] ?? 0] ?? m).rest" :who="m.people?.[chosen[i] ?? 0]?.id"
        :close="m.people?.[chosen[i] ?? 0]?.close ?? m.close" v-bind="stageOf(m)" @beat="playing[i] = $event" />
    </article>
    <p v-if="!lab" class="d-honest">{{ fr
      ? 'Des scènes imaginées pour donner des idées. Les gestes existent déjà dans GestureOS et mastok ; ces applications, elles, restent à inventer.'
      : 'Scenes imagined to give you ideas. The gestures already exist in GestureOS and mastok; these applications are yours to invent.' }}</p>
    <p v-else class="d-honest"><button type="button" class="d-cta d-back" @click="turn(LAB.length - 1, $event.detail === 0)">{{ fr ? 'Je n’ai rien vu' : 'I saw nothing' }}</button></p>
    <span class="s-sr" role="status">{{ lab ? (fr ? 'Vous avez trouvé le labo.' : 'You found the lab.') : '' }}</span>
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, reactive, ref } from 'vue'
import { Gamepad2, Hand, MousePointer2, PenTool, Pointer } from '@lucide/vue'
import { DAY, fetchLab, LAB, type Input, type Moment } from './content'
import DayRail from './DayRail.vue'
import { tr } from './shell/i18n'
import { locale } from './shell/prefs'
import { still, stopped } from './stage/beats'
import Stage from './stage/Stage.vue'

const fr = computed(() => locale.value === 'fr')
const lab = ref(false)
const turning = ref(false)

const ICONS: Record<Input, typeof Hand> = { mouse: MousePointer2, touch: Pointer, pen: PenTool, gamepad: Gamepad2, hand: Hand }
/** What a stage must know of all the people of its moment, whoever is chosen. */
function stageOf({ people, scene, close }: Moment) {
  return {
    layered: people?.some((p) => (p.scene ?? scene) !== scene || !!(p.close ?? close) !== !!close),
    room: people?.some((p) => p.close ?? close),
    ahead: people?.map((p) => p.scene ?? scene),
  }
}

// By moment: who is chosen, the beat its scene is on, and the scene's stage.
const chosen = reactive<number[]>([])
const playing = reactive<string[]>([])
const stages: (InstanceType<typeof Stage> | null)[] = []

/** Long enough not to be found by accident. The key fills in the same time: `.d-key` in lab.scss. */
const HOLD = 800
const held = ref<number>()
const almost = ref<number>()
let timer = 0
let forget = 0
let since = 0

function press(i: number, event?: PointerEvent) {
  if (event && event.button !== 0) return
  release()
  almost.value = undefined
  held.value = i
  since = performance.now()
  fetchLab()
  timer = window.setTimeout(() => {
    held.value = undefined
    void turn(i, !event)
  }, HOLD)
}
/** Let go too early: say that it was the right idea. */
function release() {
  clearTimeout(timer)
  if (held.value === undefined) return
  if (performance.now() - since > 40) {
    almost.value = held.value
    clearTimeout(forget)
    forget = window.setTimeout(() => (almost.value = undefined), 1800)
  }
  held.value = undefined
}
/** A screen reader clicks without pressing: it has no way to hold. */
function tap(i: number, event: MouseEvent) {
  if (event.detail === 0 && performance.now() - since > 1500) void turn(i, true)
}

let end = 0
/** Goes to the other day, and keeps the same moment in front of the visitor. */
async function turn(i: number, focus: boolean) {
  // The hidden day has one more moment.
  const moment = () => {
    const all = document.querySelectorAll('.d-moment')
    return all[Math.min(i, all.length - 1)]!
  }
  const top = moment().getBoundingClientRect().top
  almost.value = undefined
  if (!still.value) {
    turning.value = true
    clearTimeout(end)
    end = window.setTimeout(() => (turning.value = false), 1100)
    // The light covers the page at that point.
    await new Promise((done) => setTimeout(done, 380))
  }
  lab.value = !lab.value
  await nextTick()
  window.scrollBy({ top: moment().getBoundingClientRect().top - top, behavior: 'instant' })
  // Only for a keyboard or a screen reader: the button they were on is gone.
  if (focus) moment().querySelector<HTMLElement>('.d-key')!.focus({ preventScroll: true })
}
onBeforeUnmount(() => [timer, forget, end].forEach((id) => clearTimeout(id)))
</script>
