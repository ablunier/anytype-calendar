import { beforeAll, expect, test } from 'vitest'
import { type CruiseViolation, cruise, rulesBrokenBy } from '../support/dependency-cruiser'

// The rules docs/architecture.md already names as enforced, each red on one fixture of the tree.
const red: Record<string, { rule: string; source: string }> = {
  'packages/auth/domain/model/up.ts': { rule: 'domain-is-pure', source: "import '../../application'" },
  'packages/auth/domain/model/npm.ts': { rule: 'domain-no-runtime-deps', source: "import 'left-pad'" },
  'packages/auth/application/adapter.ts': { rule: 'application-only-own-domain', source: "import '../infrastructure'" },
  'packages/kernel/application/core.ts': { rule: 'kernel-is-pure', source: "import 'node:fs'" },
  'packages/auth/infrastructure/http/npm.ts': { rule: 'infrastructure-only-own-domain', source: "import 'left-pad'" },
  'packages/feeds/infrastructure/anytype/client.ts': {
    rule: 'feeds-infrastructure-only-own-domain-and-ical',
    source: "import '@ablunier/anytype-client'",
  },
  'packages/schema/infrastructure/app.ts': {
    rule: 'packages-never-import-apps',
    source: "import '../../../apps/desktop/src/main/composition'",
  },
  'packages/events/infrastructure/react.ts': { rule: 'no-electron-or-react-in-packages', source: "import 'react'" },
  'apps/desktop/src/renderer/src/screens/helper.ts': {
    rule: 'renderer-no-test-helpers',
    source: "import '@renderer/test/render'",
  },
  'apps/desktop/src/main/vitest.ts': { rule: 'main-no-test-helpers', source: "import 'vitest'" },
  'apps/desktop/src/main/loop-a.ts': { rule: 'no-circular', source: "import './loop-b'" },
  'apps/desktop/src/main/missing.ts': { rule: 'not-to-unresolvable', source: "import './nowhere'" },
}

const green: Record<string, string> = {
  'packages/auth/domain/index.ts': 'export const authDomain = 1\n',
  'packages/auth/application/index.ts': "import '../domain'\nimport '@anytype-calendar/kernel/application'\n",
  'packages/auth/infrastructure/index.ts': "import '../domain'\nimport '@ablunier/anytype-client'\n",
  'packages/kernel/application/index.ts': 'export const kernel = 1\n',
  'packages/feeds/domain/index.ts': 'export const feedsDomain = 1\n',
  'packages/feeds/infrastructure/index.ts': "import '../domain'\nimport 'ical.js'\n",
  'apps/desktop/src/main/composition.ts':
    "import '@anytype-calendar/auth/application'\nimport '@anytype-calendar/auth/infrastructure'\n",
  'apps/desktop/src/main/index.ts': "import './composition'\nimport 'electron'\n",
  'apps/desktop/src/main/loop-b.ts': "import './loop-a'\n",
  'apps/desktop/src/renderer/src/test/render.tsx': "import '@testing-library/react'\n",
  'apps/desktop/src/renderer/src/App.tsx': "import 'react'\n",
}

let violations: CruiseViolation[]

beforeAll(() => {
  violations = cruise(
    { ...green, ...Object.fromEntries(Object.entries(red).map(([path, { source }]) => [path, `${source}\n`])) },
    ['left-pad', 'react', 'electron', 'vitest', 'ical.js', '@ablunier/anytype-client', '@testing-library/react'],
  )
})

test.each(Object.entries(red))('%s breaks its rule', (path, { rule }) => {
  expect(rulesBrokenBy(violations, path)).toContain(rule)
})

test('code that follows the layering breaks none', () => {
  // loop-b closes the cycle loop-a opens, so it is reported with it.
  const greenPaths = Object.keys(green).filter((path) => path !== 'apps/desktop/src/main/loop-b.ts')
  expect(violations.filter((v) => greenPaths.includes(v.from))).toEqual([])
})
