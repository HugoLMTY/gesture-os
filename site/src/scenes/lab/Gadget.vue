<!-- The thing being made all day: a lamp that flies, so that it can follow someone around. -->
<template>
  <svg class="d-gadget" :class="{ on: lit, fly }" viewBox="0 0 200 150">
    <path class="d-gadget__beam" d="M82 92L20 330h160L118 92z" />
    <path d="M62 60L30 46M138 60l32-14M30 46v-10M170 46v-10" />
    <ellipse class="rotor" cx="30" cy="34" rx="28" ry="5" /><ellipse class="rotor" cx="170" cy="34" rx="28" ry="5" />
    <rect class="body" x="60" y="44" width="80" height="38" rx="14" /><path d="M74 58h20M74 66h12" /><circle class="eye" cx="118" cy="62" r="8" />
    <path class="bulb" d="M82 82h36l-6 14H88z" />
  </svg>
</template>

<script setup lang="ts">
defineProps<{ lit?: boolean; fly?: boolean }>()
</script>
