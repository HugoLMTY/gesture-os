# Contributing

GestureOS is a side project, and for now I keep the code in my own hands: **pull requests from outside are not accepted
yet**. What helps today:

- an issue, for a bug, a question or an idea;
- a fork: the project is MIT-licensed, so take it where you need it;
- telling what you built with it.

The rest of this page is for working on the code in a fork. It is also how the repository itself is worked on.

## Set up

Node 22.18 or newer (CI uses Node 24): the tests run the TypeScript sources directly.

```sh
git clone https://github.com/HugoLMTY/gesture-os.git
cd gesture-os
npm ci
```

`npm ci` also builds `dist/`.

## Check a change

```sh
npm run typecheck
npm test
npm run build
```

CI runs the type check and the tests on this repository's branches. To run one test file: `node --test test/press.test.ts`.

If you changed the public page (`site/`), run these too:

```sh
cd site
npm ci
npm run typecheck
npm run build
```

## Where things are

| Path | Content |
| --- | --- |
| `src/` | the library; most subfolders are one entry point (`src/grid/` is `gesture-os/grid`) |
| `test/` | tests, run by `node --test`, without a browser ([testing guide](docs/testing.md)) |
| `docs/` | one guide per feature, and the [API reference](docs/api.md) |
| `docs/examples/` | the code examples of the guides and of the site's reference, one compiled file each |
| `examples/` | runnable pages; they import `dist/`, so build first, then serve the repository root (`npx serve .`) |
| `site/` | the public page, not published to npm |
| `skill/` | the instructions for AI coding agents, shipped in the package |

## Behaviour and API

- [`SPEC.md`](SPEC.md) is the source of truth for the behaviour. If your change alters it, change the spec in the same
  change.
- A change to the API comes with its documentation: the feature's guide in `docs/` and its line in
  [`docs/api.md`](docs/api.md).
- A change of behaviour comes with a test.
- A code block between `<!-- example: … -->` and `<!-- /example -->` in a guide is written from
  `docs/examples/`: edit the file, then run `npm run docs:examples`. In a file, everything up to the `// ---8<---` line
  is not shown. A `.mastok.vue` file beside it is the Mastok variant; `npm run typecheck` in `site/` compiles those.
- The package has no runtime dependency. `vue` and `@mediapipe/tasks-vision` are optional peers, used only by the entry
  points that need them.
- Add a line about your change to [`CHANGELOG.md`](CHANGELOG.md), under an *Unreleased* heading at the top (create it if
  it is not there). Do not change `version` in `package.json` unless you are preparing a release.

## Branches and releases

The current version lives on `main`. Work for the coming minor version goes to the branch `next`, which carries a release
candidate.

A release is a `version` bump: once a version that is not yet on npm is merged into `main`, the workflow publishes it,
tags it and creates the GitHub release. The details are in [Publishing](docs/publishing.md).

## Reporting a bug

Use the bug report form. What helps most:

- the version of `gesture-os`;
- the browser, the device and the input (mouse, touch, pen, gamepad, hands);
- the smallest code that shows the problem, and the steps;
- what you expected, and what happened instead.

For a security problem, do not open an issue: see [`SECURITY.md`](SECURITY.md).
