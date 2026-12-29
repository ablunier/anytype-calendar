# Agent Instructions

Electron + React desktop calendar over the Anytype local API. npm workspaces monorepo:
`apps/desktop`, plus one bounded context per package in `packages/` (`auth`, `schema`,
`events`, `feeds`) and the shared `kernel`.

## Package Manager

- Use **npm**: `npm install`. Its `postinstall` also fetches the Electron binary, installs `tools/arch-lint` and points Git at `.githooks/`, whose `pre-commit` runs Biome on the staged files.
- `.npmrc` refuses versions published in the last 7 days when resolving; `tools/arch-lint/.npmrc` repeats it. Bypass: `docs/deps-notes.md`.

## Commands

Run from the repo root. CI runs lint, typecheck, tests, `lint:arch`, the end-to-end tests (not on a draft PR) and a gitleaks scan of the whole history; allowlist a false positive in `.gitleaks.toml`.

| Task                  | Command                                                                |
| --------------------- | ---------------------------------------------------------------------- |
| Test file             | `npx vitest run packages/<context>/<layer>/path/to/file.test.ts`       |
| Test one layer        | `npx vitest run --project domain`                                      |
| Test everything       | `npm test`                                                             |
| Integration tests     | `npm run test:integration`                                             |
| End-to-end tests      | `npm run test:e2e` (builds the app first)                              |
| End-to-end, off screen | `npm run test:e2e:hidden` (Linux: `xvfb-run`, keeps windows off your screen) |
| Typecheck everything  | `npm run typecheck`                                                    |
| Typecheck the app     | `npm -w apps/desktop run typecheck:web` (or `typecheck:node`); not the integration tests |
| Style (Biome)         | `npm run lint` (check) / `npm run lint:fix` (format and fix)           |
| Layering rules        | `npm run lint:arch`                                                    |
| Rule tests            | `npx vitest run --project rules` (see `rules/README.md`)               |
| Run the app           | `env -u ELECTRON_RUN_AS_NODE npm run dev`                              |
| Run with fake Anytype | `env -u ELECTRON_RUN_AS_NODE ANYTYPE_CALENDAR_FAKE_AUTH=1 npm run dev` |

- Without `env -u ELECTRON_RUN_AS_NODE`, Electron fails with a misleading `isPackaged` TypeError.
- Fake sign-in: code `2749`, or the API key `ak_fake_2749`.
- Vitest projects: `domain`, `application`, `infrastructure`, `renderer` (pure modules), `components` (renderer `*.test.tsx` and `use[A-Z]*.test.ts` under jsdom; render with `renderWithI18n` from `@renderer/test/render`, hooks with `renderHook`; enforced by: Biome · `rules/biome/render-with-i18n.grit`), `main` (pure glue: no Electron or Node core imports), `integration` (`*.integration.test.ts` under `src/main`: the real composition and IPC over a temporary `userData`, through `setUpCalendarHarness`), `rules` (`rules/**/*.test.ts`: the lint and layout rules, red and green).

## External References

| Need                                                 | File                                  |
| ---------------------------------------------------- | ------------------------------------- |
| Launch, screenshot or click through the running app  | `.agents/skills/run-desktop/SKILL.md` |
| Contexts, layers, import rules, adding a context     | `docs/architecture.md`                |
| Test layers, what goes where, and how to run each    | `docs/testing.md`                     |
| Main process, IPC, renderer, screens, shared modules | `docs/desktop-app.md`                 |
| Anytype API v2 behaviour the adapters rely on        | `docs/anytype-api.md`                 |
| Anytwo support: decisions, what it waits for, later  | `docs/anytwo.md`                      |
| Release workflow and update checks                   | `docs/releasing.md`                   |
| Version pins, `postinstall`, packaging               | `docs/deps-notes.md`                  |
| Layering rules and their reasons                     | `.dependency-cruiser.cjs`             |
| Lint rules of our own, their tests and baselines     | `rules/README.md`                     |
| Why `tools/arch-lint` is outside the workspace       | `tools/arch-lint/README.md`           |
| Client surface and API quirks                        | `../anytype-client/README.md`         |

## Key Conventions

- Style is Biome's (`biome.json`): no semicolons, single quotes, 2 spaces, 120 columns, trailing commas. Run `npm run lint:fix` before committing.
- Contexts never import each other; `apps/desktop/src/main/composition.ts` wires them, through one `compose-*.ts` module per context and `context-links.ts`.
- From outside a context, import only `@anytype-calendar/<context>/<layer>`.
  Enforced by: dependency-cruiser · `context-entry-points-only`, `context-through-its-alias` (imports from `apps/`)
- `domain` imports nothing; `application` imports its domain and `kernel`; `infrastructure` imports its domain and `@ablunier/anytype-client`.
- `feeds/infrastructure` imports only its domain and `ical.js`.
- `types: []` covers each context: inject platform capabilities (`fetch`, timers, `console`) from the composition root.
  Enforced by: Vitest · `rules/repo/packages-without-ambient-types.test.ts` (the `types: []`)
- Add modules under their role or technology folder and re-export them from the layer's `index.ts`.
  Enforced by: Vitest · `rules/repo/layer-modules-in-role-folders.test.ts` (the folder)
  Enforced by: Vitest · `rules/repo/layer-modules-re-exported.test.ts` (the re-export)
- Exported names carry their context: `AuthSession`, not `Session`.
  Enforced by: Biome · `rules/biome/context-named-exports.grit`
- Do not add a DI container; wiring is by hand.
  Enforced by: Biome · `style/noRestrictedImports` (only tsyringe, inversify and awilix)
- Reach Anytype only through `@ablunier/anytype-client`; a missing route or a fix goes in `../anytype-client` and is released, not patched here.
- Each context's `infrastructure/anytype/` keeps one gateway, which reads the client's `unsupported` (an Anytype without v2) as `outdated` and never signs out for it.
  Enforced by: Vitest · `rules/repo/one-anytype-gateway.test.ts` (one `Anytype*Gateway`)
- In the renderer, import outside the file's directory through `@renderer/*`, never `../..`; same-directory imports stay relative.
  Enforced by: Biome · `rules/biome/renderer-imports-through-alias.grit` (never `../`)
  Enforced by: Biome · `rules/biome/renderer-same-directory-relative.grit` (same directory stays relative)
- A new alias must be declared in `electron.vite.config.ts`, `tsconfig.web.json` or `tsconfig.node.json`, and `tsconfig.paths.json`.
- Only the renderer's `snapshots/` modules read IPC snapshot shapes; components get view-model types.
  Enforced by: Biome · `rules/biome/snapshot-shapes-in-snapshots.grit` (imports of the session, schema, events and feeds snapshots)
- User-facing copy goes in every locale under `apps/desktop/src/renderer/src/i18n/locales/`; pure modules stay translation-free, in `lib/`, `snapshots/` or beside their view.
  Enforced by: Vitest · `rules/repo/locales-share-keys.test.ts` (every locale has every key)
  Enforced by: Biome · `rules/biome/pure-modules-translation-free.grit` (translation-free renderer `*.ts`, but `*-text.ts`, hooks, `i18n/` and `test/`)
- Declare an object type as an interface; keep `type` for unions and the rest.
  Enforced by: Biome · `style/useConsistentTypeDefinitions`
- Export by name in the renderer.
  Enforced by: Biome · `style/noDefaultExport`
- Comments say only what code cannot: why, a constraint, a unit, an external fact. If one must say what something is, rename it instead. This covers JSDoc on exports too.
- Layer `index.ts` barrels keep their one-line comment stating what the layer may depend on.
  Enforced by: Vitest · `rules/repo/layer-barrel-comment.test.ts` (that the comment is there)
- Read `docs/deps-notes.md` before bumping `vite`, `@vitejs/plugin-react` or `electron`.
- Do not fold `tools/arch-lint` into the root `devDependencies`.
  Enforced by: Vitest · `rules/repo/arch-lint-isolated.test.ts`
- When a change alters behaviour a doc above describes, update that doc in the same change.

## Agent skills

### Issue tracker

Issues live in GitHub Issues on `ablunier/anytype-calendar`, via the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

The five default labels: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Multi-context: a root `GLOSSARY-MAP.md` points to one `packages/<context>/GLOSSARY.md` per context. See `docs/agents/domain.md`.
