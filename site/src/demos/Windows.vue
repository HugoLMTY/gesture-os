<script setup lang="ts">
import { onBeforeUnmount, onMounted, reactive, ref, useTemplateRef } from 'vue'
import { Flag, Layers, ScrollText } from '@lucide/vue'
import { MFloat, useMastokLocale, vFloatObstacle, vFloatOpener } from 'mastok'
import { createGestures } from 'gesture-os'
import { providePanels } from 'gesture-os/panels/vue'
import HarbourMap from './data/HarbourMap.vue'
import HandControl from './hands/HandControl.vue'
import { log } from './data/log'

const root = ref<HTMLElement>()
// The app owns the controller. Escape only counts while the focus is in this view.
// It also owns the gestures the windows listen to: the mouse, the finger and, on demand, the hand feed the same ones.
const gestures = createGestures()
const panels = providePanels({ gestures, autosave: false, escape: (ev) => root.value!.contains(ev.target as Node) })
onBeforeUnmount(() => gestures.destroy())

const windows = [useTemplateRef('match'), useTemplateRef('logbook'), useTemplateRef('layers')]
function raise(target: Element) {
  windows.find((w) => w.value?.el?.contains(target))?.value?.panel.bringToFront()
}

const locale = useMastokLocale()
const t = (en: string, fr: string) => (locale.value === 'fr' ? fr : en)

const open = reactive({ match: true, log: true, layers: true })
type Name = keyof typeof open
// A closed window stays hidden in the controller: show() brings it back.
function toggle(name: Name) {
  if (!open[name]) panels.get(`scene-${name}`)?.show()
  open[name] = !open[name]
}
const show = reactive({ roads: true, water: true, parks: true, names: true, route: true, teams: true })
const layerNames = () => ({
  roads: t('Roads', 'Routes'), water: t('Water', 'Eau'), parks: t('Parks', 'Parcs'),
  names: t('Place names', 'Noms des lieux'), route: t('Route', 'Parcours'), teams: t('Teams', 'Équipes'),
})

const ready = ref(false)
onMounted(() => {
  // Before the windows mount: a starting layout that suits the room.
  const narrow = root.value!.clientWidth < 700
  panels.define({ id: 'scene-log', initial: { height: 236, collapsed: narrow } })
  if (narrow) panels.define({ id: 'scene-layers', initial: { collapsed: true } })
  ready.value = true
})
</script>

<template>
  <HandControl :gestures="gestures" :area="root" :raise="raise" />
  <div ref="root" class="scene">
    <HarbourMap :show="show" />

    <template v-if="ready">
      <MFloat v-if="open.match" id="scene-match" ref="match" :title="t('Harbour Relay', 'Relais du port')" :subtitle="t('Round 3', 'Manche 3')"
        :icon="Flag" size="md" color="success" :width="356" :default-position="{ anchor: 'top-left', x: 16, y: 16 }" @close="open.match = false">
        <div class="score">
          <div><span class="score__team" style="--tone: var(--chart-4)">{{ t('Kestrels', 'Faucons') }}</span><b>12</b></div>
          <div class="score__clock">18:42<small>{{ t('left', 'restantes') }}</small></div>
          <div><span class="score__team" style="--tone: var(--destructive)">{{ t('Otters', 'Loutres') }}</span><b>9</b></div>
        </div>
        <div class="bar"><span /></div>
        <p class="next">{{ t('Next checkpoint: C, Observatory Hill', 'Prochaine balise : C, butte de l’Observatoire') }}</p>
      </MFloat>

      <MFloat v-if="open.log" id="scene-log" ref="logbook" :title="t('Log', 'Journal')" :subtitle="t('Live', 'Direct')" :icon="ScrollText" scrollable
        :width="300" :default-position="{ anchor: 'bottom-left', x: 16, y: 16 }" @close="open.log = false">
        <ol class="log">
          <li v-for="e in log" :key="e.at"><time>{{ e.at }}</time>{{ locale === 'fr' ? e.fr : e.en }}</li>
        </ol>
      </MFloat>

      <MFloat v-if="open.layers" id="scene-layers" ref="layers" :title="t('Layers', 'Calques')" :icon="Layers" :width="232"
        :default-position="{ anchor: 'top-right', x: 16, y: 16 }" @close="open.layers = false">
        <label v-for="(name, key) in layerNames()" :key="key" class="layer">
          {{ name }}
          <input v-model="show[key]" type="checkbox" role="switch" class="switch" />
        </label>
      </MFloat>
    </template>

    <!-- The app's own buttons. Windows keep clear of them, and they reopen a closed window. -->
    <nav v-float-obstacle class="tools" :aria-label="t('Windows', 'Fenêtres')">
      <button v-float-opener="'scene-match'" type="button" :aria-pressed="open.match" @click="toggle('match')"><Flag :size="16" />{{ t('Match', 'Match') }}</button>
      <button v-float-opener="'scene-log'" type="button" :aria-pressed="open.log" @click="toggle('log')"><ScrollText :size="16" />{{ t('Log', 'Journal') }}</button>
      <button v-float-opener="'scene-layers'" type="button" :aria-pressed="open.layers" @click="toggle('layers')"><Layers :size="16" />{{ t('Layers', 'Calques') }}</button>
    </nav>
  </div>
</template>

<style scoped>
.scene {
  position: relative;
  width: 100%;
  height: var(--demo-h, min(100vh, 560px));
  overflow: hidden;
  isolation: isolate;
  color: var(--foreground);
}
.score { display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; text-align: center; gap: 8px; }
.score b { display: block; font-size: 30px; line-height: 1.15; }
.score__team { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; color: var(--muted-foreground); }
.score__team::before { content: ''; width: 8px; height: 8px; border-radius: 50%; corner-shape: round; background: var(--tone); }
.score__clock { font-size: 18px; font-weight: 600; font-variant-numeric: tabular-nums; }
.score__clock small { display: block; font-size: 11px; font-weight: 400; color: var(--muted-foreground); }
.bar { height: 6px; margin: 10px 0 8px; border-radius: 3px; background: var(--muted); overflow: hidden; }
.bar span { display: block; width: 62%; height: 100%; background: var(--primary); }
.next { margin: 0; font-size: 12px; color: var(--muted-foreground); }
.log { margin: 0; padding: 0; list-style: none; font-size: 13px; }
.log li { display: flex; gap: 10px; padding: 6px 0; border-bottom: 1px solid var(--border); }
.log time { color: var(--muted-foreground); font-variant-numeric: tabular-nums; }
.layer { display: flex; justify-content: space-between; align-items: center; min-height: 32px; font-size: 13px; cursor: pointer; }
.switch {
  appearance: none;
  position: relative;
  width: 34px;
  height: 20px;
  margin: 0;
  border-radius: 10px;
  corner-shape: round;
  background: color-mix(in srgb, var(--foreground) 22%, transparent);
  cursor: pointer;
}
.switch::after { content: ''; position: absolute; top: 2px; left: 2px; width: 16px; height: 16px; border-radius: 50%; corner-shape: round; background: var(--background); transition: translate 0.15s; }
.switch:checked { background: var(--primary); }
.switch:checked::after { translate: 14px 0; background: var(--primary-foreground); }
.tools {
  position: absolute;
  bottom: 16px;
  left: 50%;
  translate: -50% 0;
  display: flex;
  gap: 4px;
  padding: 4px;
  border: 1px solid var(--border);
  border-radius: calc(var(--k-radius, 18px) * 8 / 9);
  background: color-mix(in srgb, var(--card) 70%, transparent);
  backdrop-filter: var(--glass-filter, blur(18px));
  box-shadow: var(--glass-shadow, 0 8px 24px rgb(0 0 0 / 0.2));
}
.tools button {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 36px;
  padding: 0 12px;
  border: 0;
  border-radius: calc(var(--k-radius, 18px) * 2 / 3);
  background: none;
  color: var(--muted-foreground);
  font: inherit;
  font-size: 13px;
  cursor: pointer;
}
.tools button[aria-pressed='true'] { background: var(--accent); color: var(--accent-foreground, var(--foreground)); }
@media (max-width: 520px) {
  .tools button { padding: 0 10px; }
}
</style>
