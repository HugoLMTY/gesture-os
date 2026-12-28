<p><picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/readme/banner-fr-dark.webp">
  <img src="docs/media/readme/banner-fr-light.webp" alt="GestureOS, la bibliothèque d’interaction du web : un appui au centre et, autour, ce qui peut le faire : une souris, un doigt, une main, une manette, les yeux" width="100%">
</picture></p>

<p align="center">
  <b>La bibliothèque d'interaction du web : tap, appui long et glisser, un seul preneur par geste, depuis n'importe quelle entrée.</b><br>
  Et la couche au-dessus, pensée pour l'informatique spatiale : des fenêtres en données, plusieurs personnes sur un même canvas,<br>
  une vue passée d'un écran au suivant.
</p>

<p align="center">
  <a href="https://gesture-os.com/"><b>Démo en ligne</b></a> ·
  <a href="https://stackblitz.com/github/HugoLMTY/gesture-os/tree/main/examples/starter">Essayer dans le navigateur</a> ·
  <a href="docs/README.md">Documentation</a> ·
  <a href="https://gesture-os.com/docs/">Référence de l'API</a> ·
  <a href="README.md">English</a>
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/gesture-os"><img src="https://img.shields.io/npm/v/gesture-os?color=1F5FD1&label=npm" alt="version npm"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/licence-MIT-1F5FD1.svg" alt="licence MIT"></a>
  <img src="https://img.shields.io/badge/dependencies-0-1F5FD1.svg" alt="aucune dépendance">
  <img src="https://img.shields.io/badge/core-5%20kB%20gzip-6F777D.svg" alt="le cœur pèse environ 5 ko compressé">
</p>

<p align="center">
  <a href="docs/media/demo.mp4"><img src="docs/media/inputs.gif" alt="Le même projet d'électronique en 3D piloté à la souris, puis à deux doigts, puis par deux mains devant une caméra ; une bande en dessous montre quelle entrée pilote" width="100%"></a><br>
  <sub>Un projet, trois façons de le piloter : la souris, puis les doigts, puis deux mains devant une caméra (l'entrée des mains est simulée dans cette capture). <a href="docs/media/demo.mp4">Voir la vidéo entière</a>.</sub>
</p>

## Pourquoi GestureOS

- **Toutes les entrées, une seule interface.** La souris, le doigt et le stylet arrivent par les Pointer Events. Une
  manette, un personnage de jeu ou une main devant une caméra pilotent les mêmes fonctions par un pointeur virtuel, et
  les poses de la main sont des déclencheurs qui portent un nom.
- **Un appui, un seul preneur.** Un appui devient un `tap`, un `hold`, un `drag` ou un `holdDrag`. Vos fonctions sont
  interrogées par priorité et la première qui renvoie `true` prend le geste : la sélection, la caméra et les outils
  cessent de se disputer à coups de `stopPropagation`.
- **Plusieurs personnes, plusieurs écrans.** Des curseurs en direct, des rôles et un document partagé réunissent une
  équipe sur un même canvas, et une vue passe à l'écran voisin avec son contenu, ses fenêtres et ses réglages.
- **Faite pour l'après-souris.** Ce qu'on manipule (fenêtres, tuiles, menus, pages) est un état et des règles, tenus en
  données, et les contrôleurs ne dessinent rien. Le rendu est le vôtre : le DOM aujourd'hui, un canvas ou une scène 3D
  demain. Grid, Home, les pages libres et les applications fournissent un petit rendu DOM par défaut (`createGridStage`,
  `createHomeStage`, `createSpaceStage`, `createAppStage`), et Mastok dessine le reste.
- **Petite, et à brancher comme vous voulez.** TypeScript, aucune dépendance, aucun framework. Le cœur pèse environ
  5 ko compressé, et chacun des 24 points d'entrée s'utilise seul.

## Spatial, partagé, d'un écran au suivant

<p align="center">
  <a href="https://gesture-os.com/"><picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/media/handoff-dark.gif">
    <img src="docs/media/handoff-light.gif" alt="Le programme d'un week-end est tiré jusqu'au bord droit d'un écran de bureau et arrive sur la tablette d'à côté, puis revient de la même façon" width="100%">
  </picture></a><br>
  <sub>Une vue tirée jusqu'au bord d'un écran arrive sur le suivant, puis revient. Le transfert est <code>gesture-os/handoff</code> et les composants sont ceux de Mastok ; le second écran est simulé dans la page. <a href="https://gesture-os.com/">À essayer sur la démo en ligne</a>.</sub>
</p>

Une interface, ce n'est plus une personne, une souris et un écran. GestureOS est écrite pour ce qui les remplace.

| | |
| --- | --- |
| **Informatique spatiale** | Un appui est une position et un état, quoi qui le fasse : une main lue par une caméra en 21 points, une manette, un personnage de jeu, un regard suivi. Les écrans savent où sont leurs voisins, en millimètres : une vue lancée vers la droite arrive sur l'écran de droite. → [Mains](docs/hands.md) · [Pointeur virtuel](docs/virtual-pointer.md) · [Vue](docs/view.md) · [Regard](docs/gaze.md) (expérimental) |
| **Ensemble sur un même canvas** | `presence` met plusieurs personnes sur une même vue : qui est là, son rôle, son curseur, la vue de qui suivre, des réglages et un document partagés, un chat au curseur, des signaux. Avec les pages libres (`gesture-os/space`), les fenêtres de plusieurs applications partagent une page, et une fenêtre que quelqu'un tire bouge en direct chez les autres. → [Présence](docs/presence.md) |
| **D'un écran au suivant** | `handoff` déplace ou copie une vue vers un autre écran, ou la laisse glisser par un bord jusqu'à son voisin. Le contenu est le vôtre (`serialize`, `hydrate`), et les réglages, les menus et les fenêtres voyagent avec, par les onglets d'un navigateur, une socket locale ou un relais sur votre propre serveur. → [Handoff](docs/handoff.md) · [Relais](docs/relay.md) |

[Mastok](https://github.com/HugoLMTY/mastok) dessine les trois en Vue : les curseurs, les avatars et le chat au curseur
(`mastok/presence`), la carte qui franchit le bord (`mastok/handoff`), la page libre (`mastok/space`).

> **Ce qui est livré aujourd'hui.** Les mains, les pointeurs virtuels, la présence et le handoff sont dans la 0.8. Les
> pages libres sont expérimentales et arrivent avec la 0.9 (`npm install gesture-os@next`). Le regard est une
> [expérimentation](#expérimental--le-regard) avec ses recettes écrites, pas un suivi oculaire. Il n'y a pas encore
> d'adaptateur WebXR ni de casque : les pièces sont faites pour, il n'est pas écrit.

## Réalisé avec

<table>
<tr>
<td width="50%" valign="top"><img src="docs/media/teardown-tablet.png" alt="Un montage électronique en 3D zoomé avec deux doigts"><br><b>Teardown</b>, un atelier d'électronique en 3D. La souris et les doigts alternent dans la même session, sur les mêmes fonctions.</td>
<td width="50%" valign="top"><img src="docs/media/banc.png" alt="Une plaque d’essai avec un Arduino Nano, un bouton et une LED"><br><b>Le banc de Teardown</b>. Un clic ou un tap sur le bouton allume la LED dans l'essai simulé.</td>
</tr>
<tr>
<td valign="top"><img src="docs/media/connect.png" alt="Le plan 3D d’un terrain avec des fenêtres flottantes pour le chrono, les équipes et les objectifs"><br><b>Connect</b>, le plan en direct d'un terrain de jeu. Tourner, déplacer et zoomer la carte sous des fenêtres flottantes.</td>
<td valign="top"><img src="docs/media/readme/wall.webp" alt="Un écran mural qui montre une maison en 3D et la carte d’une pièce, piloté par un pouce levé"><br><b>Un mur domotique</b>. Un pouce levé tenu allume ou éteint les lumières, un poing tiré de côté change de page. L'entrée des mains est simulée dans cette capture.</td>
</tr>
</table>

D'autres projets, et comment montrer le vôtre, sur la [page Communauté](docs/community.md) (en anglais).

## Démarrer

```sh
npm install gesture-os
```

```css
#stage { touch-action: none; }   /* the fingers go to GestureOS, not to the browser's scroll and zoom */
```

```ts
import { createGestures, attach } from 'gesture-os'

const gestures = createGestures()
attach(document.querySelector<HTMLElement>('#stage')!, gestures)

// Two features want the same press. Handlers are asked by priority,
// and the first that returns true owns the gesture.
gestures.on('tap', (e) => {
  const part = pick(e.x, e.y)
  if (!part) return               // not ours: the next handler is asked
  select(part)
  return true                     // ours: nobody else sees this tap
}, { id: 'part.select', label: 'Select a part' })

gestures.on('holdDrag', (e) => {
  if (e.phase === 'start') return grab(e.x0, e.y0)        // true: we own the whole drag
  if (e.phase === 'move') moveTo(e.x, e.y)
  if (e.phase === 'end') e.cancelled ? undoMove() : commitMove()
}, { id: 'part.move', label: 'Long press, then drag, to move a part', priority: 10 })
```

Deux fonctions veulent le même appui : elles sont interrogées par priorité, et la première qui renvoie `true` prend le
geste. Cela tourne dans tout navigateur récent. Ensuite : le [guide de démarrage](docs/getting-started.md), le
[starter](examples/starter) (un projet minimal, [à ouvrir sur StackBlitz](https://stackblitz.com/github/HugoLMTY/gesture-os/tree/main/examples/starter)),
ou les autres dossiers d'[`examples/`](examples). Les guides sont en anglais.

## Plus que le geste

<p><picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/readme/layers-fr-dark.webp">
  <img src="docs/media/readme/layers-fr-light.webp" alt="Cinq familles : entrées, commandes, surfaces, accueil, écrans, avec les points d’entrée de chacune" width="100%">
</picture></p>

Cinq familles, chacune utilisable seule : importez-en une, les autres restent hors de votre bundle. Le cœur de chaque
module est sans rendu : il tient l'état et les règles, et vous dessinez, ou [Mastok](https://github.com/HugoLMTY/mastok) dessine
pour vous et [AnubisUI](https://github.com/HugoLMTY/anubis-ui) lui donne vos couleurs.

| Famille | Ce qu'elle apporte | Guides |
| --- | --- | --- |
| **Entrées** | Les gestes d'un appui, les pointeurs virtuels, les poses de la main, la navigation de caméra d'une carte ou d'une scène 3D | [Gestes](docs/gestures.md) · [Pointeur virtuel](docs/virtual-pointer.md) · [Mains](docs/hands.md) · [Vue](docs/view.md) |
| **Commandes** | Une action nommée une fois ; ce qui la déclenche (un clic, un geste, une touche, une pose de la main) est une donnée que l'utilisateur peut changer | [Commandes](docs/commands.md) · [Configuration](docs/configuration.md) |
| **Surfaces** | Des fenêtres flottantes, des grilles de tuiles, des menus écrits en JSON, des pages | [Panneaux](docs/panels.md) · [Grille](docs/grid.md) · [Layout](docs/layout.md) · [Barres de menus](docs/layout-menus.md) · [Disposition](docs/layout-arrange.md) · [Pages](docs/pages.md) |
| **Accueil** | Des applications avec un cycle de vie, et un écran d'accueil en tuiles | [Applications](docs/apps.md) · [Accueil](docs/home.md) |
| **Écrans** | Une vue envoyée à l'écran voisin, plusieurs personnes sur une même vue, et le lien entre eux | [Handoff](docs/handoff.md) · [Présence](docs/presence.md) · [Relais](docs/relay.md) |

**Pourquoi « OS » ?** Comme dans ROS : pas un noyau, la couche que les gens touchent. Elle fait pour un écran ce qu'un
système fait pour un ordinateur : les entrées, les fenêtres, un accueil avec ses applications, et le lien entre les écrans.

## Expérimental : le regard

<p><picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/readme/gaze-fr-dark.webp">
  <img src="docs/media/readme/gaze-fr-light.webp" alt="Trois panneaux. Un coup d’œil traverse une tuile et rien ne se passe, un regard posé remplit un anneau et appuie. Après un regard posé sur une lampe, rester immobile l’allume ou l’éteint, et regarder vers le haut monte son niveau. Sur une carte, l’œil choisit un repère pendant que deux mains saisissent, déplacent, zooment et tournent." width="100%">
</picture></p>

L'endroit que quelqu'un regarde peut devenir un pointeur de plus. Un coup d'œil ne fait rien, un regard qui se pose
remplit un anneau puis appuie, et vos fonctions reçoivent alors les mêmes `held`, `hold` et `holdDrag` que pour un
doigt : posez le regard sur une lampe sans bouger pour l'allumer, posez-le puis regardez vers le haut pour monter la
lumière. Quand les mains sont dans le champ, le travail se partage tout seul, l'œil choisit pendant qu'une main saisit
et que l'autre zoome et tourne.

C'est une expérimentation, voici donc jusqu'où elle va. GestureOS ne livre aucun suivi oculaire et il n'existe pas
de point d'entrée `gesture-os/gaze`. Le suivi du regard reste à votre charge, les recettes s'appuient sur des pièces
déjà livrées (le pointeur virtuel, les appuis `sticky`, le champ de pointeurs), et leurs réglages ont été faits sur un
œil simulé. → [Guide du regard](docs/gaze.md) (en anglais)

## Comparée aux autres, et où elle en est

[Compared to](docs/compare.md) place GestureOS à côté des Pointer Events bruts, de Hammer.js, de @use-gesture et
d'interact.js, et dit quand choisir chacun. En bref : prenez GestureOS quand plusieurs fonctions réagissent au même
appui, ou quand l'appui ne vient pas d'une souris.

GestureOS est en **0.8**, avant la 1.0, et tourne en production dans Teardown et sur le mur ci-dessus. L'API peut encore
changer entre deux versions mineures, les aides de framework n'existent que pour Vue, et pincer, tourner et balayer
existent pour une vue de caméra et pour les mains, pas encore comme gestes sur n'importe quel élément.
[Status and limits](docs/status.md) donne la liste entière.

## Documentation

Les guides sont en anglais.

| | |
| --- | --- |
| [Getting started](docs/getting-started.md) | De `npm install` à un premier tap, appui long et glisser |
| [Bac à sable](https://gesture-os.com/docs/#/sandbox) | Cochez les briques voulues et récupérez un projet de départ où chacune est installée et branchée, avec ou sans Mastok |
| [Accueil de la documentation](docs/README.md) | Chaque guide avec son point d'entrée, l'ordre de lecture, des recettes |
| [Référence de l'API](https://gesture-os.com/docs/) | Chaque export de chaque point d'entrée, une page chacun, lu dans les sources ([en un seul fichier](docs/api.md)) |
| [Testing](docs/testing.md) | Les gestes, les commandes et les mains dans un simple test Node, sans navigateur |
| [Compared to](docs/compare.md) · [Status and limits](docs/status.md) | À côté des autres bibliothèques, et ce qui n'est pas encore construit |
| [`SPEC.md`](SPEC.md) · [Changelog](CHANGELOG.md) | Ce qui fait foi pour le comportement, et ce qui a bougé à chaque version |

## Autour du projet

- **Agents de code.** Le paquet livre un skill, [`skill/SKILL.md`](skill/SKILL.md), avec les règles qu'un agent doit
  suivre avant d'ajouter un geste. Copiez-le dans le dossier de skills de votre agent (pour Claude Code,
  `.claude/skills/gesture-os/`).
- **Questions et idées.** Posez-les dans les [Discussions](https://github.com/HugoLMTY/gesture-os/discussions), et
  signalez un bug dans les [tickets](https://github.com/HugoLMTY/gesture-os/issues).
- **Contribuer.** GestureOS est un projet personnel, mené à côté du reste, et pour l'instant je garde la main sur le
  code : les pull requests extérieures ne sont pas encore acceptées. Vous êtes libre de forker le projet, il est sous
  licence MIT. [`CONTRIBUTING.md`](CONTRIBUTING.md) (en anglais) donne l'installation pour travailler dans un fork.
- **Soutenir.** GestureOS est gratuite. Si elle vous a évité d'écrire une minuterie d'appui long de plus, vous pouvez
  [m'offrir un café sur Ko-fi](https://ko-fi.com/hugolmty). Une étoile ou un mot sur ce que vous avez construit aide
  tout autant.

[MIT](LICENSE)
