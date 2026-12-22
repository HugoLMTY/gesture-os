<!-- Three steps to publish an application. -->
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
    <p class="c-next">{{ fr ? 'Les widgets viennent ensuite.' : 'Widgets come next.' }}</p>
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
