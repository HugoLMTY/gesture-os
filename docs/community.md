<div align="center">

<img src="media/brand/icons/apps.svg" width="72" alt="" />

# Community applications

**An application is an npm package that exports one object. Publish it, and it shows up on the Community page.**

<code>"keywords": ["gesture-os-app"]</code>

[What it is](#what-it-is) · [The package](#the-package) · [Good manners](#good-manners) · [Installing one](#installing-one) · [The Community page](#the-community-page) · [Not there yet](#not-there-yet)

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
three applications that run on the page are single files you can read in
[`site/src/community/apps/`](../site/src/community/apps/).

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

```ts
import { createApps } from 'gesture-os/apps'
import app from 'my-gesture-app'

const apps = createApps({
  box: (_run, el) => ({ width: el?.offsetWidth ?? 0, height: el?.offsetHeight ?? 0, landscape: (el?.offsetWidth ?? 0) >= (el?.offsetHeight ?? 0) }),
})
apps.register(app)
```

Then open it (`apps.open(app.id)`), or put it on a [home screen](home.md) as an `app` tile of the document:

```ts
{ id: 'my-app', type: 'app', ref: 'my-app', col: 0, row: 0, width: 1, height: 1 } // `ref` is the application's id
```

The `icon` of a definition is a [Lucide](https://lucide.dev) name: your host decides which component draws it.

## The Community page

- The page lists the npm packages that carry the keyword, as npm's search knows them **when the site is built**: on every
  change of the site, and once a day. The visitor's browser asks npm nothing.
- **Nothing is reviewed.** Listing is automatic, and the page says so.
- Only the name, description, version, date, publisher and repository are shown. A repository link is kept only for
  `https` addresses on GitHub, GitLab or Codeberg. At most 60 packages are listed, the newest first.
- A maintainer **hides** a package or **features** one (shown first) with a one-line pull request on
  [`site/src/community/hidden.json`](../site/src/community/hidden.json) or
  [`featured.json`](../site/src/community/featured.json).

## Not there yet

- **Widgets.** A `widget` tile of a [home document](home.md) is only a name the host draws: there is no contract for a
  widget to publish yet.
- **Permissions.** Nothing limits what an application can do in the page that installs it.
- **Installing from inside an application.** A host adds an application in its code, with `npm install`.
