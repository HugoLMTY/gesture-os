<template>
  <ul class="s-chips">
    <li v-for="item in items" :key="item.module.id + item.symbol.name">
      <a class="s-btn" :href="hrefOf(item.module, item.symbol)">{{ item.symbol.name }}</a>
    </li>
  </ul>
</template>

<script setup lang="ts">
import { hrefOf, type Ref } from '../registry'

defineProps<{ items: Ref[] }>()
</script>
