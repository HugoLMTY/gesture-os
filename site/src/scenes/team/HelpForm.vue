<!-- The customer's form, 286 × 496 units, with what the two sides share of it: Jade's pointer, the ring around the
     field, the word, the tap. Drawn twice, on the phone and small on Jade's screen, so that both move as one. -->
<template>
  <div class="d-pr-form">
    <header><b>{{ fr ? 'Mon dossier' : 'My file' }}</b><i class="s-ln" /></header>
    <div v-for="(f, k) in fields" :key="k" class="s-o d-pr-field" :class="{ 'd-pr-field--empty': !f.value }" :style="at(18, 82 + k * 94, 250, 80)">
      <label>{{ f.label }}</label>
      <p>
        <!-- The missing number is wiped in from the left, as it is typed. -->
        <span :class="{ 'd-pr-typed': k === 1, on: k === 1 && filled }">{{ f.value || f.typed }}</span>
        <svg class="d-pr-tick" :class="{ on: !!f.value }" viewBox="0 0 24 24"><path d="M5 13l5 5 9-11" /></svg>
      </p>
    </div>
    <div class="s-o d-pr-send" :class="{ on: filled }" :style="at(18, 378, 250, 58)">{{ fr ? 'Envoyer' : 'Send' }}</div>
    <i class="s-o d-pr-ring" :style="at(10, 198, 266, 66, { show: pointing, scale: pointing ? 1 : 1.3 })" />
    <i class="s-o d-pr-tap" :class="{ on: is('tap') }" :style="at(170, 236, 0, 0)" />
    <Pointer class="d-pr-ptr" name="Jade" color="#b8442a" :x="ptr[0]" :y="ptr[1]" :show="!is('stuck')" />
    <div class="s-o d-pr-word" :style="at(196, 164, undefined, undefined, { show: said, scale: said ? 1 : 0.5 })">{{ fr ? 'ici' : 'here' }}</div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { at } from '../../stage/beats'
import Pointer from '../../stage/Pointer.vue'
import { useScene } from '../../stage/scene'

const { is, span, fr } = useScene()
const filled = computed(() => span('tap'))
const pointing = computed(() => is('find', 'word', 'tap'))
const said = computed(() => is('word', 'tap'))
const fields = computed(() => [
  { label: fr.value ? 'Nom' : 'Name', value: 'Noa Martin' },
  { label: fr.value ? 'N° de contrat' : 'Contract no.', value: filled.value ? '48-2210' : '', typed: '48-2210' },
  { label: fr.value ? 'Date' : 'Date', value: fr.value ? '12/03' : '03/12' },
])
// To the field, then out of the way, beside the first label. It fades there and comes back from there: no long way back.
const ptr = computed<[number, number]>(() => (is('stuck', 'done') ? [200, 42] : [196, 238]))
</script>
