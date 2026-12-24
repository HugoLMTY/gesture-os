<template>
  <div class="s-o d-jmu-todo" :style="at(300, 200, 400, 120)">Museum</div>
</template>

<script lang="ts">
export const score = { beats: ['a', 'b'], rest: 'a', pace: 950 }
</script>

<script setup lang="ts">
import { at } from '../stage/beats'
</script>
