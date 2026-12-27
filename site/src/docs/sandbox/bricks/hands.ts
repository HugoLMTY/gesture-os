import site from '../../../../package.json' with { type: 'json' }
import type { Brick, Context, Contribution } from '../contract.ts'

const TARGETS = ['Lamp', 'Music', 'Kettle']
const HINT = 'Start the camera and pinch over a switch, or click it.'
const NO_MODEL = 'Hand tracking could not load: add the model and the WASM files (see the README).'

/** With the Commands card, one `hands` serves both: it lives in a module of its own. */
const shared = (context: Context) => context.has('commands')

const tracker = `import { createHands } from 'gesture-os/hands'

// One instance: the Hands card feeds it the camera, the Commands card binds its gestures.
export const hands = createHands()
// \`wall\` reads the pinch and the held thumbs-up and V; no fist drag, nothing here follows it.
hands.use('wall', { roles: ['hand'], context: { fist: false } })`

const create = `const hands = createHands()
// \`wall\` reads the pinch; no fist drag, nothing here follows it.
hands.use('wall', { roles: ['hand'], context: { fist: false } })`

const WORDS = `const WORDS = {
  off: 'Camera off.',
  loading: 'Starting…',
  connecting: 'Starting…',
  live: 'Camera on: show a hand, then pinch over a switch.',
}
// The codes of a source in error. \`insecure\`: browsers give the camera to https and localhost only.
const PROBLEMS: Partial<Record<SourceErrorCode, string>> = {
  denied: 'Camera refused: allow it in the browser settings.',
  'no-camera': 'No camera on this device.',
  insecure: 'The camera needs https or localhost.',
  busy: 'Another app is using the camera.',
}`

const start = (stillRunning: string) => `async function startCamera() {
  await camera.start()
  if (camera.status === 'off' || camera.status === 'error') return
  // The model and the WASM load at the first picture, where a failure is silent: asked for here to say it.
  try {
    await detector.ready()
  } catch {
    if (${stillRunning}) return
    camera.stop()
    say('${NO_MODEL}')
  }
}`

function core(context: Context) {
  return `import { ${shared(context) ? '' : 'createHands, '}createCameraSource, createMediaPipeDetector, type SourceErrorCode } from 'gesture-os/hands'
${shared(context) ? "import { hands } from './tracker'\n" : ''}
${WORDS}

export function startHands(root: HTMLElement) {
  const area = root.querySelector<HTMLElement>('.hands-area')
  const mark = root.querySelector<HTMLElement>('.hands-mark')
  const state = root.querySelector<HTMLElement>('.hands-state')
  const begin = root.querySelector<HTMLButtonElement>('.hands-start')
  const stop = root.querySelector<HTMLButtonElement>('.hands-stop')
  const note = root.querySelector<HTMLElement>('.zone-note')
  const targets = Array.from(root.querySelectorAll<HTMLButtonElement>('.hands-target'))
  if (!area || !mark || !state || !begin || !stop || !note) return
  const say = (text: string) => (state.textContent = text)

${shared(context) ? '' : `  ${create.replace(/\n/g, '\n  ')}\n`}  // Read from your own server: public/mediapipe/ (see the README). Nothing loads before the button.
  const detector = createMediaPipeDetector()
  const camera = createCameraSource({ detector, maxFps: 15 })
  hands.attach(camera)

  camera.onStatus((status, error, code) => {
    say(status === 'error' ? ((code && PROBLEMS[code]) || error) : WORDS[status])
    const running = status !== 'off' && status !== 'error'
    begin.disabled = running
    stop.disabled = !running
    if (!running) mark.hidden = true
  })

  // Subscribed after \`attach\`, so the hand's state is up to date.
  camera.onFrame(() => {
    const hand = hands.wall('hand')
    mark.hidden = !hand?.engaged
    if (!hand) return
    // 0..1 of the camera's picture, mirrored for the user: laid over the card.
    mark.style.left = \`\${hand.x * 100}%\`
    mark.style.top = \`\${hand.y * 100}%\`
    mark.toggleAttribute('data-pinched', hand.pinched)
  })

  // The same buttons as the mouse: a pinch clicks the one under the hand.
  hands.on('hand:pinch', (e) => {
    const box = area.getBoundingClientRect()
    const x = box.left + e.x * box.width
    const y = box.top + e.y * box.height
    const target = targets.find((button) => {
      const b = button.getBoundingClientRect()
      return x >= b.left && x <= b.right && y >= b.top && y <= b.bottom
    })
    if (!target) return false
    target.click()
    return true
  }, { id: 'hands.press', label: 'Pinch: press what is under the hand' })

  for (const target of targets) {
    target.addEventListener('click', () => {
      const on = target.getAttribute('aria-pressed') !== 'true'
      target.setAttribute('aria-pressed', String(on))
      note.textContent = \`\${target.textContent?.trim()} switched \${on ? 'on' : 'off'}.\`
    })
  }

  // A constant, so the elements checked above stay checked inside it.
  const startCamera = ${start('stop.disabled').replace('async function startCamera()', 'async () =>').replace(/\n/g, '\n  ')}
  begin.addEventListener('click', () => void startCamera())
  stop.addEventListener('click', () => camera.stop())
}`
}

function vue(context: Context) {
  // With Commands, the hold rings of the thumbs-up and the V show: they are bound there.
  const off = shared(context) ? "['press', 'fists']" : "['thumbsUp', 'victory', 'press', 'fists']"
  return `<script setup lang="ts">
import { computed, onUnmounted, reactive, ref, useTemplateRef } from 'vue'
import { ${shared(context) ? '' : 'createHands, '}createCameraSource, createMediaPipeDetector, type SourceErrorCode, type SourceStatus } from 'gesture-os/hands'
import { MHandsHud } from 'mastok/hands'
${shared(context) ? "import { hands } from '../tracker'\n" : ''}
${WORDS}

${shared(context) ? '' : `${create}\n`}// Read from your own server: public/mediapipe/ (see the README). Nothing loads before the button.
const detector = createMediaPipeDetector()
const camera = createCameraSource({ detector, maxFps: 15 })
const detach = hands.attach(camera)

const status = ref<SourceStatus>('off')
const state = ref(WORDS.off)
const note = ref('${HINT}')
const running = computed(() => status.value !== 'off' && status.value !== 'error')
const say = (text: string) => (state.value = text)

const offStatus = camera.onStatus((next, error, code) => {
  status.value = next
  say(next === 'error' ? ((code && PROBLEMS[code]) || error) : WORDS[next])
})

const targets = reactive([${TARGETS.map((name) => `{ name: '${name}', on: false }`).join(', ')}])
const area = useTemplateRef<HTMLElement>('area')

function press(target: (typeof targets)[number]) {
  target.on = !target.on
  note.value = \`\${target.name} switched \${target.on ? 'on' : 'off'}.\`
}

// The same buttons as the mouse: a pinch clicks the one under the hand, 0..1 of the camera's picture laid over the card.
const offPinch = hands.on('hand:pinch', (e) => {
  const box = area.value?.getBoundingClientRect()
  if (!box) return false
  const x = box.left + e.x * box.width
  const y = box.top + e.y * box.height
  const target = Array.from(area.value?.querySelectorAll<HTMLButtonElement>('.hands-target') ?? []).find((button) => {
    const b = button.getBoundingClientRect()
    return x >= b.left && x <= b.right && y >= b.top && y <= b.bottom
  })
  if (!target) return false
  target.click()
  return true
}, { id: 'hands.press', label: 'Pinch: press what is under the hand' })

${start('!running.value')}

onUnmounted(() => {
  camera.stop()
  offPinch()
  offStatus()
  detach()
  detector.close?.()
${shared(context) ? '' : '  hands.destroy()\n'}})
</script>

<template>
  <section class="zone" id="hands">
    <h2>Hands</h2>
    <div ref="area" class="zone-body hands-area">
      <div class="hands-targets">
        <button
          v-for="target in targets"
          :key="target.name"
          type="button"
          class="hands-target"
          :aria-pressed="target.on"
          @click="press(target)"
        >
          {{ target.name }}
        </button>
      </div>
      <p class="hands-state" role="status">{{ state }}</p>
      <div class="hands-controls">
        <button type="button" class="hands-start" :disabled="running" @click="startCamera">Start the camera</button>
        <button type="button" class="hands-stop" :disabled="!running" @click="camera.stop()">Stop</button>
      </div>
      <!-- The marks of the hand, over the card; its state is said above, in words. -->
      <MHandsHud :hands="hands" :source="camera" :unit="12" :show-source="false" :holds-off="${off}" />
    </div>
    <p class="zone-note">{{ note }}</p>
  </section>
</template>`
}

const markup = `<section class="zone" id="hands">
  <h2>Hands</h2>
  <div class="zone-body hands-area">
    <div class="hands-targets">
${TARGETS.map((name) => `      <button type="button" class="hands-target" aria-pressed="false">${name}</button>`).join('\n')}
    </div>
    <p class="hands-state" role="status">Camera off.</p>
    <div class="hands-controls">
      <button type="button" class="hands-start">Start the camera</button>
      <button type="button" class="hands-stop" disabled>Stop</button>
    </div>
    <span class="hands-mark" hidden></span>
  </div>
  <p class="zone-note">${HINT}</p>
</section>`

const css = `.hands-area {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px;
}

.hands-targets {
  display: grid;
  flex: 1;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
  min-height: 0;
}

.hands-target {
  border: 2px solid var(--border);
  border-radius: 16px;
  background: var(--muted);
  color: var(--foreground);
}

.hands-target[aria-pressed='true'] {
  border-color: var(--primary);
  background: var(--primary);
  color: var(--primary-foreground);
}

.hands-state {
  margin: 0;
  text-align: center;
}

.hands-controls {
  display: flex;
  justify-content: center;
  gap: 8px;
}

.hands-controls button {
  padding: 0 16px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--card);
  color: var(--foreground);
}

.hands-controls button:disabled {
  opacity: 0.45;
  cursor: default;
}`

const markCss = `.hands-mark {
  position: absolute;
  width: 40px;
  height: 40px;
  margin: -20px;
  border: 3px solid var(--foreground);
  border-radius: 50%;
  pointer-events: none;
}

.hands-mark[data-pinched] {
  background: var(--primary);
  scale: 0.6;
}

.hands-mark[hidden] {
  display: none;
}`

const model = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task'

const tryIt = [
  'Hands, once after `npm install`: `mkdir -p public/mediapipe && cp -r node_modules/@mediapipe/tasks-vision/wasm public/mediapipe/wasm`',
  `Hands, once, the model (a binary file this project cannot hold): \`curl -L -o public/mediapipe/hand_landmarker.task ${model}\``,
  'Hands: press “Start the camera” (on localhost or https), show a hand, pinch over Lamp, Music or Kettle: it switches.',
]

const dependencies = { '@mediapipe/tasks-vision': site.dependencies['@mediapipe/tasks-vision'] }
const trackerFile = (context: Context) =>
  shared(context) ? [{ path: 'src/tracker.ts', code: tracker, lang: 'ts' as const }] : []

const brick: Brick = {
  id: 'hands',
  title: { en: 'Hands', fr: 'Mains' },
  summary: {
    en: 'The camera follows a hand, and a pinch presses what is under it.',
    fr: 'La caméra suit une main, et un pincement appuie sur ce qui se trouve dessous.',
  },
  family: 'input',
  module: 'hands',
  guide: 'hands.md',
  core: (context): Contribution => ({
    files: [{ path: 'src/hands.ts', code: core(context), lang: 'ts' }, ...trackerFile(context)],
    dependencies,
    imports: ["import { startHands } from './hands'"],
    start: ["const handsZone = document.querySelector<HTMLElement>('#hands')", 'if (handsZone) startHands(handsZone)'],
    markup,
    css: `${css}\n\n${markCss}`,
    tryIt,
  }),
  mastok: (context): Contribution => ({
    files: [{ path: 'src/zones/HandsZone.vue', code: vue(context), lang: 'vue' }, ...trackerFile(context)],
    dependencies,
    imports: ["import HandsZone from './zones/HandsZone.vue'"],
    markup: '<HandsZone />',
    css,
    tryIt,
  }),
}

export default brick
