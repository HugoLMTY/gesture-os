<script setup lang="ts">
import { providePages } from 'gesture-os/pages/vue'
import { MPages, MPagesNav } from 'mastok/pages'

providePages({ pages: [{ id: 'a', name: 'First' }, { id: 'b', name: 'Second' }, { id: 'c', name: 'Third' }] })
</script>

<template>
  <div style="display: grid; grid-template-rows: 1fr auto; justify-items: center; height: 400px">
    <!-- a track going down, dragged by its titles only -->
    <MPages axis="y" :pager="{ grab: '.grab', noGrab: '.map' }">
      <template #default="{ page }">
        <h2 class="grab">{{ page.name }}</h2>
        <div class="map">A map keeps its own drags</div>
      </template>
    </MPages>
    <MPagesNav />
  </div>
</template>
