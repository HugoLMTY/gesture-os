<!-- A small landscape, in four lights. -->
<template>
  <svg class="d-photo" :class="`d-photo--${light}`" viewBox="0 0 120 90" preserveAspectRatio="xMidYMid slice">
    <path class="a" d="M0 0h120v90H0z" /><circle class="b" cx="84" cy="30" r="12" /><path class="c" d="M-6 72l34-38 24 26 16-15 60 45H-6z" /><path class="d" d="M-6 74c30-14 50 6 74-2s40-8 60-2v24H-6z" />
  </svg>
</template>

<script setup lang="ts">
defineProps<{ light: 'noon' | 'dusk' | 'sea' | 'dawn' }>()
</script>
