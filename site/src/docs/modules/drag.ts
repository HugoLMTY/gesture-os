import type { ModuleDoc } from '../contract'

export default {
  id: 'drag',
  path: 'gesture-os/drag',
  title: { en: 'Drag and drop', fr: 'Glisser-déposer' },
  summary: {
    en: 'Drags a card or a folder onto a target, with a refusal rule, a ghost and scrolling at the edge. It never moves a node: it tells you what was dropped where, and you change your data.',
    fr: 'Fait glisser une carte ou un dossier sur une cible, avec une règle de refus, une copie qui suit le pointeur et le défilement au bord. Le module ne déplace aucun élément : il vous dit ce qui a été déposé et où, et c’est vous qui modifiez vos données.',
  },
  guide: 'drag.md',
  example: { file: 'drag/minimal' },
  featured: ['createDrag', 'createDragCore'],
  groups: [
    {
      title: { en: 'Drag and drop', fr: 'Glisser-déposer' },
      guide: 'drag.md',
      names: ['createDrag'],
      types: ['Drag', 'DragOptions', 'DragState'],
    },
    {
      title: { en: 'Callbacks', fr: 'Fonctions de rappel' },
      guide: 'drag.md#callbacks',
      names: [],
      types: ['DragInfo', 'DragOverInfo', 'DragTargetInfo', 'DragAddInfo', 'DragRemoveInfo', 'DragCancelInfo', 'DragHoldInfo', 'DragCancelReason'],
    },
    {
      title: { en: 'Without the DOM', fr: 'Sans le DOM' },
      guide: 'drag.md#testing-the-rule',
      names: ['createDragCore'],
      types: ['DragCore', 'DragCoreOptions', 'DragCoreState', 'DragCoreEvent', 'DragPhase'],
    },
    {
      title: { en: 'Ghost and scrolling', fr: 'Copie qui suit le pointeur et défilement' },
      guide: 'drag.md#ghost-and-scrolling',
      names: ['dragScrollDelta', 'ghostOrigin'],
      types: ['ScrollBand'],
    },
  ],
  notes: {
    createDrag: {
      summary: {
        en: 'Makes the sources and targets inside an element draggable, with a mouse, a finger or a virtual pointer. A callback tells you what was dropped where, and nothing moves unless you move it.',
        fr: 'Rend déplaçables les sources vers les cibles d’un élément, à la souris, au doigt ou avec un pointeur virtuel. Une fonction vous dit ce qui a été déposé et où, et rien ne bouge tant que vous ne le déplacez pas.',
      },
      examples: [
        { file: 'drag/minimal', title: { en: 'Two lists', fr: 'Deux listes' } },
        { file: 'drag/accept', title: { en: 'Refusing a drop', fr: 'Refuser un dépôt' } },
        { file: 'drag/open', title: { en: 'Opening a folder on hover', fr: 'Ouvrir un dossier au survol' } },
        { file: 'drag/multiple', title: { en: 'Several items', fr: 'Plusieurs éléments' } },
        { file: 'drag/move-to', title: { en: 'Without dragging', fr: 'Sans faire glisser' } },
        { file: 'drag/complete', title: { en: 'Complete example', fr: 'Exemple complet' } },
      ],
      related: ['createDragCore', 'createGestures', 'createVirtualPointer'],
      guide: 'drag.md#minimal',
    },
    createDragCore: {
      summary: {
        en: 'The rule of a drag without the DOM: you report presses, moves and targets, and it says what starts, ends or is refused. Use it to test your rule.',
        fr: 'La règle du glisser sans le DOM : vous lui signalez les appuis, les mouvements et les cibles, et elle dit ce qui commence, se termine ou est refusé. Elle sert à tester votre règle.',
      },
      examples: [{ file: 'drag/test' }],
      related: ['createDrag', 'DragCore'],
      guide: 'drag.md#testing-the-rule',
    },
    Drag: {
      summary: {
        en: 'What `createDrag` returns: read the drag in progress, cancel it, or destroy the whole thing.',
        fr: 'Ce que renvoie `createDrag` : lire le glisser en cours, l’annuler ou tout détruire.',
      },
    },
  },
} satisfies ModuleDoc
