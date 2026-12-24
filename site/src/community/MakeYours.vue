<!-- Three steps to publish an application, and three to show a project. -->
<template>
  <section id="make" class="d-try c-make">
    <h2>{{ fr ? 'Faites la vôtre' : 'Make yours' }}</h2>
    <p>{{ fr ? 'Une application est un objet : un nom, une icône et une fonction qui dessine.' : 'An application is one object: a name, an icon and a function that draws.' }}</p>

    <ol class="c-steps">
      <li v-for="(step, i) in steps" :key="i">
        <h3><span class="c-steps__number" aria-hidden="true">{{ i + 1 }}</span>{{ step.title }}</h3>
        <p>{{ step.text }}</p>
        <pre class="c-code" tabindex="0" :aria-label="step.label"><code>{{ step.code }}</code></pre>
      </li>
    </ol>

    <div class="d-actions">
      <a class="d-cta" :href="`${REPO}/tree/main/examples/app-template`" target="_blank" rel="noopener">{{ fr ? 'Partir du modèle' : 'Start from the template' }}</a>
      <a class="d-cta d-cta--quiet" :href="`${REPO}/blob/main/docs/community.md`" target="_blank" rel="noopener">{{ fr ? 'Le guide (en anglais)' : 'The guide' }}</a>
      <a class="d-cta d-cta--quiet" :href="`${REPO}/blob/main/docs/apps.md`" target="_blank" rel="noopener">{{ fr ? 'Le contrat d’une application (en anglais)' : 'The application contract' }}</a>
    </div>
    <p class="c-next">{{ fr ? 'Pour l’instant, seules les applications peuvent être publiées. Les widgets viendront ensuite.' : 'Only applications can be published for now, and widgets will come later.' }}</p>

    <h3 id="show" class="c-show">{{ fr ? 'Montrez votre projet' : 'Show your project' }}</h3>
    <p>{{ fr ? 'Un projet construit avec GestureOS a sa fiche : un fichier JSON, relu avant d’être publié.' : 'A project built with GestureOS has its card: one JSON file, reviewed before it goes online.' }}</p>
    <ol class="c-steps c-steps--show">
      <li v-for="(step, i) in showSteps" :key="i">
        <h4><span class="c-steps__number" aria-hidden="true">{{ i + 1 }}</span>{{ step.title }}</h4>
        <p>{{ step.text }}</p>
        <pre v-if="step.code" class="c-code" tabindex="0" :aria-label="step.label"><code>{{ step.code }}</code></pre>
      </li>
    </ol>
    <div class="d-actions">
      <a class="d-cta d-cta--quiet" :href="`${REPO}/blob/main/docs/community.md#show-your-project`" target="_blank" rel="noopener">{{ fr ? 'Le guide des fiches (en anglais)' : 'The guide to cards' }}</a>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { locale } from '../shell/prefs'
import { KEYWORD } from './config'
import { REPO } from './links'
import { COUNTER } from './sample'

const fr = computed(() => locale.value === 'fr')

const MANIFEST = `{
  "name": "my-gesture-app",
  "keywords": ["${KEYWORD}"],
  "peerDependencies": { "gesture-os": ">=0.9.0-rc.8 <1" }
}`
const PUBLISH = `npm run build
npm publish`

const TOOL = 'node node_modules/gesture-os/skill/card/card.mjs'
const INSTALL = `cp -r node_modules/gesture-os/skill/card .claude/skills/gesture-os-card
${TOOL} scan`
const CHECK = `${TOOL} shots http://localhost:5173/
${TOOL} check`

const showSteps = computed(() =>
  fr.value
    ? [
        { title: 'Installez le skill', text: 'Votre agent sait alors écrire la fiche. Sans agent, scan en affiche un brouillon.', label: 'Commandes d’installation et de scan', code: INSTALL },
        { title: 'Écrivez et vérifiez la fiche', text: 'gesture-os.card.json, à la racine du projet. shots prend ses écrans, avec le Playwright du projet.', label: 'Commandes de capture et de vérification', code: CHECK },
        { title: 'Proposez-la', text: 'Ouvrez une issue sur gesture-os avec la fiche et ses écrans. Un mainteneur la relit et l’ajoute.', label: '', code: '' },
      ]
    : [
        { title: 'Install the skill', text: 'Your agent then knows how to write the card. Without an agent, scan prints a draft.', label: 'Install and scan commands', code: INSTALL },
        { title: 'Write and check the card', text: 'gesture-os.card.json, at the root of the project. shots takes its screens, with the project’s Playwright.', label: 'Screenshot and check commands', code: CHECK },
        { title: 'Propose it', text: 'Open an issue on gesture-os with the card and its screens. A maintainer reviews it and adds it.', label: '', code: '' },
      ],
)

const steps = computed(() =>
  fr.value
    ? [
        { title: 'Écrivez l’application', text: 'Elle dessine dans l’élément qu’on lui donne, et range tout en partant. Ce compteur marche tel quel.', label: 'Exemple d’application', code: COUNTER },
        { title: 'Ajoutez le mot-clé', text: 'Dans package.json. C’est lui qui met le paquet sur cette page.', label: 'Extrait de package.json', code: MANIFEST },
        { title: 'Publiez', text: 'La page est reconstruite chaque jour : votre paquet y arrive sans rien demander.', label: 'Commandes de publication', code: PUBLISH },
      ]
    : [
        { title: 'Write the application', text: 'It draws in the element it is given, and cleans up when it leaves. This counter works as it is.', label: 'Sample application', code: COUNTER },
        { title: 'Add the keyword', text: 'In package.json. It is what puts the package on this page.', label: 'Part of package.json', code: MANIFEST },
        { title: 'Publish', text: 'The page is rebuilt every day: your package shows up without asking anyone.', label: 'Publishing commands', code: PUBLISH },
      ],
)
</script>
