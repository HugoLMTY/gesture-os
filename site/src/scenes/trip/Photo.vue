<!-- A photo as a drawing: flat shapes, the same colours in both themes, as a print would be. -->
<template>
  <svg class="d-ev-photo" viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice">
    <template v-if="kind === 'hill'">
      <rect width="100" height="100" fill="#9fd4f5" />
      <circle cx="70" cy="30" r="13" fill="#ffd45c" />
      <path d="M-5 74C18 42 34 40 56 66c14-18 30-20 50-4v45H-5z" fill="#3f9d6b" />
      <path d="M-5 82c30-16 66-10 110 6v18H-5z" fill="#27704c" />
    </template>
    <template v-else-if="kind === 'portrait'">
      <rect width="100" height="100" fill="#f4b9a6" />
      <path d="M14 104c2-30 18-38 36-38s34 8 36 38z" fill="#4a3a78" />
      <circle cx="50" cy="44" r="19" fill="#b9775a" />
      <path d="M30 44c-3-30 43-34 41-2-8-4-12-10-14-14-6 9-16 14-27 16z" fill="#2b1f2e" />
    </template>
    <template v-else-if="kind === 'sea'">
      <rect width="100" height="100" fill="#ffc98f" />
      <circle cx="30" cy="48" r="14" fill="#ef6a4c" />
      <path d="M0 56h100v44H0z" fill="#2f6fa8" />
      <path d="M62 30l18 34H62z" fill="#fff" />
      <path d="M52 66h36l-8 10H60z" fill="#3a2a35" />
    </template>
    <template v-else-if="kind === 'leaf'">
      <rect width="100" height="100" fill="#efe6d3" />
      <path d="M50 92C10 70 18 22 66 10c22 30 18 68-16 82z" fill="#2fa883" />
      <path d="M50 92C52 62 56 40 65 14M52 66l18-14M50 56L34 44" fill="none" stroke="#efe6d3" stroke-width="4" />
    </template>
    <template v-else-if="kind === 'flower'">
      <rect width="100" height="100" fill="#8b5fe0" />
      <g fill="#fff"><circle cx="50" cy="26" r="17" /><circle cx="73" cy="44" r="17" /><circle cx="64" cy="72" r="17" /><circle cx="36" cy="72" r="17" /><circle cx="27" cy="44" r="17" /></g>
      <circle cx="50" cy="51" r="15" fill="#ffb52e" />
    </template>
    <template v-else>
      <rect width="100" height="100" fill="#2c3350" />
      <path d="M8 100V46h24v54zM38 100V22h26v78zM70 100V58h22v42z" fill="#8a93bd" />
      <path d="M15 54h6v8h-6zM46 32h6v8h-6zM56 50h6v8h-6zM78 68h6v8h-6z" fill="#ffd45c" />
    </template>
  </svg>
</template>

<script setup lang="ts">
defineProps<{ kind: 'hill' | 'portrait' | 'sea' | 'leaf' | 'flower' | 'city' }>()
</script>
