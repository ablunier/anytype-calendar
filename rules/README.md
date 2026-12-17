# Rules

The conventions of `AGENTS.md` and `docs/` that a tool can check, each as a rule that fails on new
code that breaks it. Every rule has tests here, `npx vitest run --project rules`, that see it fail on
a violation and pass on code that follows the convention, under the repository's real configuration.

| Folder                | Rules                                         | Run by             |
| --------------------- | --------------------------------------------- | ------------------ |
| `biome/`              | GritQL plugins, loaded per path in `biome.json` | `npm run lint`     |
| `dependency-cruiser/` | tests of the rules in `.dependency-cruiser.cjs` | `npm run lint:arch` |
| `repo/`               | checks over files no linter reads; the test is the rule | `npm test`         |

The tests write their fixtures to a temporary tree that mirrors the repository's paths, so no red
case lands in the real tree.

## Baseline

Code that already broke a rule the day it arrived is its baseline: the rule skips it, and the
baseline only shrinks. A plugin's baseline is the exact paths negated in its `biome.json` override
(a negated glob narrows its scope instead); a check in `repo/` keeps its own list. A test fails when
a file of a baseline no longer breaks its rule. To migrate one, fix the code and remove its entry.
