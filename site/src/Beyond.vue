<!-- What the library is for, said before the day shows it: an interface is no longer one person, one mouse and one screen. -->
<template>
  <section id="beyond" class="d-beyond" tabindex="-1">
    <h2>{{ fr ? 'Spatial, partagé, d’un écran au suivant.' : 'Spatial, shared, from one screen to the next.' }}</h2>
    <p>{{ fr
      ? 'Une interface, ce n’est plus une personne, une souris et un écran. GestureOS est écrite pour ce qui les remplace.'
      : 'An interface is no longer one person, one mouse and one screen. GestureOS is written for what replaces it.' }}</p>
    <ul class="d-beyond__three" data-rise-group>
      <li v-for="p in pillars" :key="p.to">
        <Mini class="d-beyond__scene" :scene="p.scene" :beats="p.score.beats" :rest="p.score.rest" />
        <span class="d-beyond__mark"><component :is="p.icon" :size="24" aria-hidden="true" /></span>
        <h3>{{ p.title }}</h3>
        <p>{{ p.text }}</p>
        <a :href="`#${p.to}`" @click.prevent="go(p.to)">{{ p.see }}<ArrowDown :size="16" aria-hidden="true" /></a>
      </li>
    </ul>
    <p class="d-beyond__today">{{ fr
      ? 'GestureOS tient l’état et les règles, mastok les dessine. Aujourd’hui\u00a0: les mains, la présence et le passage d’un écran à l’autre sont dans la version 0.8. Les pages libres, où plusieurs applications partagent une page, sont expérimentales et arrivent avec la 0.9. Le regard est une idée documentée, pas encore un suivi, et il n’y a pas encore d’adaptateur pour un casque.'
      : 'GestureOS holds the state and the rules, mastok draws them. Today: hands, presence and the move from one screen to the next are in version 0.8. Free pages, where several applications share one page, are experimental and come with 0.9. Gaze is a documented idea, not a tracker yet, and there is no headset adapter yet.' }}</p>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { ArrowDown, MonitorSmartphone, Move3d, Users } from '@lucide/vue'
import NextScene, { score as next } from './scenes/beyond/NextScene.vue'
import SharedScene, { score as shared } from './scenes/beyond/SharedScene.vue'
import SpatialScene, { score as spatial } from './scenes/beyond/SpatialScene.vue'
import { go } from './shell/go'
import { locale } from './shell/prefs'
import Mini from './stage/Mini.vue'

const fr = computed(() => locale.value === 'fr')

// `scene` plays at the head of the card. `to` is a block of the page that shows it: an hour of the day (Day.vue) or the real demo (Page.vue).
const pillars = computed(() =>
  fr.value
    ? [
        {
          icon: Move3d,
          scene: SpatialScene,
          score: spatial,
          to: 'at-1400',
          title: 'Informatique spatiale',
          text: 'Un appui peut venir d’une main dans l’air, d’une manette ou d’un personnage de jeu, pas seulement d’une souris. Et les écrans savent où sont leurs voisins\u00a0: ce qu’on lance vers la droite arrive sur l’écran de droite.',
          see: 'À voir à 14:00',
        },
        {
          icon: Users,
          scene: SharedScene,
          score: shared,
          to: 'at-1000',
          title: 'Ensemble sur un même canvas',
          text: 'Le curseur de chacun bouge en direct sur la même vue. On voit qui est là, on suit la vue de quelqu’un, on laisse un mot au curseur. Une fenêtre que l’un déplace bouge chez les autres.',
          see: 'À voir à 10:00',
        },
        {
          icon: MonitorSmartphone,
          scene: NextScene,
          score: next,
          to: 'handoff',
          title: 'D’un écran au suivant',
          text: 'Tirez une vue jusqu’au bord\u00a0: elle continue sur l’écran d’à côté, avec son contenu, ses fenêtres et ses réglages. On la déplace, ou on en laisse une copie.',
          see: 'À essayer plus bas',
        },
      ]
    : [
        {
          icon: Move3d,
          scene: SpatialScene,
          score: spatial,
          to: 'at-1400',
          title: 'Spatial computing',
          text: 'A press can come from a hand in the air, a gamepad or a game character, not only from a mouse. And screens know where their neighbours stand: what you throw to the right lands on the screen to the right.',
          see: 'See it at 14:00',
        },
        {
          icon: Users,
          scene: SharedScene,
          score: shared,
          to: 'at-1000',
          title: 'Together on one canvas',
          text: 'Everyone’s pointer moves live on the same view. You see who is there, follow someone’s view, leave a word at the cursor. A window one person drags moves for the others.',
          see: 'See it at 10:00',
        },
        {
          icon: MonitorSmartphone,
          scene: NextScene,
          score: next,
          to: 'handoff',
          title: 'From one screen to the next',
          text: 'Drag a view to the edge and it carries on next door, with its content, its windows and its settings. Move it, or leave a copy behind.',
          see: 'Try it further down',
        },
      ],
)
</script>
