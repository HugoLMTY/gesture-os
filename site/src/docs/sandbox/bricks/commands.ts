import type { Brick, Context, Contribution } from '../contract.ts'

/** The bindings of each command: the key always, a gesture or a hand only when that block is in the project. */
function bindings(context: Context) {
  const gestures = context.has('gestures')
  const hands = context.has('hands')
  const list = (...triggers: (string | false)[]) => triggers.filter((t) => t !== false).map((t) => `'${t}'`).join(', ')
  return `    bindings: {
      add: [${list('key:N', gestures && 'mouse:rightClick', gestures && 'touch:hold', hands && 'hand:thumbupHold')}],
      remove: [${list('key:Backspace')}],
      undo: [${list('key:Mod+Z', gestures && 'touch2:tap', hands && 'hand:victoryHold')}],
    },`
}

const HINT = 'Press N, Backspace or Mod+Z, or use a button.'

const imported = (context: Context) =>
  [
    `import { ${context.has('gestures') ? 'attach, attachKeys, createCommands, createGestures' : 'attachKeys, createCommands'}, type CommandEvent } from 'gesture-os'`,
    ...(context.has('hands') ? ["import { bindHands } from 'gesture-os/hands'"] : []),
  ].join('\n')

function core(context: Context) {
  const gestures = context.has('gestures')
  const hands = context.has('hands')
  return `${imported(context)}
${hands ? "import { hands } from './tracker'\n" : ''}
const MORE = ['Water the plants', 'Send the photos', 'Renew the library card', 'Buy stamps', 'Charge the camera']

export function startCommands(root: HTMLElement) {
  const page = root.querySelector<HTMLElement>('.commands-page')
  const list = root.querySelector<HTMLElement>('.commands-list')
  const table = root.querySelector<HTMLElement>('.commands-all')
  const note = root.querySelector<HTMLElement>('.zone-note')
  if (!page || !list || !table || !note) return

  let lines = ['Buy oat milk', 'Call the plumber', 'Book the train to Lyon']
  const past: string[][] = []
  let added = 0

  function draw() {
    list?.replaceChildren(
      ...lines.map((text) => {
        const item = document.createElement('li')
        item.textContent = text
        return item
      }),
    )
  }

  /** What ran, and what asked for it: \`run\` is the trigger of a call from code, here the buttons. */
  function say(e: CommandEvent, done: string) {
    if (note) note.textContent = \`\${done}: “\${e.command}”, from \${e.trigger === 'run' ? 'the button' : e.trigger}.\`
  }
${
  gestures
    ? `
  // The commands listen on their own element: \`attach\` feeds its pointers to this core.
  const gestures = createGestures()
  attach(page, gestures)
`
    : ''
}
  const os = createCommands({
${gestures ? '    gestures,\n' : ''}${bindings(context)}
  })
  // A command that returns false did not take its trigger: the next candidate is asked.
  os.command('add', (e) => {
    if (lines.length >= 8) return false
    const text = MORE[added++ % MORE.length] ?? 'Something else'
    past.push(lines)
    lines = [...lines, text]
    draw()
    say(e, \`Added “\${text}”\`)
  }, { label: 'Add a line' })
  os.command('remove', (e) => {
    const last = lines.at(-1)
    if (last === undefined) return false
    past.push(lines)
    lines = lines.slice(0, -1)
    draw()
    say(e, \`Removed “\${last}”\`)
  }, { label: 'Remove the last' })
  os.command('undo', (e) => {
    const before = past.pop()
    if (!before) return false
    lines = before
    draw()
    say(e, 'Undone')
  }, { label: 'Undo' })

  attachKeys(window, os)
${hands ? '  // Every hand event is offered to the commands as a trigger. The camera is started in the Hands card.\n  bindHands(hands, os)\n' : ''}
  // Read from the registrations, so the list follows the bindings.
  table.replaceChildren(
    ...os.describe().map((command) => {
      const button = document.createElement('button')
      button.type = 'button'
      button.className = 'commands-run'
      button.textContent = command.label ?? command.name
      button.addEventListener('click', () => {
        if (!os.run(command.name, { source: 'button' })) note.textContent = \`“\${command.name}” had nothing to do.\`
      })
      const triggers = document.createElement('small')
      triggers.textContent = command.triggers.join(' · ')
      const item = document.createElement('li')
      item.append(button, triggers)
      return item
    }),
  )
  draw()
}`
}

function vue(context: Context) {
  const gestures = context.has('gestures')
  const hands = context.has('hands')
  return `<script setup lang="ts">
import { onMounted, onUnmounted, ref, useTemplateRef } from 'vue'
${imported(context)}
${hands ? "import { hands } from '../tracker'\n" : ''}
const MORE = ['Water the plants', 'Send the photos', 'Renew the library card', 'Buy stamps', 'Charge the camera']

const lines = ref(['Buy oat milk', 'Call the plumber', 'Book the train to Lyon'])
const note = ref('${HINT}')
const past: string[][] = []
let added = 0

/** What ran, and what asked for it: \`run\` is the trigger of a call from code, here the buttons. */
function say(e: CommandEvent, done: string) {
  note.value = \`\${done}: “\${e.command}”, from \${e.trigger === 'run' ? 'the button' : e.trigger}.\`
}
${gestures ? '\nconst gestures = createGestures()\n' : ''}
const os = createCommands({
${gestures ? '  gestures,\n' : ''}${bindings(context).replace(/^ {2}/gm, '')}
})
// A command that returns false did not take its trigger: the next candidate is asked.
os.command('add', (e) => {
  if (lines.value.length >= 8) return false
  const text = MORE[added++ % MORE.length] ?? 'Something else'
  past.push(lines.value)
  lines.value = [...lines.value, text]
  say(e, \`Added “\${text}”\`)
}, { label: 'Add a line' })
os.command('remove', (e) => {
  const last = lines.value.at(-1)
  if (last === undefined) return false
  past.push(lines.value)
  lines.value = lines.value.slice(0, -1)
  say(e, \`Removed “\${last}”\`)
}, { label: 'Remove the last' })
os.command('undo', (e) => {
  const before = past.pop()
  if (!before) return false
  lines.value = before
  say(e, 'Undone')
}, { label: 'Undo' })

// Read from the registrations, so the list follows the bindings.
const commands = os.describe()

function run(name: string) {
  if (!os.run(name, { source: 'button' })) note.value = \`“\${name}” had nothing to do.\`
}
${gestures ? "\nconst page = useTemplateRef<HTMLElement>('page')\n" : ''}
const off: (() => void)[] = []
onMounted(() => {
  off.push(attachKeys(window, os))
${gestures ? '  // The commands listen on their own element: `attach` feeds its pointers to this core.\n  if (page.value) off.push(attach(page.value, gestures))\n' : ''}${hands ? '  // Every hand event is offered to the commands as a trigger. The camera is started in the Hands card.\n  off.push(bindHands(hands, os))\n' : ''}})
onUnmounted(() => {
  off.forEach((undo) => undo())
  os.destroy()
${gestures ? '  gestures.destroy()\n' : ''}})
</script>

<template>
  <section class="zone" id="commands">
    <h2>Commands</h2>
    <div class="zone-body commands-body">
      <div ${gestures ? 'ref="page" ' : ''}class="commands-page">
        <ol class="commands-list">
          <li v-for="(line, i) in lines" :key="\`\${i} \${line}\`">{{ line }}</li>
        </ol>
      </div>
      <ul class="commands-all">
        <li v-for="command in commands" :key="command.name">
          <button type="button" class="commands-run" @click="run(command.name)">{{ command.label ?? command.name }}</button>
          <small>{{ command.triggers.join(' · ') }}</small>
        </li>
      </ul>
    </div>
    <p class="zone-note" role="status">{{ note }}</p>
  </section>
</template>`
}

const markup = `<section class="zone" id="commands">
  <h2>Commands</h2>
  <div class="zone-body commands-body">
    <div class="commands-page">
      <ol class="commands-list"></ol>
    </div>
    <ul class="commands-all"></ul>
  </div>
  <p class="zone-note" role="status">${HINT}</p>
</section>`

const css = (context: Context) => `.commands-body {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
}

.commands-page {
  min-height: 0;
  overflow: auto;
  border-right: 1px solid var(--border);${
    context.has('gestures')
      ? `
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;`
      : ''
  }
}

.commands-list {
  margin: 0;
  padding: 10px 12px 10px 32px;
}

.commands-list li {
  padding: 3px 0;
}

.commands-all {
  display: flex;
  flex-direction: column;
  gap: 8px;
  overflow: auto;
  margin: 0;
  padding: 10px 12px;
  list-style: none;
}

.commands-run {
  width: 100%;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--muted);
  color: var(--foreground);
}

.commands-all small {
  display: block;
  margin-top: 2px;
  color: var(--muted-foreground);
  font-size: 12px;
  line-height: 1.4;
}`

function tryIt(context: Context) {
  return [
    'Commands: press N, Backspace or Mod+Z, or the buttons; the line under the list says which command ran and what asked for it.',
    ...(context.has('gestures') ? ['Commands: right-click or long press the list to add a line; tap it with two fingers to undo.'] : []),
    ...(context.has('hands') ? ['Commands: with the camera started in the Hands card, hold a thumbs-up to add a line and a V to undo.'] : []),
  ]
}

const brick: Brick = {
  id: 'commands',
  title: { en: 'Commands', fr: 'Commandes' },
  summary: {
    en: 'Named actions with their bindings: one command reached by a key, a button, a gesture or a hand.',
    fr: 'Des actions nommées et leurs raccourcis : une même commande depuis une touche, un bouton, un geste ou une main.',
  },
  family: 'commands',
  module: 'commands',
  guide: 'commands.md',
  core: (context): Contribution => ({
    files: [{ path: 'src/commands.ts', code: core(context), lang: 'ts' }],
    imports: ["import { startCommands } from './commands'"],
    start: ["const commandsZone = document.querySelector<HTMLElement>('#commands')", 'if (commandsZone) startCommands(commandsZone)'],
    markup,
    css: css(context),
    tryIt: tryIt(context),
  }),
  mastok: (context): Contribution => ({
    files: [{ path: 'src/zones/CommandsZone.vue', code: vue(context), lang: 'vue' }],
    imports: ["import CommandsZone from './zones/CommandsZone.vue'"],
    markup: '<CommandsZone />',
    css: css(context),
    tryIt: tryIt(context),
  }),
}

export default brick
