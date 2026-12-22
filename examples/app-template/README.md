# An application for GestureOS

Copy this folder, change it, publish it on npm. The application counts the time you keep it on screen.

```sh
npm install
npm run dev     # the demo host: try Home, Suspend and Open
npm run build   # dist/
```

## What to change

- `package.json`: `name`, `description`, and your own repository (`"repository": "https://github.com/you/your-app"`).
- `src/index.ts`: the `id`, the `name`, the `icon` (a [Lucide](https://lucide.dev) name), and everything it draws. The
  class `my-app` too, so your CSS does not meet another application's.

## The contract in ten lines

1. An application is one object, an `AppDefinition` of `gesture-os/apps`: `id`, `name`, `icon?`, `mount(el, ctx)`.
2. `mount` draws into `el` and returns an instance; only `unmount` is required.
3. `pause` and `resume`: you left the front, you are back. Stop and restart timers and animations.
4. `resize(box)`: your element changed size. `ctx.box()` gives it at any time.
5. `snapshot()`: what to keep if you are suspended. It comes back as `ctx.state`.
6. `ctx.services` is whatever the host passed; check it before you use it.
7. `ctx.home()` and `ctx.close()` ask the host to leave you.
8. `ctx.command(name, handler)` answers only while you are in front.
9. `claims` lists the triggers (keys, gestures) you take for yourself while in front.
10. All of it: [`docs/apps.md`](https://github.com/HugoLMTY/gesture-os/blob/main/docs/apps.md).

## Good manners

- Draw only in `el`. No `document.body`, no full-screen layers of your own.
- No `window.innerWidth`: ask `ctx.box()`.
- Clean up everything in `unmount`: timers, listeners, observers, elements, styles.
- Take the host's colours (`var(--foreground, …)`), so you fit a light and a dark screen.
- No network unless the person expects it, and say what you send.
- Say what you store, and keep it small.

## Publish

```sh
npm login
npm publish     # add --access public for a scoped name (@you/your-app)
```

The keyword `gesture-os-app` in `package.json` puts the package on the
[Community page](https://hugolmty.github.io/gesture-os/community/), which is rebuilt every day. To be featured, open a
pull request that adds the package name to `site/src/community/featured.json`. More in
[`docs/community.md`](https://github.com/HugoLMTY/gesture-os/blob/main/docs/community.md).
