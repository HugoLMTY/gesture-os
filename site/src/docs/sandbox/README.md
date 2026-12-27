# The sandbox: writing a brick

A brick is one block of the library as the sandbox installs it: `bricks/<id>.ts`, whose default export is a `Brick`
(`contract.ts`). Adding the file is all there is to do, plus its place in `ORDER` if it matters: the page, the tests and
the scripts read the folder. `bricks/gestures.ts` is the model of a block on its own, `bricks/presence.ts` of one that
talks to other screens.

```ts
const brick: Brick = {
  id: 'presence',                    // also in the address: lower case and `-`
  title: { en: 'Presence', fr: 'Présence' },
  summary: { en: 'One sentence.', fr: 'Une phrase.' },
  family: 'screens',
  module: 'presence',                // its reference page, which then links here
  guide: 'presence.md',              // linked from the project's README
  needs: ['link'],                   // `link` is the one transport the screens blocks share
  core: () => ({ files, imports, start, markup, css, tryIt }),
  mastok: () => ({ files, imports, markup, css, tryIt }),
}
```

## Rules

- The brick's code is in files of its own (`src/<id>.ts`, `src/zones/<Name>Zone.vue`) that export one thing to call or
  draw. The shared files only name it: taking a block out is removing its file and those lines.
- Write what a careful reader would keep: short, typed, no `any`, cleanup where there is a lifecycle, a comment only for
  a why, screen texts in English. Only documented calls, checked against `../../../../src`, not from memory.
- With mastok, its component when one exists; else the same gesture-os calls in a Vue component. The components are
  those of the version in `site/package.json`.
- Ids and classes in the markup start with the brick's id. Colours come from the project's variables (`base.ts`), touch
  targets are at least 44 px, and `touch-action: none` goes where the guide asks for it.
- A card is `<section class="zone" id="<id>">` with an `h2`, `.zone-body` and `.zone-note`.
- Never import `./link` without `needs: ['link']`, and never close its transport: others share it.
- An object two blocks share lives in a small module of its own, which the owning brick contributes in both flavours:
  `src/link.ts` (`link`), `src/screen-handoff.ts` (`handoff`, also used by `notes`), `src/tracker.ts` (`hands`, only when
  `commands` is there too, which binds its gestures).
- `.zone button { min-height: 44px; min-width: 44px }` (`base.ts`) reaches a Mastok component's own buttons too, and
  outweighs a single class of theirs.
- Say in `tryIt` what to do and what is then seen.

## Checking

```sh
npm test                                            # compose and zip, every selection composed
node scripts/sandbox-check.mjs --only presence      # vue-tsc on the projects, against ../src
node scripts/sandbox-run.mjs --tabs 2 presence presence~mastok presence~relay
```

`sandbox-run.mjs` fails on any console or page error. A brick is only used as a person would if it has a probe in that
script: add one (`probes.<id>`) with the brick.
