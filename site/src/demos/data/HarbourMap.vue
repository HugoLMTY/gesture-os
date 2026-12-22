<script setup lang="ts">
import { useMastokLocale } from 'mastok'
import { avenues, blocks, parks, pins, places, route, streets, teams, water } from './map'

defineProps<{ show: { roads: boolean; water: boolean; parks: boolean; names: boolean; route: boolean; teams: boolean } }>()
const locale = useMastokLocale()
</script>

<template>
  <svg class="map" viewBox="0 0 1440 810" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <rect width="1440" height="810" class="land" />
    <rect v-for="(b, i) in blocks" :key="i" :x="b.x" :y="b.y" :width="b.w" :height="b.h" rx="6" class="block" />
    <g v-show="show.parks"><path v-for="d in parks" :key="d" :d="d" class="park" /></g>
    <g v-show="show.water"><path v-for="d in water" :key="d" :d="d" class="water" /></g>
    <g v-show="show.roads">
      <path v-for="d in streets" :key="d" :d="d" class="casing" stroke-width="11" />
      <path v-for="d in avenues" :key="d" :d="d" class="casing" stroke-width="20" />
      <path v-for="d in streets" :key="d" :d="d" class="road" stroke-width="7" />
      <path v-for="d in avenues" :key="d" :d="d" class="road" stroke-width="15" />
    </g>
    <g v-show="show.route">
      <path :d="route" class="route route--casing" />
      <path :d="route" class="route" />
      <g v-for="p in pins" :key="p.mark" :transform="`translate(${p.x} ${p.y})`">
        <circle r="15" class="pin" />
        <text y="5" class="pin__mark">{{ p.mark }}</text>
      </g>
    </g>
    <g v-show="show.teams">
      <g v-for="t in teams" :key="t.tone" :transform="`translate(${t.x} ${t.y})`" :style="{ color: t.tone }">
        <circle r="18" fill="currentColor" opacity="0.25" />
        <circle r="8" fill="currentColor" class="dot" />
      </g>
    </g>
    <g v-show="show.names">
      <text v-for="p in places" :key="p.en" :x="p.x" :y="p.y" class="name">{{ locale === 'fr' ? p.fr : p.en }}</text>
    </g>
  </svg>
</template>

<style scoped>
.map { position: absolute; inset: 0; width: 100%; height: 100%; }
.land { fill: color-mix(in srgb, var(--muted) 80%, var(--background)); }
.block { fill: color-mix(in srgb, var(--foreground) 5%, var(--background)); }
.park { fill: color-mix(in srgb, var(--chart-3) 26%, var(--background)); }
.water { fill: color-mix(in srgb, var(--ring) 48%, var(--background)); }
.casing, .road, .route { fill: none; stroke-linecap: round; stroke-linejoin: round; }
.casing { stroke: color-mix(in srgb, var(--foreground) 16%, var(--background)); }
.road { stroke: var(--card); }
.route { stroke: var(--primary); stroke-width: 6; }
.route--casing { stroke: var(--primary-foreground); stroke-width: 10; }
.pin { fill: var(--primary); stroke: var(--primary-foreground); stroke-width: 2.5; }
.pin__mark { fill: var(--primary-foreground); font-size: 15px; font-weight: 700; text-anchor: middle; }
.dot { stroke: var(--background); stroke-width: 3; }
.name {
  fill: color-mix(in srgb, var(--foreground) 62%, transparent);
  stroke: var(--background);
  stroke-width: 4;
  paint-order: stroke;
  font-size: 17px;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-anchor: middle;
}
</style>
