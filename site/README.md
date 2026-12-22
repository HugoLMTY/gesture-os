# The public page

A page for everyone: what GestureOS and [mastok](https://github.com/HugoLMTY/mastok) make possible, told as a day in
five animated moments, then a gallery of [AnubisUI](https://hugolmty.github.io/anubis-ui/) themes and two real demos. It
ends with a block for developers. In French and in English.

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
- `src/dev/`: the block for developers, with its install command and code sample.
- `src/demos/`: the real components, taken from npm (`mastok`, `gesture-os`), not from this repository's `src/`.

`.github/workflows/site.yml` puts it online from `main`: https://hugolmty.github.io/gesture-os/
