# Testing

The tests form a pyramid: many fast unit tests at the bottom, fewer integration tests above
them, and a handful of end-to-end tests at the top, through the built app. The first two are sets of
Vitest projects (`vitest.config.ts`), and `npm test` runs them all; the end-to-end tests run
under Playwright, with `npm run test:e2e`.

**Put an edge case as low in the pyramid as it can go.** A wrong code, a malformed date or a
failed read is tested where the rule that handles it lives, usually a domain or application
unit test. The layers above prove that the pieces are wired together, one happy path per flow,
and leave the cases to the layers below.

## Unit tests

One module, through its public interface, with its ports replaced by in-memory adapters or
fakes. Each file sits beside the module it tests, as `*.test.ts` (`*.test.tsx` for a component).

| Project          | What belongs there                                                       | Example                                                       |
| ---------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------- |
| `domain`         | A context's pure rules: state transitions, placements, parsing           | `packages/auth/domain/model/session.test.ts`                  |
| `application`    | A use case against in-memory adapters                                    | `packages/auth/application/submit-auth-code.test.ts`          |
| `infrastructure` | An adapter against a stubbed `fetch`, file or parser                     | `packages/auth/infrastructure/anytype/anytype-auth-gateway.test.ts` |
| `renderer`       | The renderer's pure modules, under `node`                                | `apps/desktop/src/renderer/src/snapshots/session.test.ts`           |
| `components`     | Components and hooks under jsdom, by role and real input sequences       | `apps/desktop/src/renderer/src/screens/calendar/panel/DateField.test.tsx` |
| `main`           | The main process's pure glue; no Electron and no Node core imports       | `apps/desktop/src/main/context-links.test.ts`                 |

`docs/desktop-app.md` describes the renderer helpers (`renderWithI18n`, `fakePushedSource`).

Run one file, or one project:

```sh
npx vitest run packages/auth/application/submit-auth-code.test.ts
npx vitest run --project application
```

## Integration tests

The real composition root and IPC handlers, run in Vitest with no Electron process. A test
talks to the app the way its window does: it invokes handlers by IPC channel and reads the
broadcasts, and passes every reply and broadcast through the renderer module that reads that
snapshot (`snapshots/session.ts`, `snapshots/schema.ts`, `snapshots/events.ts`, `snapshots/feeds.ts`), so a shape main changes without
the renderer fails here. They are for the paths that cross contexts and processes: signing in,
a session surviving a restart, a change in one context reaching another. A rule inside one
context belongs in its unit tests.

They are `*.integration.test.ts` files under `apps/desktop/src/main`, in the `integration`
project. It runs under `node` and, unlike `main`, may import Node core, for temporary
directories and files. Examples: `apps/desktop/src/main/auth/auth.integration.test.ts`, and
`schema/`, `events/`, `feeds/` and `preferences/` beside their IPC handlers. `test/calendar-fixtures.ts`
holds the shared sign-in and a schema selection over the fake Anytype's Personal space.

`apps/desktop/src/main/context-links.integration.test.ts` has a test for each link the main process
wires between contexts: it triggers the link through one context's IPC (or a launch, or the harness's
`focusWindow()`) and reads the other's broadcast. A new link gets a test there. The fake Anytype
never answers `unauthorized` or `outdated`, so a refused key or an old Anytype is staged with
`vi.spyOn` on the in-memory gateway's prototype.

A test file calls `setUpCalendarHarness()` (`apps/desktop/src/main/test/calendar-harness.ts`)
at its top. (Enforced by: Vitest · `rules/repo/integration-tests-use-harness.test.ts`.) Each test then gets its own temporary `userData` directory and the fake Anytype
(it stubs `ANYTYPE_CALENDAR_FAKE_AUTH=1`; `FAKE_ANYTYPE_CODE` is the code it accepts), and
`launch()` composes the app over that directory with a fake encryption capability and a
recording `CalendarIpcRegistrar`, registers every handler (`registerCalendarIpc`) and runs the
restore a launch does (`restoreServices`). Replies and broadcasts pass through
`structuredClone`, as Electron's IPC does, so one it cannot send fails here too.

Signing in starts reads in the background: a schema sync, a span load and, for a restored key,
an access check; focusing the window starts a feeds refresh too. `settle()` waits until every
one of them, and any they start, has finished, timed by `performance.now()` so a test that
fakes `Date` still fails on a stuck read rather than hanging.
Call it before a second `launch()` in the same test, which is a restart, so the first app's
writes are on disk; and before checking what a background read fills in, such as a restored
session's access. After each test every app launched is settled and the directory removed,
even when a settle fails, since a read that saved after its directory was gone would recreate
it. The fake Anytype's latencies are real time, which is why the layer takes seconds, not
milliseconds, and why its project allows each test 20 s.

Run them:

```sh
npm run test:integration
npx vitest run apps/desktop/src/main/auth/auth.integration.test.ts
```

They are type-checked by `apps/desktop/tsconfig.integration.json`, which references the node
and web projects, since the tests import from both. `tsconfig.node.json` leaves them out, so
only the root `npm run typecheck` checks them, not `npm -w apps/desktop run typecheck`.

## End-to-end

Playwright launches the built app and drives it as a user would. The specs are
`apps/desktop/e2e/*.spec.ts`, outside Vitest's `*.test.ts` globs, and `npm run test:e2e`
builds the packages (`tsc -b`) and the app (`electron-vite build`) and then runs them. The
specs sign in with the fake Anytype's own `IN_MEMORY_AUTH_ACCEPTED_CODE` and
`IN_MEMORY_AUTH_ACCEPTED_API_KEY`, imported from `@anytype-calendar/auth/infrastructure`;
Playwright has none of Vite's aliases, so that import reads the package's built `dist/`.
One journey per user-visible
flow belongs here; its edge cases go as low in the pyramid as they can.

```sh
npm run test:e2e                                             # build, then every spec
npm run test:e2e:hidden                                      # the same, on a virtual display (Linux)
npm -w apps/desktop exec -- playwright test session          # one spec, against the last build
npm -w apps/desktop exec -- playwright test --repeat-each=5  # hunt for a flake
```

- **Off screen.** Each launch opens a real window and takes focus. `test:e2e:hidden` runs
  the specs inside `xvfb-run` (from the `xvfb` package), as CI does, so you can keep working while
  they run. On Linux the harness launches with `--ozone-platform=x11`: on a Wayland session
  Electron would otherwise reach the compositor through its default socket, even with
  `WAYLAND_DISPLAY` unset, and open its window on the real screen.
- **The harness** (`e2e/app.ts`) gives each test a `launch()` fixture. Every launch starts
  the built `out/main/index.js` with `ANYTYPE_CALENDAR_FAKE_AUTH=1`, `--lang=en-US` and
  `LANG=en_US.UTF-8`, on a temporary profile the test owns: `ANYTYPE_CALENDAR_USER_DATA`
  points `userData` there, so launching again in the same test is a relaunch on the same
  profile, and the real profile is never touched. The profile is deleted when the test ends.
  It also clears `ELECTRON_RUN_AS_NODE`, so no `env -u` is needed.
- **Elements are found by role**, with names read from `en.json` through `copy`, never
  written out, so a reworded label never needs editing in a spec too. A checkbox is
  toggled with Space: the native box is visually hidden under its label. A month grid's day
  is the exception, found by `td[data-day]`: its cell's accessible name takes in every title
  drawn in it.
- **Sign-in steps** (`e2e/app.ts`): `signInWithApiKey` skips onboarding, and
  `signInWithSchemaPicked` picks the fake account's Personal space and a type (a Meeting by
  default, `TASK` where the journey marks an event done), so a journey starts on the month grid
  with sample events. The fake gateway seeds the month the app
  starts in, and its neighbours, from the real clock: a spec reads only titles seeded on days
  every month has, and never assumes which day today is or that a week view stays in the month.
  A journey that must work from today's date, like creating an event, stays within day 28.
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

## Rule tests

The `rules` project tests the repository's own lint and layout rules, not the app: each rule
fails on a violation and passes on code that follows its convention. See `rules/README.md`.

The `run-desktop` skill's driver stays the agent's tool for exploring the running app. It is
not a test framework; a flow worth keeping becomes a spec here.
