---
name: gesture-os-card
description: Use when asked to write or update this project's GestureOS community card, its "Built with GestureOS" entry.
---

# GestureOS: the project card

A card is `gesture-os.card.json` at the project's root: what the project is and what GestureOS does in it. The format and its limits: `docs/community.md` in the gesture-os package, section "Show your project".

1. If the project already has `gesture-os.card.json`, or the gallery already lists it (`site/src/community/projects/<id>.json` in the gesture-os repository), start from that card and change only what is stale. Keep the fields the owner gave (`accent`, `group`, links).
2. Run `node node_modules/gesture-os/skill/card/card.mjs scan`. `uses` and `with` come from it, never from memory. No import of gesture-os: the card is `planned` and `uses` lists what the owner says is planned. The draft's `name` is the package name: write the product's own spelling. Fill `inputs` with how people really drive it (`mouse`, `touch`, `pen`, `keyboard`, `hands`, `phone`, `gamepad`), from the code or the README, not from guesswork.
3. Read the project's README (and its product page if any) and write `tagline` (what the project is, one line, no full stop needed, 90 characters at most) and `description` (two or three sentences: what it is, then what GestureOS does in it, named by what the person does: "floating menus", "hand tracking", not by API names; 360 characters at most). Plain words, no superlatives, no "seamless / powerful / revolutionary". English required, French when the project is French.
4. Never put in a card: an address, a host name or IP, a token, a person's name without their say, an internal URL, anything from a private note. A private repository gets no `repository`.
5. Ask the owner, in one message, for what cannot be read from the code: the public `url`, whether the repository may be linked, an `accent` colour, a `group` if it belongs to a suite. Leave out what they do not give; never invent a link. No screenshot to ask for (step 6 takes them), unless the project has no demo data.
6. Screens. Take 2 to 4. The first is the cover: the product as its users know it, even when GestureOS runs only part of it. The others show that part, GestureOS at work on screen: a floating panel open, the home with its applications, a page being dragged, a hand or a second cursor. Not a settings page, not a login, not an empty state.
   - Run the project locally with its demo or mock data, on scratch data, never on real data: no real name, address, e-mail, token, map of a real place, face, or anything from a private note. `git status` before and after, and put back anything your run changed. No demo data in the project: ask the owner before shooting.
   - One theme for all screens: the project's default. If the default follows the system, use the theme of the project's own screenshots or README, else light (`--dark` for dark).
   - One language for all screens: English unless the project is only in another one (`--locale fr-FR` sets the browser's language and units).
   - Motion is reduced by default so nothing is caught mid-transition. A gesture in progress is welcome (a held drag, a hold ring, a hand's cursor): take that frame while the pointer is held, with `--motion` or `shotContext({ motion: true })` when reduced motion hides it. A transition caught half-way is not.
   - No camera or device on the machine: use the project's demo data and development hooks (GestureOS engages a hand on an action pose: pinch once before an open hand shows its cursor). Never a real camera picture.
   - Screens are 16:10. A portrait product (a phone page, a wall hung upright) is shot in its landscape layout if it has one, else say so to the owner instead of cropping.
   - A view an address reaches: `node node_modules/gesture-os/skill/card/card.mjs shots <url> [<url>…] [--dark] [--locale <tag>] [--motion] [--wait <ms>] [--selector <css>]` (needs Playwright in the project: run it from the project's folder) writes `gesture-os.card/<id>-<n>.jpg`. The server must already be running: `shots` only opens addresses.
   - For a state that needs clicks or a gesture, write a short script outside the repository (a temp folder) that imports `shotContext` and `shotFile` from `card.mjs` by its path, and delete it afterwards. From there, load the project's Playwright with `createRequire('<project>/package.json')('playwright')`.
   - Explore in a scratch folder (`--dir`), then copy the keepers to `gesture-os.card/` named `<id>-1…` with the cover first: `shots` numbers after the files already there.
   - No browser chrome, no dev overlay.
   - Look at every image before keeping it (open the file) and delete the ones that fail the rules above. Then list them in the card's `images`, cover first, each with an `alt`: what is on screen, in one plain sentence, English required, at most 140 characters.
   - Show the screens to the owner with the card; they go into the issue only with their say.
7. Write `gesture-os.card.json` at the project's root, run `node node_modules/gesture-os/skill/card/card.mjs check`, fix until it passes; read its warnings.
8. To be listed: open an issue on the gesture-os repository with the "Project card" form, paste `gesture-os.card.json` and attach the files of `gesture-os.card/`. A maintainer adds them (`site/src/community/projects/<id>.json`, `site/public/community/projects/`). Only open it when the owner asks.

## Installing this skill

Copy this folder to `.claude/skills/gesture-os-card/` (or point any other agent at this file). The tool is in the `gesture-os` package from the version that first ships `skill/card/`: if `node_modules/gesture-os/skill/card/` is missing, update the package. While no version has it, run `card.mjs` from a checkout of the gesture-os repository (`node <checkout>/skill/card/card.mjs`), where `docs/community.md` also is.
