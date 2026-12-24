<template>
  <div class="s-o d-jsh-todo" :style="at(300, 200, 400, 120)">Shop</div>
</template>

<script lang="ts">
export const score = { beats: ['a', 'b'], rest: 'a', pace: 950 }
</script>

<script setup lang="ts">
import { at } from '../stage/beats'
</script>
