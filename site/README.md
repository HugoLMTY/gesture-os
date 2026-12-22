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
- `src/demos/hands/`: "Use my hand". Nothing of it, nor the model (`public/mediapipe/`, 7.8 MB, committed) nor the
  engine (`mediapipe-vite.ts` copies it from `@mediapipe/tasks-vision`), is loaded before the button is pressed. In
  development, `__siteHand({ x: 0.5, y: 0.5, pose: 'pinch' })` in the console draws a hand (`open`, `fist`, `pinch`;
  `null`: none), one call every 70 ms or so, once the camera is on.
- **Nothing leaves the page**: `tasks-vision` sends usage metrics to Google on its own; the build empties that address
  and the `Content-Security-Policy` of `index.html` lets scripts reach this site only. Check both when it is updated.

`.github/workflows/site.yml` puts it online from `main`: https://hugolmty.github.io/gesture-os/
