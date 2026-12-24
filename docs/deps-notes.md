# Dependency notes

Conditions that currently block installing everything at `@latest`:

- `vite@latest` resolves to v8. `electron-vite` 6 accepts it as a peer
  (`vite@^6.0.0 || ^7.0.0 || ^8.0.0`), but vite stays pinned to `^7` until
  `@vitejs/plugin-react` moves too (next item).
- `@vitejs/plugin-react@latest` (6.x) requires `vite@^8.0.0` as a peer, which conflicts
  with the `vite@^7` pin above — so plugin-react must be pinned to `^5.2.0`, the last
  5.x line that supports vite 7 (`vite: '^4.2.0 || ^5.0.0 || ^6.0.0 || ^7.0.0'`).

- `electron` is an **exact** version. electron-builder, which packaged the app before
  Electron Forge, needed that: under npm workspaces Electron hoists to the repo root, and
  electron-builder could not resolve a range from `apps/desktop`. Forge reads the installed
  `node_modules/electron` next to the lockfile, so a range would now work too.

Pinned versions in use:

- `vite@^7.3.6`
- `@vitejs/plugin-react@^5.2.0`
- `electron`, exact (the version is in `apps/desktop/package.json`)

Everything else (`@electron-forge/*`, `electron-vite`, `typescript`, `@types/*`,
`@playwright/test`) installs fine at `@latest`.

## Playwright and Electron

`@playwright/test` (1.65) drives Electron 44 through `_electron`, which sets no Electron
version bound of its own: it connects over CDP and the Node inspector, and the end-to-end
tests pass against the pinned Electron. Its loader always appends Chromium's test switches,
`--password-store=basic` among them, and on Linux `--no-sandbox`, so under Playwright
`safeStorage` always uses the `basic_text` backend (see `docs/testing.md`). Re-check that the
journeys pass when bumping either `electron` or `@playwright/test`.

## Electron Forge 8

Forge 7.11 needed two root `overrides` on npm 12 and Node 26: `@electron/rebuild` ^4 (3.x
pulls `@electron/node-gyp` from git, which npm 12 refuses) and `yauzl` ^3.4 (under the 2.x
that `@electron/packager` 18's `extract-zip` asked for, `package` exited 0 having written
nothing). Forge 8 depends on `@electron/rebuild` ^4.2 and `@electron/packager` ^20, which
no longer uses `extract-zip`, so both overrides are gone.

Forge 8 is ESM-only. `forge.config.js` stays CommonJS: Node's `require(esm)` loads
`@electron-forge/plugin-fuses` and `@electron/fuses` 2.x, whose API is unchanged. `make`
now also saves its results to `dist/make-results/`, beside `dist/make/`, so the release
workflow's upload of `dist/make` picks up only installers.

`npm audit` still reports 14 vulnerabilities (9 moderate, 5 high) as of 2026-12-15, all in
Forge's build tooling; `npm audit --omit=dev` reports 0. Nothing here reaches the packaged
app, which bundles its dependencies and ships no `node_modules`. None is waiting on the
release-age window (see below). What is left, and why:

- `tar` 7.x (high; 22 advisories) comes from `@electron/rebuild` → `node-gyp@^12`, which asks
  for `tar@^7.5.4`. The fix is `tar@8.0.2`; `node-gyp@13.2.0` is the first to ask for it, but
  `@electron/rebuild@4.2.1` still asks for `node-gyp@^12.2.0`. Needs a Forge/rebuild release.
- `glob@7.2.3`, `@electron/asar@3.4.1`, `rimraf@2.6.3` and `temp` (moderate) come from
  `electron-installer-common` (`maker-deb`) and `electron-winstaller` (`maker-squirrel`), which
  ask for `glob@^7`, `@electron/asar@^3.2.1` and `temp@^0.9`. Stale ranges: the fixed lines are
  new majors, and `npm audit` offers only a downgrade of `maker-squirrel` to 7.3.0 for them.
- `image-size` (high; GHSA-w3rx-r6r6-pgpr, an infinite loop on a crafted ICNS) comes through
  `maker-dmg` → `electron-installer-dmg` → `appdmg`. `appdmg` asks for `image-size@^0.7.4`
  and the fix is 2.0.3, whose API differs, so an override would break the DMG build. It is
  installed only on macOS and reads only our own icon.

Re-check these pins when bumping `electron-vite` or `@vitejs/plugin-react`.
`electron-vite` 6 supports vite 8, so vite and plugin-react can likely move to `^8` and
`^6` together; try it in its own change.

## Electron binary is not downloaded on plain `npm install`

Older Electron versions declared their own `postinstall` script (`node install.js`)
that downloaded the platform binary automatically during `npm install`. Electron 44
(the version pinned here) dropped that — its `package.json` has no `scripts` field
at all. Instead, `node_modules/electron/index.js` downloads the binary lazily, the
first time something does `require('electron')`.

That breaks `electron-vite`: it reads `node_modules/electron/path.txt` directly
(to resolve the binary path) instead of requiring the module, so the lazy download
never fires. Running `electron-vite dev` then fails with `Error: Electron uninstall`.

Fix: the root `postinstall` script explicitly runs Electron's installer:

```json
"postinstall": "node node_modules/electron/install.js && npm --prefix tools/arch-lint install && (git config core.hooksPath .githooks || true)"
```

Under npm workspaces Electron still hoists to the repo root, so
`node_modules/electron/install.js` resolves from the root unchanged. The
`tools/arch-lint` install is chained in because that directory is intentionally outside
the workspaces (see below). The `git config core.hooksPath .githooks` step turns on the
repository's pre-commit hook; `|| true` keeps an install outside a Git checkout working.

Re-check this when bumping the `electron` major version — if a future release restores
the traditional postinstall-download behavior, this explicit step becomes redundant
(but harmless to leave in).

## dependency-cruiser cannot run on `typescript@7`

`npm run lint:arch` does **not** use the repo's own TypeScript. TypeScript 7 is the Go
rewrite and ships no JavaScript compiler API — against the installed copy:

```
$ node -e "const ts=require('typescript'); console.log(ts.createSourceFile, ts.sys)"
undefined undefined
```

Its `exports` map offers only `./unstable/*`. dependency-cruiser needs the classic API
(`createSourceFile`, `createProgram`) to parse `.ts`, and per its v18.1.0 release notes
`typescript@7.1.0` is the first v7 it will be able to support. The same wall currently
blocks typescript-eslint, `@angular/compiler-cli` and `@vue/compiler-sfc`.

The workaround is `tools/arch-lint/`: a self-contained install holding
`dependency-cruiser` plus `typescript@6.0.3` (the last JS-based line, full API), with
its own lockfile. It is deliberately **not** an npm workspace — npm would hoist
dependency-cruiser to the root `node_modules` and nest only `typescript@6`, and since
Node resolves a bare `require('typescript')` relative to the requiring module's own
directory, the hoisted dependency-cruiser would still find the root's v7.

See `tools/arch-lint/README.md` for how to collapse this back into the root once
TypeScript 7.1 ships a public API.

## The desktop app's package name is unscoped

`apps/desktop` is named `anytype-calendar-desktop`, not `@anytype-calendar/desktop`,
while the libraries under `packages/` do use the scope. Forge's makers derive names from
it: the Squirrel maker uses it, with `-` swapped for `_`, as the package id, and a scope's
`@` and `/` are not valid there, nor in deb package names. Nothing imports the
desktop app, so it gains nothing from the scope.

`forge.config.js` sets `executableName` and the deb `name` to `calendar-for-anytype`
explicitly, so the binary and Linux packages are named after the product rather than the
package. Squirrel's id is also written out in `squirrelAppUserModelId`
(`src/main/squirrel-startup.ts`): the running app must claim the AppUserModelID Squirrel
gives its shortcuts, so renaming the package means updating that constant.

## The packaged app ships no `node_modules`

Main and preload bundle every dependency (`externalizeDeps: false` in
`electron.vite.config.ts`), and `forge.config.js` packages only `out/`, `resources/` and
`package.json`. npm workspaces hoist `node_modules` out of `apps/desktop`, so Forge could
not assemble them anyway. A dependency that cannot be bundled (a native module) would
need that revisited.

## Release-age window and Dependabot

`.npmrc` sets `min-release-age=7`: npm will not resolve a version published less than 7 days
ago, so a compromised release is usually pulled before we install it. `@ablunier/*` is
excluded because `@ablunier/anytype-client` is ours and its fixes must land here at once.

- `npm ci` installs whatever the lockfile says, however young. The window only constrains
  resolution (`npm install`, `npm update`, `npm audit fix`), so lockfile versions are
  reviewed in the PR that changes them.
- `tools/arch-lint/.npmrc` repeats the settings. `npm --prefix tools/arch-lint install` (the
  root `postinstall`) makes that directory the project root, so the root `.npmrc` is not read.
  Keep the two files in step.
- A version inside the window fails with `ETARGET ... No matching version found for
  <pkg>@<version> with a date before <date>`; a range resolves to the newest version outside it.

To deliberately take a young version, for an urgent security fix: first read the package's
diff against the previous version and its advisory, then run a one-off
`npm install <pkg>@<version> --min-release-age-exclude=<pkg>` (or `--min-release-age=0` for
the whole run) and commit the lockfile. Do not edit `.npmrc` for this. A fix that only
`min-release-age=0` can reach is a reason to re-run `npm audit fix` once it ages out, not to
skip the window.

`.github/dependabot.yml` opens weekly version-update PRs for npm and GitHub Actions. Its
`cooldown` holds a release back 7 days (14 for a major) and skips `@ablunier/*`. The patch
cooldown is 7 days, not shorter, so it matches the npm window: a shorter one would leave a
patch PR unresolvable until day 7 if Dependabot's npm honours `.npmrc`.

The cooldown does not apply to security updates, and whether Dependabot's npm honours
`.npmrc` is unconfirmed, so a security update whose fix is under 7 days old goes one of two
ways:

- The PR opens with a release hours old. Read its lockfile diff and the package's diff before
  merging.
- The PR fails to resolve, or never opens, until the fix is 7 days old. For an urgent fix, take
  it by hand with the one-off bypass above. `npm audit fix` hits the same wall: it keeps the
  vulnerable version, warns that the fix is too young, and exits non-zero.

- Dependabot reads the root `package.json`'s `workspaces`, so the one `/` entry covers
  `apps/desktop` and `packages/*`, where nearly every dependency is declared.
- `tools/arch-lint` is outside the workspaces, so it has its own entry, with the same cooldown
  and its two dependencies in one group. Its `typescript` majors are ignored: dependency-cruiser
  needs `typescript@6` (see above).
- Groups: `@electron-forge/*` together; `electron` alone; the remaining dev dependencies; the
  runtime ones. `electron` is alone so that a bump that breaks the app does not hold back the
  rest of the tooling. The first matching group wins, so `electron-forge` and `electron` stay
  above the two catch-alls.
- Major updates of `vite`, `@vitejs/plugin-react` and `electron` are ignored, for the reasons
  above. Minor and patch updates of them still arrive.
