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
  examples: ['gestures', 'virtual-pointer', 'commands', 'marquee', 'configuration'],
  example: { file: 'gestures/drag' },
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
      types: ['PointerField', 'PointerFieldOptions', 'FieldPointer', 'FieldEvent', 'FieldHandler'],
    },
    {
      title: { en: 'Air pointer', fr: 'Pointeur aérien' },
      guide: 'virtual-pointer.md#on-the-page-the-air-pointer',
      names: ['createAirPointer', 'airLabel', 'capturePointer', 'releasePointer', 'holdsPointer', 'AIR_CONTROLS', 'AIR_TAP_PX'],
      types: ['AirPointer', 'AirPointerOptions', 'AirPress', 'AirHit', 'AirEventInit'],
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
      types: ['Marquee', 'Box', 'AnyRect'],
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
      examples: [{ file: 'gestures/minimal' }],
      related: ['attach', 'createCommands', 'createVirtualPointer'],
      guide: 'gestures.md#minimal',
    },
    attach: {
      summary: {
        en: 'Connects an element’s pointer events to a `Gestures`, including Escape and window blur to cancel. It returns the function that detaches.',
        fr: 'Relie les événements de pointeur d’un élément à un `Gestures`, avec Échap et la fenêtre quittée pour annuler. Renvoie la fonction qui détache.',
      },
      examples: [{ file: 'gestures/dispose' }],
      related: ['createGestures', 'insideOf', 'createVirtualPointer'],
      guide: 'gestures.md#the-dom-adapter-attach',
    },
    createCommands: {
      summary: {
        en: 'Gives your app’s actions a name; the bindings decide which gesture, key or hand calls each one, so the person can change them without touching code.',
        fr: 'Donne un nom aux actions de l’application ; les raccourcis décident quel geste, quelle touche ou quelle main appelle chacune, et la personne peut les changer sans toucher au code.',
      },
      examples: [{ file: 'commands/gestures' }],
      related: ['resolveBindings', 'attachKeys', 'createGestures', 'Commands'],
      guide: 'commands.md#minimal',
    },
    attachKeys: {
      summary: {
        en: 'Sends key presses to your commands. It ignores keys typed in a field.',
        fr: 'Transmet les touches à vos commandes. Les touches tapées dans un champ sont ignorées.',
      },
      examples: [{ file: 'commands/keyboard' }],
      related: ['createCommands', 'resolveBindings', 'normalizeTrigger'],
      guide: 'commands.md#keyboard',
    },
    resolveBindings: {
      summary: {
        en: 'Merges layers of shortcuts: your defaults, then the app’s JSON file, then the person’s own settings. A later layer replaces the list of a command, and `null` removes it.',
        fr: 'Fusionne des couches de raccourcis : vos valeurs par défaut, puis le fichier JSON de l’application, puis les réglages de la personne. Une couche suivante remplace la liste d’une commande, et `null` la retire.',
      },
      examples: [{ file: 'commands/layers' }],
      related: ['createCommands', 'checkBindings', 'parseTrigger'],
      guide: 'commands.md#bindings-in-json',
    },
    resolveConfig: {
      summary: {
        en: 'Merges the press and selection settings of several layers into a complete configuration. A bad value is ignored and never breaks the app.',
        fr: 'Fusionne les réglages d’appui et de sélection de plusieurs couches en une configuration complète. Une valeur incorrecte est ignorée et ne casse jamais l’application.',
      },
      examples: [{ file: 'configuration/live' }],
      related: ['checkConfig', 'DEFAULT_PRESS', 'createGestures'],
      guide: 'configuration.md#three-layers',
    },
    createVirtualPointer: {
      summary: {
        en: 'A pointer moved by code: a game character, a gamepad, a hand or the eyes. Your handlers receive the same taps and drags as with a mouse.',
        fr: 'Un pointeur déplacé par le code : un personnage de jeu, une manette, une main ou le regard. Vos fonctions reçoivent les mêmes taps et glissers qu’avec une souris.',
      },
      examples: [{ file: 'virtual-pointer/minimal' }, {
        title: { en: 'Gaze (experimental)', fr: 'Regard (expérimental)' },
        note: {
          en: 'A look that stays presses, and looking away cancels. No eye tracker ships with GestureOS: the gaze is yours to track and to filter. The gaze guide (`docs/gaze.md`) has the full recipes.',
          fr: 'Un regard qui se pose appuie, et regarder ailleurs annule. GestureOS ne livre aucun suivi oculaire : le suivi du regard et son filtrage restent à votre charge. Le guide du regard (`docs/gaze.md`) donne les recettes complètes.',
        },
        file: 'virtual-pointer/gaze',
      }],
      related: ['createGestures', 'createPointerField', 'VirtualPointer'],
      guide: 'virtual-pointer.md#minimal',
    },
    createPointerField: {
      summary: {
        en: 'Several cursors at once, one per named person or hand, sharing the same handlers. Each event says who did it in `e.actor`.',
        fr: 'Plusieurs curseurs à la fois, un par personne ou main nommée, avec les mêmes fonctions. Chaque événement dit qui l’a fait dans `e.actor`.',
      },
      examples: [{ file: 'virtual-pointer/field' }],
      related: ['createVirtualPointer', 'createGauge', 'PointerField'],
      guide: 'virtual-pointer.md#several-pointers-at-once',
    },
    marquee: {
      summary: {
        en: 'Computes the selection rectangle of a drag and whether it takes what it touches or only what is entirely inside. You draw it.',
        fr: 'Calcule le rectangle de sélection d’un glisser, et s’il prend ce qu’il touche ou seulement ce qui est entièrement dedans. C’est vous qui le dessinez.',
      },
      examples: [{ file: 'marquee/minimal' }],
      related: ['marqueeTakes', 'rectIntersects', 'resolveConfig'],
      guide: 'marquee.md#minimal',
    },
    createGauge: {
      summary: {
        en: 'A level from 0 to 1 that fills while someone holds and drains when they let go, for a button several people can hold together.',
        fr: 'Un niveau de 0 à 1 qui se remplit tant que quelqu’un appuie et se vide quand il lâche, pour un bouton que plusieurs personnes peuvent tenir ensemble.',
      },
      examples: [{ file: 'virtual-pointer/gauge' }],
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
