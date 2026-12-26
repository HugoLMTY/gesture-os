<div align="center">

<img src="media/brand/icons/apps.svg" width="72" alt="" />

# Community applications

**An application is an npm package that exports one object. Publish it, and it shows up on the Community page.**

<code>"keywords": ["gesture-os-app"]</code>

[What it is](#what-it-is) · [The package](#the-package) · [Good manners](#good-manners) · [Installing one](#installing-one) · [The Community page](#the-community-page) · [Show your project](#show-your-project) · [Not there yet](#not-there-yet)

</div>

---

The [Community page](https://hugolmty.github.io/gesture-os/community/) lists applications that other people made with
`gesture-os/apps`. It needs nothing new from the library: an application is already a portable object, so anyone can
publish one on npm.

## What it is

A community application is an npm package that exports an [`AppDefinition`](apps.md#the-contract): an `id`, a `name`, an
`icon` and a `mount(el, ctx)` that draws into the element it is given and returns an instance with at least `unmount()`.
The lifecycle (pause, resume, suspend and the state that comes back) is the one of [Apps](apps.md#lifecycle).

Start from [`examples/app-template/`](../examples/app-template/): a small, complete application with its demo host. The
examples that run on the page are short files too: three applications, each one file in
[`site/src/community/apps/`](../site/src/community/apps/), and in
[`site/src/community/walls/`](../site/src/community/walls/) two linked screens that hold them as widgets and icons, with
sticky notes sent from one to the other.

## The package

```json
{
  "name": "my-gesture-app",
  "type": "module",
  "keywords": ["gesture-os-app"],
  "exports": { ".": { "types": "./dist/index.d.ts", "default": "./dist/index.js" } },
  "files": ["dist"],
  "peerDependencies": { "gesture-os": ">=0.9.0-rc.8 <1" }
}
```

- **`keywords`** must contain `gesture-os-app`: it is what lists the package.
- **`gesture-os` is a peer dependency** (and a development one to build), so a host never gets two copies of it. An
  application usually only imports its types: `import type { AppDefinition } from 'gesture-os/apps'`.
- **`exports`** points at built JavaScript and its types. Export the definition as the default, and by name.
- Give the definition an `id` that is unlikely to meet another one (`[a-z0-9][a-z0-9-]{0,31}`): a registry holds one
  application per id.
- Publish with `npm publish` (add `--access public` for a scoped name).

## Good manners

- Draw only in the element you were given. No `document.body`, no full-screen layer of your own.
- Ask `ctx.box()` for your size, never `window.innerWidth`: an application may be a small window on a wall.
- `pause` stops timers and animations; `resume` restarts them.
- `unmount` leaves nothing behind: timers, listeners, observers, elements, styles.
- Take the host's colours from CSS variables (`var(--foreground, …)`), so you fit a light and a dark screen.
- Respect `prefers-reduced-motion`.
- No network unless the person expects it. Say what you send, and what you store.
- Keep what `snapshot()` returns small and made of JSON values.

## Installing one

A package is code that runs in your page, with everything your page can do. **Read it before you install it.**

```sh
npm install my-gesture-app
```

<!-- example: community/install -->
```ts
import { createApps } from 'gesture-os/apps'
import app from 'my-gesture-app'

const apps = createApps({
  box: (_run, el) => ({ width: el?.offsetWidth ?? 0, height: el?.offsetHeight ?? 0, landscape: (el?.offsetWidth ?? 0) >= (el?.offsetHeight ?? 0) }),
})
apps.register(app)
```
<!-- /example -->

Then open it (`apps.open(app.id)`), or put it on a [home screen](home.md) as an `app` tile of the document:

<!-- example: community/tile -->
```ts
const tile: HomeTile = { id: 'my-app', type: 'app', ref: 'my-app', col: 0, row: 0, width: 1, height: 1 } // `ref` is the application's id
```
<!-- /example -->

The `icon` of a definition is a [Lucide](https://lucide.dev) name: your host decides which component draws it.

## The Community page

- The page lists the npm packages that carry the keyword, as npm's search knows them **when the site is built**: on every
  change of the site, and once a day. The visitor's browser asks npm nothing.
- **Nothing is reviewed.** Listing is automatic, and the page says so.
- Only the name, description, version, date, publisher and repository are shown. A repository link is kept only for
  `https` addresses on GitHub, GitLab or Codeberg. At most 60 packages are listed, the newest first.
- A maintainer **hides** a package or **features** one (shown first) with a one-line change to
  [`site/src/community/hidden.json`](../site/src/community/hidden.json) or
  [`featured.json`](../site/src/community/featured.json). Anyone else asks for it in an issue.

## Show your project

A whole project built with GestureOS, not a package, gets a **card** in the "Built with GestureOS" section of the
page. A project may be private and carries no keyword, so cards are files of this repository: you propose one in an
issue, and a maintainer reviews it before adding it.

A card is one JSON file: `gesture-os.card.json` at the project's root, copied to
`site/src/community/projects/<id>.json` here.

```json
{
  "card": 1,
  "id": "my-project",
  "name": "My project",
  "status": "using",
  "tagline": { "en": "What it is, in one line", "fr": "Ce que c’est, en une ligne" },
  "description": { "en": "What it is, then what GestureOS does in it.", "fr": "Ce que c’est, puis ce que GestureOS y fait." },
  "uses": ["gestures", "panels"],
  "inputs": ["mouse", "touch"],
  "images": [
    { "file": "my-project-1.jpg", "alt": { "en": "The plan with two panels open", "fr": "Le plan avec deux fenêtres ouvertes" } }
  ]
}
```

| Key | | Rule |
|---|---|---|
| `card` | required | `1`, the version of the format |
| `id` | required | lower case letters, digits and single hyphens, 2 to 40; the file name in the gallery |
| `name` | required | plain text, at most 40 |
| `group`, `by` | | the suite it belongs to, who made it; at most 40 each |
| `status` | required | `using` (it imports gesture-os today) or `planned` |
| `tagline` | required | `en`, optional `fr` (else `en` is shown), at most 90 each; a bare string is `en` |
| `description` | required | the same, at most 360 each |
| `uses` | required | 1 to 16 module names: the sub-path of the import (`gesture-os/panels/vue` is `panels`), `gestures` for `gesture-os` itself; never `vite` or `virtual` |
| `with` | | `mastok`, `anubis-ui` |
| `inputs` | | `mouse`, `touch`, `pen`, `keyboard`, `hands`, `phone`, `gamepad`; `check` warns when it is empty |
| `url` | | an `https` address, no credentials, no port, at most 200 |
| `repository` | | the same, on github.com, gitlab.com or codeberg.org |
| `images` | | 1 to 4 screens `{ "file", "alt" }`, the first is the cover (see below) |
| `accent` | | `#rrggbb`, decoration only |

Any other key is refused, and so is a text over its limit.

**Screens.** `file` is `<id>-<n>.jpg` (or `.png`, `.webp`), with the card's own id and `n` from 1 to 9, listed once.
`alt` says what is on screen: `en` required, `fr` optional, at most 140 characters. In a project the files are in
`gesture-os.card/`, next to `gesture-os.card.json`; in the gallery, in `site/public/community/projects/`. Each one is
16:10, at least 1280 px wide, at most 500 KB, and of the type its extension says.

Three commands, from the project (the tool has no dependency; `scan` and `check` use no network):

```sh
node node_modules/gesture-os/skill/card/card.mjs scan    # a draft card on stdout, read from the imports
node node_modules/gesture-os/skill/card/card.mjs check   # validates gesture-os.card.json against the format, the code and the screens
node node_modules/gesture-os/skill/card/card.mjs shots http://localhost:5173/   # takes a screen of each address
```

`shots <url> [<url>…] [--dark] [--locale <tag>] [--motion] [--wait <ms>] [--selector <css>] [--dir <project>]` writes one 1920 × 1200 JPEG per
address (1280 × 800 at scale 1.5, quality 80, reduced motion unless `--motion`; `--locale fr-FR` sets the browser's language) into `gesture-os.card/`, numbered after the files already
there, and prints each with its size and any problem. It does not edit the card. It uses the project's Playwright
(`npm i -D playwright`, `npx playwright install chromium`). A script of your own, for a state that needs clicks, takes the
same screens with `card.mjs`'s `shotContext({ dark, locale, motion })`, for `browser.newContext()`, and `shotFile()`, for
`page.screenshot()`.

An agent can do it all with the skill [`skill/card/`](../skill/card/SKILL.md): copy the folder to
`.claude/skills/gesture-os-card/`. The tool and the skill are in the package from the version that first ships them.

**Never put in a card:** an address, a host name or IP, a token, a person's name without their say, an internal URL,
anything from a private note. A private repository gets no `repository`. Screens are taken on demo data and show nothing private.

To be listed, open an issue with the
[Project card](https://github.com/HugoLMTY/gesture-os/issues/new?template=project-card.yml) form: paste the card and
attach the screens. A maintainer runs `check`, reviews it, and adds `site/src/community/projects/<id>.json` and the
screens under `site/public/community/projects/`. Outside pull requests are not accepted yet; you are welcome to fork
the repository.
The order of the first cards is [`order.json`](../site/src/community/projects/order.json); the others follow by name.
A card that does not pass stops the build of the site.

## Not there yet

- **Widgets.** A `widget` tile of a [home document](home.md) is only a name the host draws: there is no contract for a
  widget to publish yet. A host can still run an application inside one, with
  [`apps.embed`](apps.md), as the examples on the page do.
- **Permissions.** Nothing limits what an application can do in the page that installs it.
- **Installing from inside an application.** A host adds an application in its code, with `npm install`.
