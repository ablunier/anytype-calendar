# Testing

## End-to-end

Playwright launches the built app and drives it as a user would. The specs are
`apps/desktop/e2e/*.spec.ts`, outside Vitest's `*.test.ts` globs, and `npm run test:e2e`
builds the app with `electron-vite build` and then runs them. One journey per user-visible
flow belongs here; its edge cases go as low in the pyramid as they can.

```sh
npm run test:e2e                                             # build, then every spec
npm -w apps/desktop exec -- playwright test session          # one spec, against the last build
npm -w apps/desktop exec -- playwright test --repeat-each=5  # hunt for a flake
```

- **The harness** (`e2e/app.ts`) gives each test a `launch()` fixture. Every launch starts
  the built `out/main/index.js` with `ANYTYPE_CALENDAR_FAKE_AUTH=1`, `--lang=en-US` and
  `LANG=en_US.UTF-8`, on a temporary profile the test owns: `ANYTYPE_CALENDAR_USER_DATA`
  points `userData` there, so launching again in the same test is a relaunch on the same
  profile, and the real profile is never touched. The profile is deleted when the test ends.
  It also clears `ELECTRON_RUN_AS_NODE`, so no `env -u` is needed.
- **Elements are found by role**, with names read from `en.json` through `copy`, never
  written out, so a reworded label never needs editing in a spec too. A checkbox is
  toggled with Space: the native box is visually hidden under its label.
- **Traces.** Each launch records a Playwright trace from the moment its window shows
  (`test-results/<test>/trace-launch-<n>.zip`), kept only for a failing test. Open one with
  `npx playwright show-trace <file>`. Recording starts only after the window is visible:
  a screencast on the window while it is still hidden can stop `ready-to-show` from firing,
  and the window then never shows.
- **Linux without a keyring.** Playwright's Electron loader always appends
  `--password-store=basic`, so the key goes through `safeStorage`'s `basic_text` backend, as
  it does on a CI runner. `main/index.ts` calls `setUsePlainTextEncryption(true)` when
  `ANYTYPE_CALENDAR_USER_DATA` is set; without it a session would not survive a relaunch.
- **CI.** The `e2e` job in `.github/workflows/ci.yml` runs `npm run test:e2e` under
  `xvfb-run` on `ubuntu-latest` (Electron 44 segfaults in Chromium's own headless mode), with
  one retry, and uploads `apps/desktop/test-results/` (the traces) only when a test failed,
  even one that passed on its retry.
  It runs on pushes to `main` and on pull requests that are not drafts; marking a draft
  ready runs it. The `required` gate accepts a skipped `e2e` only for a draft.

The `run-desktop` skill's driver stays the agent's tool for exploring the running app. It is
not a test framework; a flow worth keeping becomes a spec here.
