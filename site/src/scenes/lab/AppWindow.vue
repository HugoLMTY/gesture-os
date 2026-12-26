<!-- A window of Teardown or Foundry, in a few strokes: their bar, their dock, and the view between the two. -->
<template>
  <div class="l-app">
    <slot />
    <div class="l-bar">
      <b class="l-chip l-logo"><component :is="foundry ? Package : Cpu" /></b>
      <template v-if="foundry">
        <span class="l-chip l-tabs"><b v-for="(t, i) in SHAPES" :key="t[1]" :class="{ on: !i }">{{ t[fr ? 0 : 1] }}</b></span>
        <span v-if="!small" class="l-chip"><Download />{{ fr ? 'Exporter' : 'Export' }}</span>
      </template>
      <template v-else>
        <span v-if="!small" class="l-chip"><FlaskConical />{{ project }}<ChevronDown /></span>
        <span class="l-chip l-tabs"><b v-for="(icon, i) in VIEWS" :key="i" :class="{ on: i === view }"><component :is="icon" /></b></span>
        <i /><span v-if="!small" class="l-chip"><Share2 />{{ fr ? 'Partager' : 'Share' }}</span>
      </template>
    </div>
    <svg v-if="!small" class="l-axes" viewBox="-30 -30 60 60"><path d="M0 0L20 6" stroke="#ff3b5c" /><path d="M0 0L-16 9" stroke="#7ddb1e" /><path d="M0 0V-20" stroke="#3d8bff" /><circle cx="20" cy="6" r="6" fill="#ff3b5c" /><circle cx="-16" cy="9" r="6" fill="#7ddb1e" /><circle cy="-20" r="6" fill="#3d8bff" /></svg>
    <div v-if="dock.length" class="l-dock"><span v-for="d in dock" :key="d" :class="{ on: d === active }"><component :is="DOCK[d]![0]" />{{ DOCK[d]![fr ? 1 : 2] }}</span></div>
  </div>
</template>

<script setup lang="ts">
import type { Component } from 'vue'
import { Box, Cable, ChevronDown, CircuitBoard, Cpu, Download, Eye, Expand, FlaskConical, Focus, Layers, LayoutGrid, MousePointer2, Package, PackageOpen, ScanEye, Scissors, Share2, Tag, WandSparkles, Workflow } from '@lucide/vue'
import { useScene } from '../../stage/scene'

withDefaults(defineProps<{ foundry?: boolean; project?: string; view?: number; dock?: string[]; active?: string; small?: boolean }>(), { project: '', view: 0, dock: () => [], active: '' })
const { fr } = useScene()
const VIEWS: Component[] = [Workflow, CircuitBoard, Box, Package]
const SHAPES = [['Coque épousée', 'Fitted shell'], ['Boîte vissée', 'Screwed box'], ['Mallette', 'Hard case']] as const
const DOCK: Record<string, [Component, string, string]> = {
  views: [Eye, 'Vues', 'Views'],
  apart: [Expand, 'Éclaté', 'Exploded'],
  holders: [Layers, 'Supports', 'Holders'],
  xray: [ScanEye, 'Rayons X', 'X-ray'],
  wires: [Cable, 'Fils', 'Wires'],
  pick: [MousePointer2, 'Choisir', 'Select'],
  auto: [WandSparkles, 'Câbler auto', 'Auto-wire'],
  pins: [Tag, 'Broches', 'Pins'],
  centre: [Focus, 'Centrer', 'Centre'],
  cut: [Scissors, 'Coupe', 'Section'],
  open: [PackageOpen, 'Ouvrir', 'Open'],
  plates: [LayoutGrid, 'Plateaux', 'Plates'],
}
</script>
