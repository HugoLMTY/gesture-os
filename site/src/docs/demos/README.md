# Live examples: writing a harness

An example of `docs/examples/<guide>/<name>.ts` runs on the reference page when `demos/<guide>/<name>.ts` exists here.
Adding that file is all there is to do: nothing shared is edited (files are found by their place). With a
`<name>.mastok.vue` beside the example, the Mastok variant runs too, from the same harness.

The example's own file runs, unchanged. A harness only brings what the page around it brings: **never copy the
example's visible code into one**. An example without a harness stays code only.

```ts
import { defineDemo } from '../define'

export default defineDemo({
  height: 360,                          // px, written as a number
  html: '<div id="board"></div>',       // or (stage) => string, with stage.t('en', 'fr')
  css: `#board { position: relative; height: 100% }`,
  ambient: (stage) => ({ board: stage.root.querySelector('#board'), save: (x) => stage.say('save()') }),
  ready: (stage, module) => {},         // after the example ran; `module` is what it exports
  mastok: { height: 480, css: '' },     // optional: html, css (added), ambient, ready, props, app, inherit; or `false`
})
```

- `ambient` gives every name the example's hidden part `declare`s, variant by variant (`mastok.ambient` else `ambient`).
  It must **return an object written out** (`{ a, b: … }`): no spread, no variable; the test reads it without running.
- `stage.say(text)` shows a line under the demo; `console.log` from the example shows there too. The line has a row of
  its own, 36 px added to the frame: your `height` is the demo's alone. The row is there from the start when the harness
  calls `say` or the example calls `console.log`, and appears at the first line otherwise. `log: true` or `log: false`
  says otherwise.
- A `mastok` part without its own `ambient` or `ready` takes the GestureOS variant's. When that is meant, write
  `inherit: true` in the part; without it `npm run dev` warns in the console of the Mastok demo.
- `gos: false` is the mirror of `mastok: false`, for an example with nothing to try without Mastok (a file that draws
  nothing): the card runs the demo only when "GestureOS × Mastok" is chosen and shows the code alone otherwise. It needs
  a `.mastok.vue`. No GestureOS `html` or note is needed; `css`, `ambient`, `ready` and `height` at the top still serve
  as the Mastok variant's defaults.
- A card far out of view for a few seconds loses its frame and loads it again when it comes back near: what was done in
  it starts over, except what the example saves. A frame that has focus or is under the pointer is kept.
- The element the component is mounted in always carries `data-demo-mount`, whether your `html` has one or not.
- Colours come from the tokens of `src/css/theme.css` (`--foreground`, `--card`, `--border`, `--primary`…): both themes.
- Texts of your own go in both languages with `stage.t`.

## Run and test

```sh
npm run dev         # http://localhost:5199/docs/stage.html?live=grid/minimal&variant=gos&lang=fr&theme=dark
npm test            # every harness: its example exists and every declared name is supplied
npm run typecheck   # harnesses see gesture-os as this repository's src/
npm run build && npm run preview
```

`body[data-ready]` is set once the demo runs (handy for a script); `.stage-error` holds what went wrong.
Check both variants, both themes, and a width of 360 px (the frame is then about 326 px wide).

## Pitfalls

- The stage runs on `src/`, the rest of the site on the published `gesture-os` (dev serves everything on `src/`).
  `npm run build` is two builds for that: `vite build`, then `vite build --mode stage`.
- Names are taken once, when the example starts: give a value that changes as an object with getters (see
  `marquee/minimal.ts`, boxes in client pixels).
- Elements the Mastok component renders do not exist when `ambient` runs: use `ready`.
- Mastok marks tiles `data-mhm-tile`, gesture-os's own stages `data-gos-grid-tile` / `data-gos-home-tile`.
- `gesture-os/home` turns its grid in a landscape frame (columns and rows swap): that is the library, not a bug.
- A component with a height of its own (`style="height: 480px"`) needs a frame of that height plus 32 px of padding.
- What an example saves in `localStorage` is kept per demo and per variant, and cleared by Reset.
- Not covered yet: `virtual:gesture-os/config` (the Vite plugin is not in the build), Node examples (`server.ts`), and
  MediaPipe's files (the build serves them at `../mediapipe/wasm/` from the stage page; give that path or check).
