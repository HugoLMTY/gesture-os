<template>
  <div class="s-o d-tv d-z1 d-scenery" :style="at(230, 26, 540, 330)">
    <div v-for="(r, i) in recipe" :key="i" class="s-o d-recipe" :style="at((i - page) * 560 + 0, 0, 540, 330)">
      <div class="d-recipe__art" :class="`d-recipe__art--${i}`"><svg viewBox="0 0 120 120"><path :d="r.art" /></svg></div>
      <div class="d-recipe__text"><em>{{ i + 1 }} / 3</em><b>{{ r.title }}</b><i v-for="w in [92, 78, 86, 54]" :key="w" class="s-ln" :style="{ width: `${w}%` }" /></div>
    </div>
    <div class="s-o d-timer" :style="at(420, 224, 88, 88, { show: is('timer', 'run'), scale: is('timer', 'run') ? 1 : 0.6 })">
      <svg viewBox="-50 -50 100 100"><circle r="42" /><circle class="d-timer__fill" :class="{ on: is('run') }" r="42" pathLength="100" /></svg><b>12:00</b>
    </div>
  </div>
  <div class="s-o d-counter d-z3 d-scenery" :style="at(-200, 420, 1400, 110)" />
  <svg class="s-o d-still d-z3 d-scenery" viewBox="0 0 200 110" :style="at(60, 330, 200, 110)"><path class="a" d="M20 44h160c0 34-30 58-80 58S20 78 20 44z" /><path class="b" d="M34 44c4-22 34-34 64-30 34 4 62 10 68 30z" /></svg>
  <svg class="s-o d-still d-z3 d-scenery" viewBox="0 0 200 60" :style="at(720, 380, 200, 60)"><path class="b" d="M40 18h120v24H40z" /><path class="a" d="M10 24h30v12H10zM160 24h30v12h-30z" /></svg>
  <Hand class="d-z4" :x="hand[0]" :y="hand[1]" :pinch="is('timer', 'run')" :size="230" :turn="is('flick', 'flick2') ? -14 : 6" />
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { at } from '../stage/beats'
import { useScene } from '../stage/scene'
import Hand from '../stage/Hand.vue'

const { is, span, fr } = useScene()
const page = computed(() => (is('open') ? 0 : is('flick', 'ready') ? 1 : 2))
const recipe = computed(() => [
  { title: fr.value ? 'Mélanger la pâte' : 'Mix the dough', art: 'M18 56h84c0 26-18 42-42 42S18 82 18 56zM74 50l22-34' },
  { title: fr.value ? 'Étaler, garnir' : 'Roll and fill', art: 'M60 18a42 42 0 1 1 0 84 42 42 0 0 1 0-84zM44 48h.1M70 42h.1M78 68h.1M52 76h.1M60 58h.1' },
  { title: fr.value ? 'Au four' : 'Into the oven', art: 'M18 20h84v80H18zM18 40h84M30 54h60v34H30zM32 30h.1M46 30h.1M88 30h.1' },
])
const hand = computed<[number, number]>(() => {
  if (is('open')) return [730, 170]
  if (is('flick')) return [430, 190]
  if (is('ready')) return [730, 180]
  if (is('flick2')) return [430, 180]
  return span('timer') ? [650, 230] : [730, 170]
})
</script>
