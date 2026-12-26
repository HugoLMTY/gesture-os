import type { ModuleDoc } from '../contract'

export default {
  id: 'core',
  path: 'gesture-os',
  title: { en: 'Gestures and commands', fr: 'Gestes et commandes' },
  summary: {
    en: 'Turns mouse, finger, pen and virtual pointer input into named gestures with one taker each, and names your app’s actions so that any gesture or key can call them.',
    fr: 'Transforme la souris, le doigt, le stylet et les pointeurs virtuels en gestes nommés, chacun pris par une seule fonction, et donne un nom aux actions de l’application pour que n’importe quel geste ou touche les appelle.',
  },
  guide: 'gestures.md',
  example: {
    code: `import { createGestures, attach } from 'gesture-os'

const gestures = createGestures()
const detach = attach(canvas, gestures)

gestures.on('tap', (e) => {
  if (!pick(e.x, e.y)) return          // not ours: lower priorities may take it
  select(e.x, e.y, e.mods.shift)
  return true                          // we take the tap
}, { id: 'part.select', label: 'Select a part' })

gestures.on('holdDrag', (e) => {
  if (e.phase === 'start') return grab(e.x0, e.y0)   // true: we own the whole drag
  if (e.phase === 'move') moveTo(e.x, e.y)
  if (e.phase === 'end') e.cancelled ? undo() : commit()
}, { id: 'part.move', label: 'Long press and drag a part', priority: 10 })`,
  },
  featured: [
    'createGestures',
    'attach',
    'createCommands',
    'attachKeys',
    'resolveBindings',
    'resolveConfig',
    'createVirtualPointer',
    'createPointerField',
    'marquee',
    'createGauge',
  ],
  groups: [
    {
      title: { en: 'Gestures', fr: 'Gestes' },
      guide: 'gestures.md',
      names: [
        'createGestures', 'attach', 'insideOf', 'createGauge', 'DEFAULT_PRESS', 'tolerance', 'holdTolerance',
        'pressDown', 'pressMove', 'pressTick', 'pressUp', 'pressCancel', 'isDouble', 'nextDeadline',
      ],
      types: [
        'Gestures', 'GesturesOptions', 'PointerInput', 'MoveInput', 'CancelReason', 'GestureType', 'GestureEvent',
        'Handler', 'HandlerOptions', 'HandlerResult', 'PressOverrides', 'PressConfig', 'PointerKind', 'Button', 'Mods',
        'AttachOptions', 'Press', 'Phase', 'Out', 'Gauge', 'GaugeOptions',
      ],
    },
    {
      title: { en: 'Virtual pointer', fr: 'Pointeur virtuel' },
      guide: 'virtual-pointer.md',
      names: ['createVirtualPointer'],
      types: ['VirtualPointer', 'VirtualPointerOptions'],
    },
    {
      title: { en: 'Pointer field', fr: 'Champ de pointeurs' },
      guide: 'virtual-pointer.md#several-pointers-at-once',
      names: ['createPointerField'],
      types: ['PointerField', 'PointerFieldOptions', 'FieldPointer'],
    },
    {
      title: { en: 'Configuration', fr: 'Configuration' },
      guide: 'configuration.md',
      names: ['resolveConfig', 'checkConfig', 'DEFAULT_CONFIG', 'DEFAULT_MARQUEE'],
      types: ['GestureOSConfig', 'GestureKitConfig', 'MarqueeConfig', 'Crossing', 'DeepPartial'],
    },
    {
      title: { en: 'Selection rectangle', fr: 'Rectangle de sélection' },
      guide: 'marquee.md',
      names: ['marquee', 'marqueeTakes', 'rectContains', 'rectIntersects'],
      types: ['Marquee', 'Box'],
    },
    {
      title: { en: 'Commands and bindings', fr: 'Commandes et raccourcis' },
      guide: 'commands.md',
      names: [
        'createCommands', 'resolveBindings', 'checkBindings', 'parseTrigger', 'normalizeTrigger', 'normalizeKey',
        'evalWhen', 'DEFAULT_BINDINGS', 'RESERVED_ORIGINS',
      ],
      types: [
        'Commands', 'CommandsOptions', 'CommandHandler', 'CommandOptions', 'CommandEvent', 'CommandSource',
        'ContinuousCommand', 'TriggerInput', 'ValueDef', 'ToggleDef', 'ChoiceDef', 'SettingValue', 'CommandsSnapshot',
        'ValueEvent', 'ValueGrab', 'Bindings', 'BindingsLayer', 'BindingEntry', 'BindingSpec', 'ParsedTrigger',
      ],
    },
    {
      title: { en: 'Keyboard', fr: 'Clavier' },
      guide: 'commands.md#keyboard',
      names: ['attachKeys', 'isEditable'],
      types: ['AttachKeysOptions'],
    },
  ],
  notes: {
    createGestures: {
      summary: {
        en: 'Reads each press once and offers it as a tap, double tap, long press or drag to your handlers, highest priority first. Start here, one instance per surface.',
        fr: 'Lit chaque appui une seule fois et le propose comme tap, double tap, appui long ou glisser à vos fonctions, de la priorité la plus haute à la plus basse. C’est le point de départ, avec une instance par surface.',
      },
      examples: [{
        code: `import { createGestures, attach } from 'gesture-os'

const gestures = createGestures()
attach(canvas, gestures)

gestures.on('tap', (e) => {
  select(e.x, e.y)
  return true
})
gestures.on('hold', (e) => {
  openMenu(e.x, e.y)
  return true
})`,
      }],
      related: ['attach', 'createCommands', 'createVirtualPointer'],
      guide: 'gestures.md#quick-start',
    },
    attach: {
      summary: {
        en: 'Connects an element’s pointer events to a `Gestures`, including Escape and window blur to cancel. It returns the function that detaches.',
        fr: 'Relie les événements de pointeur d’un élément à un `Gestures`, avec Échap et la fenêtre quittée pour annuler. Renvoie la fonction qui détache.',
      },
      examples: [{
        code: `import { createGestures, attach } from 'gesture-os'

const gestures = createGestures()
const detach = attach(canvas, gestures, {
  filter: (ev) => !ev.altKey,   // Alt + press is left to the app
})

// when the view goes away
detach()
gestures.destroy()`,
      }],
      related: ['createGestures', 'insideOf', 'createVirtualPointer'],
      guide: 'gestures.md#the-dom-adapter-attach',
    },
    createCommands: {
      summary: {
        en: 'Gives your app’s actions a name; the bindings decide which gesture, key or hand calls each one, so the person can change them without touching code.',
        fr: 'Donne un nom aux actions de l’application ; les raccourcis décident quel geste, quelle touche ou quelle main appelle chacune, et la personne peut les changer sans toucher au code.',
      },
      examples: [{
        code: `import { createGestures, attach, createCommands, resolveBindings } from 'gesture-os'

const gestures = createGestures()
attach(canvas, gestures)

const commands = createCommands({
  gestures,
  bindings: () => resolveBindings({
    menu: ['mouse:rightClick', 'touch:hold', 'key:Shift+F10'],
  }),
})
commands.command('menu', (e) => openMenu(e.at), { label: 'Open the menu' })`,
      }],
      related: ['resolveBindings', 'attachKeys', 'createGestures', 'Commands'],
      guide: 'commands.md#quick-start',
    },
    attachKeys: {
      summary: {
        en: 'Sends key presses to your commands. It ignores keys typed in a field.',
        fr: 'Transmet les touches à vos commandes. Les touches tapées dans un champ sont ignorées.',
      },
      examples: [{
        code: `import { createCommands, attachKeys, resolveBindings } from 'gesture-os'

const commands = createCommands({
  bindings: resolveBindings({ undo: ['key:Mod+Z'] }),   // Mod: ⌘ on macOS, Ctrl elsewhere
})
commands.command('undo', () => history.undo(), { label: 'Undo' })

const detach = attachKeys(window, commands, {
  filter: () => !dialogOpen,
})`,
      }],
      related: ['createCommands', 'resolveBindings', 'normalizeTrigger'],
      guide: 'commands.md#keyboard',
    },
    resolveBindings: {
      summary: {
        en: 'Merges layers of shortcuts: your defaults, then the app’s JSON file, then the person’s own settings. A later layer replaces the list of a command, and `null` removes it.',
        fr: 'Fusionne des couches de raccourcis : vos valeurs par défaut, puis le fichier JSON de l’application, puis les réglages de la personne. Une couche suivante remplace la liste d’une commande, et `null` la retire.',
      },
      examples: [{
        code: `import { createCommands, resolveBindings, checkBindings } from 'gesture-os'

const defaults = { menu: ['mouse:rightClick', 'touch:hold'], help: ['key:?'] }
const user = { help: null }                  // this person unbound "help"

const commands = createCommands({
  bindings: () => resolveBindings(defaults, user),
})
console.log(checkBindings(user))             // warnings, [] when clean`,
      }],
      related: ['createCommands', 'checkBindings', 'parseTrigger'],
      guide: 'commands.md#bindings-in-json',
    },
    resolveConfig: {
      summary: {
        en: 'Merges the press and selection settings of several layers into a complete configuration. A bad value is ignored and never breaks the app.',
        fr: 'Fusionne les réglages d’appui et de sélection de plusieurs couches en une configuration complète. Une valeur incorrecte est ignorée et ne casse jamais l’application.',
      },
      examples: [{
        code: `import { createGestures, resolveConfig } from 'gesture-os'
import app from 'virtual:gesture-os-config'

let prefs = { press: { holdMs: 500 } }

// a function is read at each use: a settings page applies at once
const gestures = createGestures({
  config: () => resolveConfig(app, prefs).press,
})`,
      }],
      related: ['checkConfig', 'DEFAULT_PRESS', 'createGestures'],
      guide: 'configuration.md#three-layers',
    },
    createVirtualPointer: {
      summary: {
        en: 'A pointer moved by code: a game character, a gamepad, a hand or the eyes. Your handlers receive the same taps and drags as with a mouse.',
        fr: 'Un pointeur déplacé par le code : un personnage de jeu, une manette, une main ou le regard. Vos fonctions reçoivent les mêmes taps et glissers qu’avec une souris.',
      },
      examples: [{
        code: `import { createGestures, createVirtualPointer } from 'gesture-os'

const gestures = createGestures()
const pointer = createVirtualPointer(gestures, {
  targetAt: (x, y) => objectAt(x, y),   // becomes e.target
})
gestures.on('tap', (e) => (e.target ? use(e.target) : false))

pointer.move(player.x, player.y)   // every frame
pointer.down()                     // action key pressed
pointer.up()                       // released: a tap, or a hold if it lasted`,
      }, {
        title: { en: 'Gaze (experimental)', fr: 'Regard (expérimental)' },
        note: {
          en: 'A look that stays presses, and looking away cancels. No eye tracker ships with GestureOS: the gaze is yours to track and to filter. The gaze guide (`docs/gaze.md`) has the full recipes.',
          fr: 'Un regard qui se pose appuie, et regarder ailleurs annule. GestureOS ne livre aucun suivi oculaire : le suivi du regard et son filtrage restent à votre charge. Le guide du regard (`docs/gaze.md`) donne les recettes complètes.',
        },
        code: `import { createGestures, createVirtualPointer, insideOf } from 'gesture-os'

const gestures = createGestures()
const eye = createVirtualPointer(gestures, { targetAt: (x, y) => tileAt(x, y) })

// sticky: the tremble of the eye is not a drag; inside: leaving the tile cancels
gestures.on('press', (e) => ({ sticky: true, holdMs: 800, inside: insideOf(e.target as Element, 24) }))

let done: unknown = null             // one activation per look
gestures.on('held', (e) => { open(e.target); done = e.target; eye.up() })

// every sample of your tracker, once filtered
function onGaze(x: number, y: number) {
  eye.move(x, y)
  const tile = tileAt(x, y)
  if (tile !== done) done = null
  if (tile && !done && !eye.isDown) eye.down()
}`,
      }],
      related: ['createGestures', 'createPointerField', 'VirtualPointer'],
      guide: 'virtual-pointer.md#quick-start',
    },
    createPointerField: {
      summary: {
        en: 'Several cursors at once, one per named person or hand, sharing the same handlers. Each event says who did it in `e.actor`.',
        fr: 'Plusieurs curseurs à la fois, un par personne ou main nommée, avec les mêmes fonctions. Chaque événement dit qui l’a fait dans `e.actor`.',
      },
      examples: [{
        code: `import { createPointerField } from 'gesture-os'

const field = createPointerField<Tile>({
  targetAt: (x, y) => tileAt(x, y),
})
field.on('tap', (e) => (e.target ? choose(e.target, e.actor) : false))

// every frame: the whole list of cursors
field.sync([
  { actor: 'ann', x: 120, y: 80, down: true },
  { actor: 'bob', x: 340, y: 200 },
])`,
      }],
      related: ['createVirtualPointer', 'createGauge', 'PointerField'],
      guide: 'virtual-pointer.md#several-pointers-at-once',
    },
    marquee: {
      summary: {
        en: 'Computes the selection rectangle of a drag and whether it takes what it touches or only what is entirely inside. You draw it.',
        fr: 'Calcule le rectangle de sélection d’un glisser, et s’il prend ce qu’il touche ou seulement ce qui est entièrement dedans. C’est vous qui le dessinez.',
      },
      examples: [{
        code: `import { marquee, marqueeTakes } from 'gesture-os'

gestures.on('drag', (e) => {
  if (e.phase === 'start') return true
  const m = marquee(e)                 // right to left, or Shift: takes what it touches
  if (e.phase !== 'end') return drawRect(m)
  hideRect()
  if (!e.cancelled && !m.empty) select(boxes.filter((box) => marqueeTakes(m, box)))
})`,
      }],
      related: ['marqueeTakes', 'rectIntersects', 'resolveConfig'],
      guide: 'marquee.md#quick-start',
    },
    createGauge: {
      summary: {
        en: 'A level from 0 to 1 that fills while someone holds and drains when they let go, for a button several people can hold together.',
        fr: 'Un niveau de 0 à 1 qui se remplit tant que quelqu’un appuie et se vide quand il lâche, pour un bouton que plusieurs personnes peuvent tenir ensemble.',
      },
      examples: [{
        code: `import { createGauge } from 'gesture-os'

const gauge = createGauge({ fillMs: 800, drainMs: 400 })
gauge.on('full', () => start())

gauge.hold('ann')        // ann presses
gauge.release('ann')     // ann lets go

function frame() {
  ring.style.setProperty('--p', String(gauge.read()))
  requestAnimationFrame(frame)
}`,
      }],
      related: ['createPointerField', 'createGestures'],
      guide: 'virtual-pointer.md#several-pointers-at-once',
    },
    Gestures: {
      summary: {
        en: 'What `createGestures` returns: register handlers with `on`, feed it pointer input, list what is registered with `describe`.',
        fr: 'Ce que renvoie `createGestures` : on y enregistre des fonctions avec `on`, on lui donne les entrées du pointeur, et `describe` liste ce qui est enregistré.',
      },
    },
    GestureEvent: {
      summary: {
        en: 'What every gesture handler receives: the position, the start point, the modifier keys, the pointer type and, for a drag, the phase.',
        fr: 'Ce que reçoit chaque fonction de geste : la position, le point de départ, les touches enfoncées, le type de pointeur et, pour un glisser, la phase.',
      },
    },
    Commands: {
      summary: {
        en: 'What `createCommands` returns: register actions and settings, run them by name or by trigger, and list them for a shortcut help screen.',
        fr: 'Ce que renvoie `createCommands` : on y enregistre des actions et des réglages, on les lance par leur nom ou leur déclencheur, et on les liste pour un écran de raccourcis.',
      },
    },
  },
} satisfies ModuleDoc
