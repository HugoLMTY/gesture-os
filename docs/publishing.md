# Publishing

**How a version of gesture-os reaches npm. For maintainers.**

[Back to the project](../README.md) · [Changelog](../CHANGELOG.md)

---

## A release

Bump `version` in `package.json` and move the CHANGELOG's *Unreleased* notes under that version, in a pull request. Once
it is merged on main, the *CI and publish* workflow ([`release.yml`](../.github/workflows/release.yml)) publishes the
version to npm, tags the commit `v<version>` and makes a GitHub release from its CHANGELOG section; pull requests get the
same checks (typecheck, tests) without publishing. A version with a hyphen (`0.6.0-rc.1`) goes out under the dist-tag
`next`: an app tries it with `npm install gesture-os@next` before the release, and a range like `^0.5.3` never picks it.
A published version can never be replaced: fix forward with the next one.

## The coming minor

The coming minor lives on the branch `next` while main keeps releasing the current one: pull requests for it target
`next`, whose `package.json` carries a release candidate (`0.7.0-rc.1`). A push to `next` publishes that version under
the dist-tag `next`, and never a version without a hyphen. Merge main into `next` after each release of main (keep the
release candidate's version); the minor is released by merging `next` into main with its final version.

## The npm side

The workflow holds no npm token: it is the package's *trusted publisher* (npm, OIDC). The package's very first version is
published by hand (`npm publish` from a clone of main, with two-factor authentication); then, on the package's npm page,
*Settings* → *Trusted publishing*: GitHub Actions, owner `HugoLMTY`, repository `gesture-os`, workflow `release.yml`.
