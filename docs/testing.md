# Testing

The tests form a pyramid: many fast unit tests at the bottom, fewer integration tests above
them, and a handful of end-to-end tests at the top, through the packaged app. The end-to-end
layer is not built yet. The other two are sets of Vitest projects (`vitest.config.ts`), and
`npm test` runs them all.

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
| `renderer`       | The renderer's pure `lib/` modules, under `node`                         | `apps/desktop/src/renderer/src/lib/session.test.ts`           |
| `components`     | Components and hooks under jsdom, by role and real input sequences       | `apps/desktop/src/renderer/src/screens/calendar/DateField.test.tsx` |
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
snapshot (`lib/session.ts`, `lib/schema.ts`, `lib/events.ts`), so a shape main changes without
the renderer fails here. They are for the paths that cross contexts and processes: signing in,
a session surviving a restart, a change in one context reaching another. A rule inside one
context belongs in its unit tests.

They are `*.integration.test.ts` files under `apps/desktop/src/main`, in the `integration`
project. It runs under `node` and, unlike `main`, may import Node core, for temporary
directories and files. Example: `apps/desktop/src/main/auth/auth.integration.test.ts`.

A test file calls `setUpCalendarHarness()` (`apps/desktop/src/main/test/calendar-harness.ts`)
at its top. Each test then gets its own temporary `userData` directory and the fake Anytype
(it stubs `ANYTYPE_CALENDAR_FAKE_AUTH=1`; `FAKE_ANYTYPE_CODE` is the code it accepts), and
`launch()` composes the app over that directory with a fake encryption capability and a
recording `CalendarIpcRegistrar`, registers every handler (`registerCalendarIpc`) and runs the
restore a launch does (`restoreServices`). Replies and broadcasts pass through
`structuredClone`, as Electron's IPC does, so one it cannot send fails here too.

Signing in starts reads in the background: a schema sync, a span load and, for a restored key,
an access check. `settle()` waits until every one of them, and any they start, has finished.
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
