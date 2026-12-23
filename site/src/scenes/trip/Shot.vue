<!-- The picture of a shot: flat shapes, the same colours in both themes, as footage would be. -->
<template>
  <svg class="d-ev-shot" viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice">
    <template v-if="kind === 'hill'">
      <rect width="100" height="100" fill="#9fd4f5" />
      <circle cx="70" cy="30" r="13" fill="#ffd45c" />
      <path d="M-5 74C18 42 34 40 56 66c14-18 30-20 50-4v45H-5z" fill="#3f9d6b" />
      <path d="M-5 82c30-16 66-10 110 6v18H-5z" fill="#27704c" />
    </template>
    <template v-else-if="kind === 'sea'">
      <rect width="100" height="100" fill="#ffc98f" />
      <circle cx="30" cy="48" r="14" fill="#ef6a4c" />
      <path d="M0 56h100v44H0z" fill="#2f6fa8" />
      <path d="M62 30l18 34H62z" fill="#fff" />
      <path d="M52 66h36l-8 10H60z" fill="#3a2a35" />
    </template>
    <template v-else>
      <rect width="100" height="100" fill="#2c3350" />
      <path d="M8 100V46h24v54zM38 100V22h26v78zM70 100V58h22v42z" fill="#8a93bd" />
      <path d="M15 54h6v8h-6zM46 32h6v8h-6zM56 50h6v8h-6zM78 68h6v8h-6z" fill="#ffd45c" />
    </template>
  </svg>
</template>

<script setup lang="ts">
defineProps<{ kind: 'hill' | 'sea' | 'city' }>()
</script>
