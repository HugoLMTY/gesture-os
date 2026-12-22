<p><picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/readme/banner-fr-dark.webp">
  <img src="docs/media/readme/banner-fr-light.webp" alt="GestureOS, la bibliothèque d’interaction du web : un appui au centre et, autour, ce qui peut le faire : une souris, un doigt, une main, une manette, les yeux" width="100%">
</picture></p>

<p align="center">
  <a href="README.md">English</a> · <b>Français</b><br>
  <a href="#démarrer">Démarrer</a> · <a href="#points-dentrée">Points d'entrée</a> · <a href="#fait-avec">Fait avec</a> · <a href="#état-du-projet">État du projet</a> · <a href="#documentation">Documentation</a> · <a href="https://hugolmty.github.io/gesture-os/">Démo en ligne</a>
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/gesture-os"><img src="https://img.shields.io/npm/v/gesture-os?color=1F5FD1&label=npm" alt="version npm"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/licence-MIT-1F5FD1.svg" alt="licence MIT"></a>
  <img src="https://img.shields.io/badge/dependencies-0-1F5FD1.svg" alt="aucune dépendance">
  <img src="https://img.shields.io/badge/TypeScript-ESM-6F777D.svg" alt="TypeScript, modules ES">
  <img src="https://img.shields.io/badge/framework-none-6F777D.svg" alt="aucun framework">
</p>

GestureOS est la bibliothèque d'interaction du web : une seule couche de gestes pour la souris, le doigt, le stylet et la
main nue. Elle lit l'entrée brute une fois, en fait quelques gestes nommés, et propose chacun à vos fonctions par ordre de
priorité, jusqu'à ce qu'une seule le prenne. Autour de ce cœur, elle fournit sous forme de données, sans rien dessiner, ce
qu'on manipule sur un écran : des commandes et leurs raccourcis, des fenêtres flottantes, des grilles de tuiles, des menus,
un écran d'accueil avec ses applications, et le lien qui porte une vue jusqu'à l'écran voisin. TypeScript, aucune
dépendance, aucun framework.

<p align="center">
  <a href="docs/media/demo.mp4"><img src="docs/media/inputs.gif" alt="Le même projet d'électronique en 3D piloté à la souris, puis à deux doigts, puis par deux mains devant une caméra ; une bande en dessous montre quelle entrée pilote" width="100%"></a><br>
  <sub>Un projet, trois façons de le piloter : la souris, puis les doigts, puis deux mains devant une caméra (l'entrée des mains est simulée dans cette capture). <a href="docs/media/demo.mp4">Voir la vidéo entière</a>.</sub>
</p>

## Cinq familles, chacune utilisable seule

<p><picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/readme/layers-fr-dark.webp">
  <img src="docs/media/readme/layers-fr-light.webp" alt="Cinq familles : entrées, commandes, surfaces, accueil, écrans, avec les points d’entrée de chacune" width="100%">
</picture></p>

Vingt et un points d'entrée en cinq familles. Importez celui qu'il vous faut, les autres restent hors de votre bundle :
`createGestures` et `attach`, le cœur, pèsent environ 5 ko une fois compressés. Aucun module ne dessine. Il tient l'état et
les règles, et vous dessinez (ou [Mastok](https://github.com/HugoLMTY/mastok) dessine pour vous).

## Un appui, un seul preneur

Un appui devient un `tap`, un `hold`, un `drag` ou un `holdDrag`, avec les mêmes seuils partout dans votre application. Les
fonctions sont interrogées par priorité, et la première qui renvoie `true` prend le geste. Pour un glisser, elle seule
reçoit `move` et `end`. La sélection, la caméra et les outils cessent de se disputer à coups de `stopPropagation`.

```ts
import { createGestures, attach } from 'gesture-os'

const gestures = createGestures()
attach(canvas, gestures)

gestures.on('tap', (e) => {
  const part = pick(e.x, e.y)
  if (!part) return                  // not ours: lower priorities may take it
  select(part, { add: e.mods.shift })
  return true                        // ours: nobody else sees this tap
}, { id: 'part.select', label: 'Select a part' })

gestures.on('holdDrag', (e) => {
  if (e.phase === 'start') return grab(e.x0, e.y0)        // true = we own the whole drag
  if (e.phase === 'move') moveTo(e.x, e.y)
  if (e.phase === 'end') e.cancelled ? undoMove() : commitMove()
}, { id: 'part.move', label: 'Long press and drag to move a part', priority: 10 })
```

<p><picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/readme/press-fr-dark.webp">
  <img src="docs/media/readme/press-fr-light.webp" alt="Comment un appui est lu : relâché vite, c’est un tap ; s’il a bougé, un drag ; toujours appuyé à holdMs, il est tenu, puis relâché c’est un hold et s’il bouge un holdDrag ; un deuxième doigt, Échap ou une fenêtre quittée annule" width="100%">
</picture></p>

- **Un doigt n'est pas une souris.** Une tolérance plus large au toucher, un tap à deux doigts comme clic droit
  (`multiTap`), les doubles taps, Ctrl + clic sur macOS.
- **Annuler veut dire défaire.** Échap, un pointeur perdu ou une fenêtre quittée terminent un glisser avec
  `cancelled: true`.
- **Un anneau de progression sans minuterie.** `holdProgress` donne `0..1` à chaque image tant qu'un appui long est en
  attente.
- **Une aide qui ne peut pas mentir.** Chaque fonction porte un `id` et un `label`, et `describe()` les liste pour votre
  écran de raccourcis.
- **Réglé sans code.** Les valeurs par défaut, puis `gesture-os.config.json` (rechargé à chaud par le plugin Vite), puis
  les réglages de la personne.
- **Testé sans navigateur.** La lecture d'un appui est une machine à états pure, avec une horloge injectée : un appui long
  s'écrit dans un simple `node --test`.

→ [Gestes](docs/gestures.md) · [Configuration](docs/configuration.md) · [Rectangle de sélection](docs/marquee.md) · [Tests](docs/testing.md)

## Tout peut être le pointeur

Ce qui a une position et un appui pilote les mêmes fonctions : une manette, un personnage de jeu, le regard, une main
devant une caméra. Un pointeur virtuel passe par les mêmes entrées qu'une souris, donc votre application n'a aucun cas
particulier à prévoir.

```ts
import { createVirtualPointer } from 'gesture-os'

const pointer = createVirtualPointer(gestures, { targetAt: (x, y) => objectAt(x, y) })
pointer.move(player.x, player.y)   // every frame: the character is the cursor
pointer.down()                     // action key pressed
pointer.up()                       // released: a tap, or a hold if it lasted
```

- **Plusieurs curseurs.** `createPointerField` garde un pointeur par acteur derrière un seul jeu de fonctions, et marque
  chaque événement de son `e.actor`.
- **Les mains.** `gesture-os/hands` transforme les 21 points d'une main en événements nommés comme n'importe quel
  déclencheur (`hand:pinchDrag`, `offhand:fist`, `hands:spread`), depuis une webcam, un flux MJPEG ou des points envoyés
  par un autre appareil.
- **Une vue caméra.** `gesture-os/view` pilote la caméra d'une carte ou d'une scène 3D : deux doigts tiennent la scène
  (déplacer, tourner et pincer en même temps), la molette et le trackpad zooment sur le point sous le pointeur. Votre
  moteur de rendu reste le vôtre.

<p align="center">
  <img src="docs/media/character.png" alt="Un personnage de jeu dans une bulle de menu ronde, un anneau qui se referme autour de lui, et les appels du pointeur listés à côté" width="100%"><br>
  <sub>Un personnage de jeu sert de curseur : il vole dans une bulle, et sa touche d'action fait le clic. Aucune souris.</sub>
</p>

→ [Pointeur virtuel](docs/virtual-pointer.md) · [Mains](docs/hands.md) · [Vue](docs/view.md)

## Nommé une fois, lié partout

Une commande est une action qui a un nom. Ce qui la déclenche est une donnée : un geste de souris, un doigt, une touche,
une pose de main, un bouton de vos menus. Une couche plus tardive remplace la liste, et c'est ainsi qu'une personne change
un raccourci ou retire un geste.

```json
{
  "bindings": {
    "menu": ["mouse:rightClick", "touch:hold", "touch2:tap", "hand:fist", "key:Shift+F10"],
    "undo": ["key:Mod+Z", "touch3:tap"]
  }
}
```

```ts
import { createCommands, attachKeys, resolveBindings } from 'gesture-os'
import app from 'virtual:gesture-os-config'

const os = createCommands({ gestures, bindings: () => resolveBindings(app.bindings, prefs.bindings) })

os.command('menu', (e) => openMenu(e.at!), { label: 'Open the menu' })
os.command('undo', () => history.undo(), { label: 'Undo' })
attachKeys(window, os)
```

Les valeurs continues (un zoom, une luminosité, une vue éclatée) se lient de la même façon, et des conditions (`when`)
disent dans quel état un déclencheur compte.

→ [Commandes et raccourcis](docs/commands.md)

## Ce que les gens touchent, en données

Des fenêtres, des grilles, des menus, des pages, un écran d'accueil : chacun est un contrôleur qui tient l'état et les
règles, et n'écrit aucun style. Vous dessinez d'après ce qu'il vous dit, avec le framework de votre choix, ou sans.

<p><picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/brand/layout-zones-dark.svg">
  <img src="docs/media/brand/layout-zones-light.svg" alt="Les zones d’un layout : un lanceur à gauche, un rail à droite, un dock en bas avec une bande au-dessus, un panneau flottant ; sur un écran étroit, le panneau devient un tiroir" width="100%">
</picture></p>

| | |
| --- | --- |
| [**Panels**](docs/panels.md) | Des fenêtres flottantes : glisser, replier, redimensionner, épingler, aimanter, contourner ce qu'elles ne doivent pas couvrir, enregistrer et revenir en arrière. |
| [**Grid**](docs/grid.md) | Des tuiles sur des cases entières : déplacer, redimensionner, pousser les autres vers le bas, déposer depuis une réserve. La géométrie est pure, donc un serveur vérifie une disposition avec les mêmes règles. |
| [**Layout**](docs/layout.md) | Vos menus en JSON : docks, rails, bandes, tiroirs et un lanceur, pour ordinateur, tablette et téléphone. |
| [**Pages**](docs/pages.md) | Une liste de pages dont une est la page courante : suivante, précédente, retour quand personne ne touche l'écran, une piste qu'on fait glisser. |
| [**Apps**](docs/apps.md) | Des applications avec un contrat et un cycle de vie : ouvrir, mettre en pause, suspendre, incruster, et les déclencheurs qu'une application garde pour elle. |
| [**Home**](docs/home.md) | Un écran d'accueil dans un seul document : des pages de tuiles (une icône d'application ou un widget), en portrait et en paysage. |

## D'un écran au suivant

<p><picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/readme/screens-fr-dark.webp">
  <img src="docs/media/readme/screens-fr-light.webp" alt="Une vue passe le bord d’un écran vers le suivant, deux personnes voient le curseur l’une de l’autre, et un transport relie les écrans" width="100%">
</picture></p>

`handoff` déplace ou copie une vue vers un autre écran, ou la laisse passer un bord pour arriver chez son voisin. Le contenu
est le vôtre (`serialize`, `hydrate`), et les réglages, les menus et les fenêtres voyagent avec lui. `presence` met
plusieurs personnes sur une même vue : rôles, curseurs, suivi, réglages partagés, document partagé, discussion au curseur.

```ts
import { createHandoff, broadcastTransport } from 'gesture-os/handoff'

const handoff = createHandoff({ transport: broadcastTransport({ name: 'Studio tab' }), os, layout, panels })

handoff.register(boardEl, {
  kind: 'board',
  serialize: () => board.toJSON(),
  hydrate: (content) => board.load(content),
  close: () => board.hide(),             // a move only, once the other screen confirmed
})

const result = await handoff.send(target.id)   // { ok: true } or { ok: false, reason }
```

Les deux parlent à travers un seul `Transport` : les onglets d'un navigateur, un socket sur le réseau local, un chemin
direct entre deux écrans, ou le relais. Le relais est une pièce à ajouter à votre propre serveur, en HTTP simple. Ce n'est
pas un service hébergé, et les comptes restent ceux de votre application.

→ [Handoff](docs/handoff.md) · [Présence](docs/presence.md) · [Relais et transports](docs/relay.md)

## Démarrer

```sh
npm install gesture-os
```

```css
#stage { touch-action: none; }   /* the fingers go to GestureOS, not to the browser's scroll and zoom */
```

```ts
import { createGestures, attach } from 'gesture-os'

const stage = document.querySelector<HTMLElement>('#stage')!
const gestures = createGestures()
const detach = attach(stage, gestures)

gestures.on('tap', (e) => { select(e.x, e.y); return true }, { id: 'select', label: 'Select' })
gestures.on('hold', (e) => { openMenu(e.x, e.y); return true }, { id: 'menu', label: 'Context menu' })
gestures.on('drag', (e) => {
  if (e.phase === 'start') return true
  if (e.phase === 'move') pan(e.dx, e.dy)
}, { id: 'pan', label: 'Drag to pan' })

// later, when the view goes away
detach()
gestures.destroy()
```

Un navigateur récent à l'exécution, et Node 22 ou plus pour lancer les tests. Deux dépendances facultatives, seulement pour
les points d'entrée qui s'en servent : `vue` ^3.5 pour les aides `*/vue`, et `@mediapipe/tasks-vision` ^1.4 pour le
détecteur caméra de `gesture-os/hands` (chargé au premier `start()`).

Le [guide de démarrage](docs/getting-started.md) continue avec le modèle mental, les réglages et le branchement dans un
framework. Chaque dossier de [`examples/`](examples) tourne depuis un clone : `npm ci && npm run build`, `npx serve .`,
puis ouvrez `/examples/panels/`.

Sans clone, le [projet de départ](examples/starter) (Vite, TypeScript, le paquet publié) s'ouvre dans le navigateur
[sur StackBlitz](https://stackblitz.com/github/HugoLMTY/gesture-os/tree/main/examples/starter). Et si vous hésitez entre
GestureOS et Hammer.js, @use-gesture, interact.js ou les Pointer Events bruts, la page [Comparé à](docs/compare.md) les
met côte à côte (en anglais).

## Points d'entrée

| Import | Ce qu'il apporte | Demande |
| --- | --- | --- |
| `gesture-os` | Les gestes, l'adaptateur DOM, les pointeurs virtuels, la configuration, le rectangle de sélection, les commandes, les raccourcis, les touches | rien |
| `gesture-os/hands` | Du suivi des mains aux gestes : sources, poses, reconnaisseurs | `@mediapipe/tasks-vision` (facultatif) |
| `gesture-os/view` | La navigation caméra d'une carte ou d'une vue 3D : souris, doigts, molette, trackpad | rien |
| `gesture-os/vite` | Le plugin Vite de `gesture-os.config.json` (rechargement à chaud) | Vite |
| `gesture-os/virtual` | La déclaration de type du module virtuel de Vite | TypeScript |
| `gesture-os/panels` | Des fenêtres flottantes sans rendu, leurs stockages et leurs commandes | rien |
| `gesture-os/grid` | Une grille de tuiles contrôlée, et une géométrie pure pour les serveurs | rien |
| `gesture-os/layout` | Les menus en données : docks, rails, bandes, tiroirs, lanceur | rien |
| `gesture-os/pages` | Une liste de pages avec une page courante, un retour au repos, une piste à glisser | rien |
| `gesture-os/apps` | Les applications : contrat, registre, cycle de vie, incrustations, déclencheurs réservés, profils d'écran | rien |
| `gesture-os/home` | Un écran d'accueil : pages de tuiles, pages d'application, fonds | rien |
| `gesture-os/handoff` | Déplacer ou copier une vue vers un autre écran, lui faire passer un bord | rien |
| `gesture-os/presence` | Curseurs, rôles, suivi, réglages et document partagés | rien |
| `gesture-os/transport` | Le lien entre les écrans : onglets, client du relais, socket local, chemin direct | rien |
| `gesture-os/relay` | Le côté serveur (Node) : relie les écrans d'un même compte | Node |

`panels`, `grid`, `layout`, `pages`, `apps` et `home` ont chacun une entrée `/vue` (`gesture-os/panels/vue`…) avec des
aides `provide…` et `use…`, qui demande `vue`.

## Fait avec

<table>
<tr>
<td width="50%" valign="top"><img src="docs/media/teardown-tablet.png" alt="Un montage électronique en 3D zoomé avec deux doigts"><br><b>Teardown</b>, un atelier d'électronique en 3D. La souris et les doigts alternent dans la même session, sur les mêmes fonctions.</td>
<td width="50%" valign="top"><img src="docs/media/banc.png" alt="Une plaque d’essai avec un Arduino Nano, un bouton et une LED"><br><b>Le banc de Teardown</b>. Un clic ou un tap sur le bouton allume la LED dans l'essai simulé.</td>
</tr>
<tr>
<td valign="top"><img src="docs/media/connect.png" alt="Le plan 3D d’un terrain avec des fenêtres flottantes pour le chrono, les équipes et les objectifs"><br><b>Connect</b>, le plan en direct d'un terrain de jeu. Tourner, déplacer et zoomer la carte sous des fenêtres flottantes.</td>
<td valign="top"><img src="docs/media/readme/wall.webp" alt="Un écran mural qui montre une maison en 3D et la carte d’une pièce, piloté par un pouce levé"><br><b>Un mur domotique</b>. Un pouce levé tenu allume ou éteint les lumières, un poing tiré de côté change de page. L'entrée des mains est simulée dans cette capture.</td>
</tr>
<tr>
<td valign="top"><img src="docs/media/panels.png" alt="Des panneaux flottants sur un canvas"><br><b>Des panneaux flottants</b> (<a href="examples/panels">exemple</a>). Glisser, replier, redimensionner, épingler, aimanter, enregistrer la disposition ou revenir en arrière.</td>
<td valign="top"><img src="docs/media/teardown-wires.png" alt="Des fils regroupés en faisceaux entre des cartes électroniques"><br><b>Le câblage de Teardown</b>. Regrouper les fils à la souris, puis tirer un point d'un faisceau au doigt pour le faire passer ailleurs.</td>
</tr>
</table>

## Avec Mastok et AnubisUI

GestureOS lit le geste, [**Mastok**](https://github.com/HugoLMTY/mastok) dessine l'interface,
[**AnubisUI**](https://github.com/HugoLMTY/anubis-ui) lui donne vos couleurs. Trois bibliothèques open source, utilisables
seules ou ensemble.

| GestureOS décide | Mastok montre |
| --- | --- |
| où une fenêtre peut aller, à quoi elle s'aimante | `MFloat`, la fenêtre en verre |
| quelles zones et quels éléments d'un menu sont affichés | `MLayout`, les docks, les rails et les tiroirs |
| les pages, les tuiles et les applications ouvertes | `MHome`, `MPages`, `MAppStage` |
| quelle main fait quoi | `MHandsHud`, les repères et les anneaux par-dessus la page |

GestureOS ne dépend d'aucune des deux. Chaque module marche avec n'importe quel framework, ou sans.

## État du projet

GestureOS est en **0.8**, avant la 1.0. Elle tourne en production dans Teardown et sur le mur ci-dessus. Voici ce que cela
couvre, et ce que cela ne couvre pas.

- **L'API peut encore changer** d'une version mineure à l'autre. Le [journal des versions](CHANGELOG.md) dit ce qui a
  bougé. La prochaine mineure est publiée sous l'étiquette `next` (`npm install gesture-os@next`).
- **Un appui par instance.** Deux mains ou plusieurs curseurs, c'est une instance `Gestures` chacun (`createPointerField`
  s'en charge). Pincer, tourner et balayer existent pour une vue caméra (`gesture-os/view`) et pour les mains, pas encore
  comme gestes sur n'importe quel élément.
- **Des aides de framework pour Vue seulement.** Les cœurs n'ont pas de framework, donc rien ne les lie à Vue, mais la
  liaison avec React ou Svelte reste à écrire, et elle n'est pas testée ici.
- **Les mains dépendent de la caméra et de la lumière.** Les seuils sont réglés sur quelques installations. Le détecteur
  est MediaPipe : vous servez vous-même son modèle et son WASM, mais sa version 1.4.0 contient aussi un appel à une
  adresse de journalisation de Google (`odml.pa.googleapis.com`). Bloquez-le par une Content-Security-Policy `connect-src`
  si rien ne doit sortir de la page.
- **Les tests.** 136 fichiers de tests tournent avec `node --test`, sans navigateur : la lecture d'un appui, la géométrie
  et les protocoles. Ce que font un vrai doigt, une vraie caméra ou un vrai réseau se vérifie à la main, dans les
  applications.
- **La documentation technique est en anglais.**

Pas encore construit : un événement d'arrêt sur cible pour les pointeurs virtuels (les appuis `sticky` et `createGauge`
[le couvrent](docs/virtual-pointer.md#holding-without-a-button) en attendant), plusieurs pointeurs dans une même instance,
des aides de sélection pour three.js, et des commandes pour les agents d'IA par le Model Context Protocol.

**Pourquoi « OS » ?** Comme dans ROS : pas un noyau, la couche que les gens touchent. Elle fait pour un écran ce qu'un
système fait pour un ordinateur : les entrées, les fenêtres, un accueil avec ses applications, et le lien entre les écrans.

## Documentation

| | |
| --- | --- |
| [Getting started](docs/getting-started.md) | De `npm install` au premier tap, appui long et glisser |
| [Gestures](docs/gestures.md) | La lecture d'un appui, les priorités, les anneaux de progression, l'annulation |
| [Virtual pointer](docs/virtual-pointer.md) | Une manette, un personnage, le regard ; plusieurs pointeurs à la fois |
| [Hands](docs/hands.md) | Sources, poses, reconnaisseurs, les mains comme déclencheurs |
| [View](docs/view.md) | La navigation caméra à la souris, aux doigts, à la molette et au trackpad |
| [Commands and bindings](docs/commands.md) | Actions nommées, déclencheurs, conditions, valeurs continues |
| [Configuration](docs/configuration.md) | Les valeurs par défaut, le fichier JSON de l'application, les réglages de la personne |
| [Selection rectangle](docs/marquee.md) | Le calcul d'un rectangle de sélection |
| [Panels](docs/panels.md) · [Grid](docs/grid.md) · [Layout](docs/layout.md) · [Pages](docs/pages.md) | Fenêtres, tuiles, menus et pages en données |
| [Apps](docs/apps.md) · [Home](docs/home.md) | Les applications et leur écran d'accueil |
| [Handoff](docs/handoff.md) · [Presence](docs/presence.md) · [Relay](docs/relay.md) | Plusieurs écrans, plusieurs personnes |
| [Testing](docs/testing.md) | Gestes, commandes et mains dans un simple test Node |
| [API reference](docs/api.md) | Chaque export de chaque point d'entrée |
| [Compared to](docs/compare.md) | GestureOS à côté des Pointer Events, de Hammer.js, de @use-gesture et d'interact.js |

L'[accueil de la documentation](docs/README.md) ajoute un schéma de l'ensemble et une liste de recettes, et
[`SPEC.md`](SPEC.md) fait foi pour le comportement.

## Avec un agent de code

Le paquet livre un skill, [`skill/SKILL.md`](skill/SKILL.md), avec les règles qu'un agent doit suivre avant d'ajouter un
geste : passer par `on()`, lire `describe()` d'abord pour éviter les recouvrements, garder les seuils dans la
configuration, ne renvoyer `true` que s'il prend le geste. Copiez-le dans le dossier de skills de votre agent (pour Claude
Code, `.claude/skills/gesture-os/`).

## Soutenir

GestureOS est gratuite et sous licence MIT. Si elle vous a évité d'écrire une minuterie d'appui long de plus, vous pouvez
m'offrir un café : il paie le temps passé sur les nouveaux modules, la documentation et les démos.

<a href="https://ko-fi.com/hugolmty"><img src="docs/media/brand/kofi-button.svg" height="44" alt="Soutenir GestureOS sur Ko-fi" /></a>

Mettre une étoile au dépôt, signaler un bug ou montrer ce que vous avez construit avec aide tout autant.

## Contribuer

GestureOS est un projet personnel, mené à côté du reste, et pour l'instant je garde la main sur le code : les pull
requests extérieures ne sont pas encore acceptées. Les tickets sont les bienvenus, pour un bug, une question ou une idée.
Et vous êtes libre de forker le projet : il est sous licence MIT. Dans un fork, [`SPEC.md`](SPEC.md) fait foi pour le
comportement, et `npm test && npm run typecheck && npm run build` vérifie un changement. [`CONTRIBUTING.md`](CONTRIBUTING.md)
(en anglais) donne l'installation et où se trouve quoi.

## Publier

Une version se publie par une pull request qui monte `version` dans `package.json` et range les notes *Unreleased* du
journal sous ce numéro : une fois fusionnée sur `main`, le workflow publie sur npm, étiquette le commit et crée la release
GitHub. La prochaine mineure vit sur la branche `next` et sort en versions candidates sous l'étiquette `next`. Toute la
procédure est dans [Publishing](docs/publishing.md).

## Licence

[MIT](LICENSE)
