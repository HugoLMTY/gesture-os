---
name: gesture-os-card
description: Use when asked to write or update this project's GestureOS community card, its "Built with GestureOS" entry.
---

# GestureOS: the project card

A card is `gesture-os.card.json` at the project's root: what the project is and what GestureOS does in it. The format and its limits: `docs/community.md` in the gesture-os package, section "Show your project".

1. Run `node node_modules/gesture-os/skill/card/card.mjs scan`. `uses` and `with` come from it, never from memory. No import of gesture-os: the card is `planned` and `uses` lists what the owner says is planned.
2. Read the project's README (and its product page if any) and write `tagline` (what the project is, one line, no full stop needed, 90 characters at most) and `description` (two or three sentences: what it is, then what GestureOS does in it, named by what the person does: "floating menus", "hand tracking", not by API names; 360 characters at most). Plain words, no superlatives, no "seamless / powerful / revolutionary". English required, French when the project is French.
3. Never put in a card: an address, a host name or IP, a token, a person's name without their say, an internal URL, anything from a private note. A private repository gets no `repository`.
4. Ask the owner, in one message, for what cannot be read from the code: the public `url`, whether the repository may be linked, an `image` (one screenshot, 16:10, at least 1280 px wide, webp or png, nothing private on it), an `accent` colour, a `group` if it belongs to a suite. Leave out what they do not give; never invent a link.
5. Write `gesture-os.card.json` at the project's root, run `node node_modules/gesture-os/skill/card/card.mjs check`, fix until it passes.
6. To be listed: a pull request on the gesture-os repository that adds `site/src/community/projects/<id>.json` (and the image under `site/public/community/projects/`). Only open it when the owner asks.

## Installing this skill

Copy this folder to `.claude/skills/gesture-os-card/` (or point any other agent at this file). The tool is in the `gesture-os` package from the version that first ships `skill/card/`: if `node_modules/gesture-os/skill/card/` is missing, update the package.
