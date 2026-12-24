<!-- 03:47, the lab is empty, one screen is still on. Three sealed files that someone forgot to lock: a bare hand in the
     air stays on a seal to break it, sweeps to the next one, and insists on the third until the signal goes. -->
<template>
  <!-- The screen of the archives, and what it spills on the dark. -->
  <div class="s-o l-leak-spill d-z1" :class="{ alarm }" :style="at(20, -30, 960, 560)" />
  <div class="s-o l-leak-screen d-z2" :class="{ alarm }" :style="at(68, 8, 864, 440)">
    <i class="l-leak-scan" />
  </div>
  <i class="s-o l-leak-lens d-z2" :class="{ on: tracked, alarm }" :style="at(494, 3, 12, 12)" />

  <div class="s-o l-leak-access d-z2" :style="at(146, 22, 318, 40)">
    <b><ShieldAlert aria-hidden="true" />{{ fr ? 'Accès non autorisé' : 'Access not granted' }}</b>
    <span>{{ fr ? 'Regardé quand même' : 'Looked anyway' }}<i /></span>
  </div>
  <div class="s-o l-leak-rec d-z2" :style="at(520, 26, 62, 24, { show: alarm })"><i />REC</div>
  <div class="s-o l-leak-count d-z2" :style="at(596, 22, 180, 34)">
    <span>{{ fr ? 'Dossiers ouverts' : 'Files opened' }}</span>
    <b><span class="l-leak-num"><span :style="{ transform: `translateY(${opened * -25}%)` }"><em v-for="n in 4" :key="n">{{ n - 1 }}</em></span></span> / 3</b>
  </div>
  <div class="s-o l-leak-clock d-z2" :style="at(784, 22, 72, 34)">
    <span class="l-leak-flip" :class="{ late }"><b>03<i>:</i>47</b><b>03<i>:</i>48</b></span>
  </div>

  <!-- The three files. -->
  <div v-for="(f, i) in files" :key="f.name" class="s-o l-leak-file d-z2"
    :class="[`l-leak-file--${i}`, { open: f.open, front: f.rank === 0, typing: f.open && f.rank === 0, lost: is('lost'), refused: i === 2 && is('hold3'), strain: i === 2 && is('insist') }]"
    :style="f.style">
    <div class="l-leak-glitch">
      <div class="l-leak-in">
        <span class="l-leak-tab">{{ f.tab }}</span>
        <div class="l-leak-inside">
          <b class="l-leak-name">{{ f.name }}</b>
          <div class="l-leak-view"><Set :build="f.build" :beat="f.open ? 'open' : 'shut'" picture /></div>
          <p v-if="f.line" class="l-leak-line">{{ f.line }}</p>
          <p v-else class="l-leak-redacted"><i /><i /><i /></p>
        </div>
        <div class="l-leak-cover">
          <span class="l-leak-top">{{ f.top }}</span>
          <i class="l-leak-bar l-leak-bar--name" />
          <i class="l-leak-bar l-leak-bar--line" /><i class="l-leak-bar l-leak-bar--end" />
          <span class="l-leak-foot"><i />{{ fr ? 'Ne sort pas d’ici' : 'Stays in this room' }}</span>
        </div>
        <!-- The tape and its seal, in two halves. -->
        <div class="l-leak-tape l-leak-tape--a"><span>{{ fr ? 'SCELLÉ · SCELLÉ ·' : 'SEALED · SEALED ·' }}</span></div>
        <div class="l-leak-tape l-leak-tape--b"><span>{{ fr ? 'SCELLÉ · SCELLÉ' : 'SEALED · SEALED' }}</span></div>
        <div class="l-leak-seal l-leak-seal--a"><Lock aria-hidden="true" /></div>
        <div class="l-leak-seal l-leak-seal--b"><Lock aria-hidden="true" /></div>
        <div class="l-leak-stamp"><i /><b>{{ f.word }}</b></div>
      </div>
    </div>
  </div>

  <!-- The echo of the hand on the screen: the trail of a sweep, the ring that fills on a seal. -->
  <div class="s-o l-leak-trail d-z2" :class="{ on: is('sweep1') }" :style="at(330, 260, 322, 20, { show: is('sweep1') })"><i /></div>
  <div class="s-o l-leak-trail d-z2" :class="{ on: is('sweep2') }" :style="at(300, 260, 200, 20, { show: is('sweep2') })"><i /></div>
  <div class="s-o l-leak-echo d-z2" :style="at(echo[0], echo[1], 0, 0, { show: tracked })">
    <i class="l-leak-halo" />
    <i class="l-leak-dot" />
    <svg class="l-leak-ring" :class="{ on: is('hold', 'hold3', 'insist'), quick: is('open2') }" viewBox="-50 -50 100 100"><circle r="40" pathLength="100" /></svg>
    <svg class="l-leak-ring l-leak-ring--twice" :class="{ on: is('insist') }" viewBox="-50 -50 100 100"><circle r="46" pathLength="100" /></svg>
  </div>
  <!-- The seal gives: rings leave it. -->
  <i class="s-o s-wave l-leak-wave d-z2" :class="{ on: is('open') }" :style="at(500, 270, 0, 0)" />
  <i class="s-o s-wave l-leak-wave l-leak-wave--late d-z2" :class="{ on: is('open2') }" :style="at(500, 270, 0, 0)" />
  <i class="s-o s-wave l-leak-wave l-leak-wave--bad d-z2" :class="{ on: is('open3') }" :style="at(500, 270, 0, 0)" />

  <!-- Somebody saw. -->
  <div class="s-o l-leak-snow d-z2" :class="{ on: is('lost') }" :style="at(68, 8, 864, 440)">
    <div class="l-leak-snow__in">
      <i /><i /><i />
      <b><WifiOff aria-hidden="true" />{{ fr ? 'Signal perdu' : 'Signal lost' }}</b>
    </div>
  </div>

  <!-- The desk, and what was left on it. -->
  <div class="s-o l-leak-desk d-z3 d-scenery" :style="at(-200, 452, 1400, 110)" />
  <div class="s-o l-leak-keys d-z3 d-scenery" :style="at(374, 464, 232, 46)"><i v-for="n in 36" :key="n" /></div>
  <div class="s-o l-leak-mug d-z3 d-scenery" :style="at(292, 424, 56, 68)">
    <svg viewBox="0 0 56 68">
      <path class="handle" d="M40 22c17-2 17 24-1 22" />
      <path class="cup" d="M3 10h40v44c0 7-5 12-12 12H15c-7 0-12-5-12-12z" />
      <ellipse class="coffee" cx="23" cy="11" rx="20" ry="3.5" />
    </svg>
  </div>
  <div class="s-o l-leak-note d-z3 d-scenery" :style="at(626, 460, 146, 44, { turn: 3 })">{{ fr ? 'Verrouiller' : 'Lock up' }}<br />{{ fr ? 'en partant !' : 'on the way out!' }}</div>

  <!-- The phone on the desk, which wakes up at the third file. -->
  <div class="s-o d-phone l-leak-phone d-z3 d-scenery" :class="{ buzz: is('open3'), lit: alarm }" :style="at(160, 362, 112, 196, { turn: -4 })">
    <div class="l-leak-phone__in">
      <b>{{ late ? '03:48' : '03:47' }}</b>
      <p :class="{ on: alarm }"><MessageSquare aria-hidden="true" />{{ fr ? 'Écran éteint !' : 'Screen off!' }}</p>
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
import { Lock, MessageSquare, ShieldAlert, WifiOff } from '@lucide/vue'
import { at } from '../../stage/beats'
import { useScene } from '../../stage/scene'
import Hand from '../../stage/Hand.vue'
import { benchFile, caseFile, pairFile } from './sets/leak'
import Set from './three/Set.vue'

const { is, span, beat, fr } = useScene()

/** The file in the middle. */
const current = computed(() => (span('sweep2', 'lost') ? 2 : span('sweep1', 'open2') ? 1 : 0))
const opened = computed(() => (span('open3', 'lost') ? 3 : span('open2', 'lost') ? 2 : span('open', 'lost') ? 1 : 0))
const late = computed(() => span('sweep2', 'lost'))
const alarm = computed(() => span('open3', 'lost'))
const tracked = computed(() => !is('lost', 'back'))

// Where the echo is on the screen. The seal of the middle file is at (500, 270).
const SEAL: [number, number] = [500, 270]
const ECHO: Record<string, [number, number]> = {
  sealed: [622, 316], hold: SEAL, open: [706, 236], sweep1: [330, 270], open2: SEAL, sweep2: [300, 270],
  hold3: SEAL, insist: [500, 274], open3: [712, 236], lost: [690, 420], back: [690, 420],
}
const echo = computed(() => ECHO[beat.value]!)
// The hand is in front, a step lower and to the right: it does not hide what it opens.
const hand = computed<[number, number]>(() => [echo.value[0] + 130, echo.value[1] + (is('insist') ? 84 : 96)])
const TURNS: Record<string, number> = { sealed: 8, hold: -4, open: 12, sweep1: -20, open2: -4, sweep2: -20, hold3: -4, insist: -10, open3: 10 }
const turn = computed(() => TURNS[beat.value] ?? 14)

const slot = (rank: number) => {
  const x = 500 + Math.sign(rank) * [0, 312, 470][Math.abs(rank)]!
  return {
    ...at(x - 200, rank ? 80 : 70, 400, 352, { scale: [1, 0.6, 0.5][Math.abs(rank)], turn: rank * 4, show: Math.abs(rank) < 2 }),
    zIndex: 5 - Math.abs(rank),
  }
}
const files = computed(() => {
  const t = (en: string, french: string) => (fr.value ? french : en)
  const soon = t('NOT OUT YET', 'PAS ENCORE SORTI')
  return [
    { name: 'TEARDOWN', build: benchFile, open: span('open', 'lost'), tab: t('FILE 07', 'DOSSIER 07'), top: t('FILE 07 · DO NOT OPEN', 'DOSSIER 07 · NE PAS OUVRIR'), line: t('A 3D workbench for electronics', 'Un établi 3D pour l’électronique'), word: soon },
    { name: 'FOUNDRY', build: caseFile, open: span('open2', 'lost'), tab: t('FILE 08', 'DOSSIER 08'), top: t('FILE 08 · NOR THIS ONE', 'DOSSIER 08 · CELUI-LÀ NON PLUS'), line: t('Draws the case around it', 'Le boîtier se dessine autour'), word: soon },
    { name: 'APERTURE', build: pairFile, open: span('open3', 'lost'), tab: t('FILE 09', 'DOSSIER 09'), top: t('FILE 09 · REALLY, DON’T', 'DOSSIER 09 · VRAIMENT PAS'), line: '', word: t('NO COMMENT', 'SANS COMMENTAIRE') },
  ].map((f, i) => ({ ...f, rank: i - current.value, style: slot(i - current.value) }))
})
</script>
