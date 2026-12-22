# The public page

A page for everyone, without code: what GestureOS and [mastok](https://github.com/HugoLMTY/mastok) make possible, told
as a day in five animated moments, then a gallery of [AnubisUI](https://hugolmty.github.io/anubis-ui/) themes and two
real demos. In French and in English.

```sh
cd site
npm install
npm run dev
```

- `src/Page.vue` and `src/content.ts`: the texts.
- `src/scenes/`: one drawing per scene. A scene is a list of beats played in a loop (`src/stage/beats.ts`), and CSS does
  the motion between two beats. It stops off screen, on the pause button and with reduced motion.
- `src/themes/`: the AnubisUI section. A theme is six colours, a corner radius and a font (`themes.ts`), and `palette.ts`
  works out the other colours, readable in light and in dark.
- `community/index.html` and `src/community/`: the second page, `community/`. Its list comes from the npm packages that
  carry the keyword of `config.ts`, read when the site is built (`community-vite.ts`): `featured.json` and `hidden.json`
  pick or hide one, `SITE_COMMUNITY=off` skips npm, `SITE_COMMUNITY_FIXTURE=answer.json` previews a saved answer. The
  three house applications are in `src/community/apps/`. `npm test` covers the reading of npm's answer.
- `src/community/projects/`: the cards of "Built with GestureOS", one JSON file per project and `order.json`, read at
  build by `skill/card/card.mjs`; the screens of their `images` go in `public/community/projects/`. A wrong card stops the build
  (`docs/community.md`, "Show your project").
- `src/demos/`: the real components, taken from npm (`mastok`, `gesture-os`), not from this repository's `src/`.

`.github/workflows/site.yml` puts it online from `main`: https://hugolmty.github.io/gesture-os/
