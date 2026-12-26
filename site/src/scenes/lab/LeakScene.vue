<!-- 03:47, the lab is empty, one screen is still on. Three sealed files that someone forgot to lock: a bare hand in the
     air stays on a seal to break it, sweeps to the next one, and insists on the third until the signal goes. -->
<template>
  <!-- The screen of the archives, and what it spills on the dark. -->
  <div class="s-o l-leak-spill d-z1" :style="at(0, -30, 1000, 580)" />
  <div class="s-o l-leak-screen d-z2" :style="at(40, 18, 920, 484)">
    <i class="l-leak-scan" />
  </div>
  <i class="s-o l-leak-lens d-z2" :class="{ on: tracked }" :style="at(494, 13, 12, 12)" />

  <!-- The three files. -->
  <div v-for="(f, i) in files" :key="f.name" class="s-o l-leak-file d-z2"
    :class="[`l-leak-file--${i}`, { open: f.open, front: f.rank === 0, typing: f.open && f.rank === 0, lost: is('lost'), refused: i === 2 && is('hold3'), strain: i === 2 && is('insist') }]"
    :style="f.style">
    <div class="l-leak-glitch">
      <div class="l-leak-in">
        <i class="l-leak-tab" />
        <div class="l-leak-inside">
          <b class="l-leak-name">{{ f.name }}</b>
          <div class="l-leak-view"><Set :build="f.build" :beat="f.open ? 'open' : 'shut'" picture /></div>
        </div>
        <div class="l-leak-cover" />
        <!-- The tape and its seal, in two halves. -->
        <div class="l-leak-tape l-leak-tape--a"><span>{{ fr ? 'SCELLÉ · SCELLÉ ·' : 'SEALED · SEALED ·' }}</span></div>
        <div class="l-leak-tape l-leak-tape--b"><span>{{ fr ? 'SCELLÉ · SCELLÉ' : 'SEALED · SEALED' }}</span></div>
        <div class="l-leak-seal l-leak-seal--a"><Lock aria-hidden="true" /></div>
        <div class="l-leak-seal l-leak-seal--b"><Lock aria-hidden="true" /></div>
        <div class="l-leak-stamp"><i /><b>{{ fr ? 'PAS ENCORE SORTI' : 'NOT OUT YET' }}</b></div>
      </div>
    </div>
  </div>

  <!-- The echo of the hand on the screen: the trail of a sweep, the ring that fills on a seal. -->
  <div class="s-o l-leak-trail d-z2" :class="{ on: is('sweep1') }" :style="at(330, 287, 310, 20, { show: is('sweep1') })"><i /></div>
  <div class="s-o l-leak-trail d-z2" :class="{ on: is('sweep2') }" :style="at(300, 287, 200, 20, { show: is('sweep2') })"><i /></div>
  <div class="s-o l-leak-echo d-z2" :style="at(echo[0], echo[1], 0, 0, { show: tracked })">
    <i class="l-leak-halo" />
    <i class="l-leak-dot" />
    <svg class="l-leak-ring" :class="{ on: is('hold', 'hold3', 'insist'), quick: is('open2') }" viewBox="-50 -50 100 100"><circle r="40" pathLength="100" /></svg>
    <svg class="l-leak-ring l-leak-ring--twice" :class="{ on: is('insist') }" viewBox="-50 -50 100 100"><circle r="46" pathLength="100" /></svg>
  </div>
  <!-- The seal gives: rings leave it. -->
  <i class="s-o s-wave l-leak-wave d-z2" :class="{ on: is('open') }" :style="at(500, 297, 0, 0)" />
  <i class="s-o s-wave l-leak-wave l-leak-wave--late d-z2" :class="{ on: is('open2') }" :style="at(500, 297, 0, 0)" />
  <i class="s-o s-wave l-leak-wave l-leak-wave--bad d-z2" :class="{ on: is('open3') }" :style="at(500, 297, 0, 0)" />

  <!-- Somebody saw. -->
  <div class="s-o l-leak-snow d-z2" :class="{ on: is('lost') }" :style="at(40, 18, 920, 484)">
    <div class="l-leak-snow__in">
      <i /><i /><i />
      <b><WifiOff aria-hidden="true" />{{ fr ? 'Signal perdu' : 'Signal lost' }}</b>
    </div>
  </div>

  <!-- A bare hand in the air, seen by the camera. -->
  <Hand class="d-z4" :x="hand[0]" :y="hand[1]" :size="180" :turn="turn" :show="tracked" />
  <svg class="s-o l-leak-speed d-z4" :class="{ on: is('sweep1', 'sweep2') }" viewBox="0 0 80 90" :style="at(hand[0] + 160, hand[1] + 20, 80, 90, { show: is('sweep1', 'sweep2') })">
    <path d="M8 16h56M20 44h52M6 72h44" />
  </svg>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { Lock, WifiOff } from '@lucide/vue'
import { at } from '../../stage/beats'
import { useScene } from '../../stage/scene'
import Hand from '../../stage/Hand.vue'
import { benchFile, caseFile, pairFile } from './sets/leak'
import Set from './three/Set.vue'

const { is, span, beat, fr } = useScene()

/** The file in the middle. */
const current = computed(() => (span('sweep2', 'lost') ? 2 : span('sweep1', 'read2') ? 1 : 0))
const tracked = computed(() => !is('lost'))

// Where the echo is on the screen. The seal of the middle file is at (500, 297).
const SEAL: [number, number] = [500, 297]
const ECHO: Record<string, [number, number]> = {
  hold: SEAL, open: SEAL, read: [640, 290], sweep1: [330, 297], open2: SEAL, read2: [640, 290], sweep2: [300, 297],
  hold3: SEAL, insist: [500, 301], open3: [640, 290], lost: [660, 400],
}
const echo = computed(() => ECHO[beat.value]!)
// The hand is in front, a step lower and to the right: it does not hide what it opens. Drawn in once it has let go, so
// a phone, which only shows the middle of the scene, keeps it.
const hand = computed<[number, number]>(() => [echo.value[0] + (is('read', 'read2', 'open3') ? 70 : 130), echo.value[1] + (is('insist') ? 54 : 66)])
const TURNS: Record<string, number> = { hold: -4, open: -4, read: 12, sweep1: -20, open2: -4, read2: 12, sweep2: -20, hold3: -4, insist: -10, open3: 10 }
const turn = computed(() => TURNS[beat.value] ?? 14)

const slot = (rank: number) => {
  const x = 500 + Math.sign(rank) * [0, 336, 500][Math.abs(rank)]!
  return {
    ...at(x - 200, rank ? 100 : 89, 400, 352, { scale: [1.2, 0.64, 0.55][Math.abs(rank)], turn: rank * 4, show: Math.abs(rank) < 2 }),
    zIndex: 5 - Math.abs(rank),
  }
}
const files = computed(() =>
  [
    { name: 'TEARDOWN', build: benchFile, open: span('open', 'lost') },
    { name: 'FOUNDRY', build: caseFile, open: span('open2', 'lost') },
    { name: 'APERTURE', build: pairFile, open: span('open3', 'lost') },
  ].map((f, i) => ({ ...f, rank: i - current.value, style: slot(i - current.value) })),
)
</script>
