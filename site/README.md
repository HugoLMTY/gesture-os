# The public page

A page for everyone: what GestureOS and [mastok](https://github.com/HugoLMTY/mastok) make possible, told as a day in
five animated moments, then a gallery of [AnubisUI](https://hugolmty.github.io/anubis-ui/) themes and two real demos. It
ends with a block for developers. In French and in English. It says the same thing as the repository's README, in the
same order: the promise over the title, the three subjects the library is written for (`src/Beyond.vue`: spatial
computing, people together on one canvas, a view from one screen to the next, each with a small scene that plays in a
loop at the head of its card (`src/stage/Mini.vue`, `src/scenes/beyond/`) and pointing at the hour of the day or the
demo that shows it, and a line on what ships today), the projects that run on it before the code (`src/Built.vue`,
the first four cards of the Community page). When the README's promise or order changes, change them here too. A ruler of time runs down the left of the day (`src/DayRail.vue`):
a node at each moment's hour, and a marker that the scroll carries down the window with the time and that merges with
each hour, stays on it while that hour is on screen, then springs back to its place.

```sh
cd site
npm install
npm run dev
```

- `src/Page.vue` and `src/content.ts`: the texts.
- The people of a moment (`people` in `src/content.ts`, one file per hour in `src/people/`, buttons styled in
  `src/css/people.scss`): one button per person under its text. Each person is another use of the hour's block, in
  another place, with a scene of their own: the first plays the moment's scene (`src/scenes/<Name>Scene.vue`), the others
  a scene loaded when chosen (`src/scenes/<hour>/`), and each scene has its sheet, `src/css/day-<name>.scss`. A scene
  exports its `score` (`beats`, `rest`, `pace`, `close`); the people file repeats it for a scene that is loaded later,
  and `src/people/people.test.ts` checks the two agree.
  In a wide and tall enough window (`src/css/day-frame.scss`) the scene sits in a framed panel, the people are tabs on
  its top edge and the chosen one's line is at their right.
- `src/scenes/`: one drawing per scene. A scene is a list of beats played in a loop (`src/stage/beats.ts`), and CSS does
  the motion between two beats. It stops off screen, on the pause button and with reduced motion.
- `src/css/ground.scss`: the grounds, a dot or line grid over a light grain (noise in an inline SVG, gone when more
  contrast is asked for).
- `src/stage/motion.ts`: blocks that rise into the window, parallax with the scroll and reactions to the mouse. With
  `v-rise` on the page, the children of every section and of the footer (and, in place of one marked `data-rise-group`,
  its own children) come up from below their place while they enter the window, tied to the scroll position: a title
  first, its text, then the big block from furthest (less on a phone). What is in the window at the top of the page does
  not rise, and everything is in place at its end. It writes `--rise`, and `--mx`, `--my`, `--mon` (the
  mouse is over the stage: the lamp of 21:00 goes to it) and `--sy` on what is on screen (`--hx`, `--hy`, `--lit` on the
  hero, for its dots), and the end of `src/css/page.scss` decides what moves and how far (classes `d-z1` to `d-z4`, from
  the back to the front; `d-scenery` for what stays anchored: a third of the mouse's travel sideways, a quarter up and
  down). One frame loop, stopped when nothing moves. Off with reduced motion (nothing listens) and with
  the pause button (everything eases back); no mouse effect on touch.
- `src/themes/`: the AnubisUI section. A theme is six colours, a corner radius and a font (`themes.ts`), and `palette.ts`
  works out the other colours, readable in light and in dark. The themes are one row that scrolls sideways
  (`Themes.vue`): it keeps the theme of the tour in view until someone moves it or picks a theme. A choice (theme, colour,
  light or dark, corners, font, continuous corners) is laid over the whole page (`Page.vue`, on `body`; every corner of
  the interface is a part of `--k-radius`), without being stored as the visitor's preference; the drawn scenes keep their
  own corners and lettering. "Give the page its colours back" undoes it.
- `community/index.html` and `src/community/`: the second page, `community/`. Its list comes from the npm packages that
  carry the keyword of `config.ts`, read when the site is built (`community-vite.ts`): `featured.json` and `hidden.json`
  pick or hide one, `SITE_COMMUNITY=off` skips npm, `SITE_COMMUNITY_FIXTURE=answer.json` previews a saved answer. The
  examples to copy are two small linked screens (`Walls.vue`): the applications in `src/community/apps/`, the page of
  widgets, the arranging and the sticky notes sent across in `src/community/walls/`, one short file per idea. `npm test`
  covers the reading of npm's answer.
- `src/community/projects/`: the cards of "Built with GestureOS", one JSON file per project and `order.json`, read at
  build by `skill/card/card.mjs`; the screens of their `images` go in `public/community/projects/`. A wrong card stops the build
  (`docs/community.md`, "Show your project").
- `src/dev/`: the block for developers: the README's promise, its install command, its quick start (two handlers and a
  priority), its links and its five families.
- `docs/index.html` and `src/docs/`: the third page, `docs/`, the API reference. A page per entry point of the package and a
  page per export. What is read from the library's own sources (`../src`: signatures, parameters, members, events, the
  comments) is written to `src/generated/api.json` by `scripts/api.mjs` (`npm run api`, run by `dev`, `build` and
  `test`; not committed); what is written by hand (titles, summaries in both languages, groups, examples) is one file
  per entry in `src/docs/modules/`, of the shape `src/docs/contract.ts` gives. `npm test` checks that every name those
  files use exists, and that every import of an example is a real export.
- `src/docs/sandbox/`: the sandbox of the reference (`#/sandbox`, `#/sandbox/presence+handoff~mastok`): tick blocks,
  get the files of a small Vite project where they are installed, created and wired, with or without mastok, linked
  through the browser's tabs or a relay. The blocks are the files of `bricks/` (how to write one: its
  [README](src/docs/sandbox/README.md)); `compose.ts` writes the project and `zip.ts` the download, both pure and
  tested. `npm run typecheck` ends with `node scripts/sandbox-check.mjs`, which type-checks every block alone, every pair
  and all of them against `../src`; `node scripts/sandbox-run.mjs` builds projects and uses them in a real browser (it
  needs Playwright installed globally, so it is not in CI).
- `src/demos/`: the real components, taken from npm (`mastok`, `gesture-os`), not from this repository's `src/`.
- `src/demos/hands/`: "Use my hand". Nothing of it, nor the model (`public/mediapipe/`, 7.8 MB, committed) nor the
  engine (`mediapipe-vite.ts` copies it from `@mediapipe/tasks-vision`), is loaded before the button is pressed. In
  development, `__siteHand({ x: 0.5, y: 0.5, pose: 'pinch' })` in the console draws a hand (`open`, `fist`, `pinch`;
  `null`: none), one call every 70 ms or so, once the camera is on.
- **Nothing leaves the page**: `tasks-vision` sends usage metrics to Google on its own; the build empties that address
  and the `Content-Security-Policy` of `index.html` lets scripts reach this site only. Check both when it is updated.

`.github/workflows/site.yml` puts it online from `main`: https://hugolmty.github.io/gesture-os/

## Link preview

The card a shared link shows, and the tags of `index.html` that point to it. The address of the site is set in one place,
`VITE_SITE_URL` in [`.env`](.env) (with its trailing slash).

`public/og.png` (drawn by `og/card.html`) and `public/apple-touch-icon.png` (from the favicon) are committed. To make
them again, after a change of address, text or favicon: `npm run og` (needs Playwright installed globally,
`npm i -g playwright && playwright install chromium`; it is not a dependency of the site).
