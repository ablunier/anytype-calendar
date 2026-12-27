# Releasing

Steps and what users see: `README.md` (Releasing). What the code does:

- Per-app desktop commands (run with `npm -w apps/desktop run <script>` from root, or `npm run <script>` from `apps/desktop/`): `typecheck:node`, `typecheck:web`, `typecheck:e2e` (split because main/preload, the renderer and the end-to-end tests use different tsconfigs; `typecheck` runs all three), `test:e2e` (builds the app, then runs Playwright; the root script runs `tsc -b` first; see `docs/testing.md`), and `package`/`make` (Electron Forge, configured in `apps/desktop/forge.config.js`; the root scripts of the same names run `tsc -b` first). Forge writes to `apps/desktop/dist`, since electron-vite owns `out/`, and builds for the host OS only: a `.deb` and an `.rpm` on Linux, a Squirrel `Setup.exe` on Windows, a `.dmg` and `.zip` on macOS. Nothing is code-signed yet.
- The `.rpm` needs `rpmbuild`, and `make` on Linux fails without it (`sudo apt install rpm` on Debian and Ubuntu; GitHub's Ubuntu runners have it). It targets Fedora on x86_64. A beta's version is written `1.0.0~beta.3`, which RPM sorts before `1.0.0`; GitHub shows the `~` in asset names as a `.`. Its spec is our copy of `electron-installer-redhat`'s template (`apps/desktop/build/linux/spec.ejs`): compare it with the original when that package, a dependency of `@electron-forge/maker-rpm`, changes version. No CI job installs the package, so after changing its options install and launch it in a Fedora container.
- Releasing: bump `apps/desktop/package.json`'s `version`, then push a matching `v<version>` tag. `.github/workflows/release.yml` creates a draft release, runs `make` on Linux, Windows and macOS runners, uploads each one's installers into it with `gh release upload`, and publishes it once all three have uploaded. Forge's GitHub publisher is not used: its retried uploads failed as duplicates. Running the workflow by hand only makes the installers, as workflow artifacts. Installed
  Windows builds update themselves from those releases through update.electronjs.org
  (`src/main/updates/auto-update.ts`, `update-electron-app`); the repo must stay public.
  Squirrel.Mac applies nothing to an unsigned app and the Linux packages have no updater, so packaged
  macOS and Linux builds instead ask GitHub's `releases/latest` at launch and every 6 h, and
  show "Version X available" in the calendar's top bar (closable, remembered per version in
  the `dismissedUpdate` section of `app-config.json`) and in Settings → About, which also shows
  the running version; both open the release page. `releases/latest` skips prereleases, so a
  release marked as one is never offered. `ANYTYPE_CALENDAR_UPDATE_CHECK=1` runs that check in
  an unpackaged app, on any OS. Move macOS back to the updater once it is signed.
