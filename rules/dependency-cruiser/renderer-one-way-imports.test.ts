import { beforeAll, expect, test } from 'vitest'
import { type CruiseViolation, cruise, rulesBrokenBy } from '../support/dependency-cruiser'

const renderer = 'apps/desktop/src/renderer/src'

const red: Record<string, { rule: string; source: string }> = {
  [`${renderer}/screens/config/relative.ts`]: {
    rule: 'renderer-screens-never-import-each-other',
    source: "import '../calendar/visibility'",
  },
  [`${renderer}/screens/onboarding/aliased.ts`]: {
    rule: 'renderer-screens-never-import-each-other',
    source: "import type { A } from '@renderer/screens/calendar/visibility'\nexport type B = A",
  },
  [`${renderer}/components/ui/screen.ts`]: {
    rule: 'renderer-shared-never-imports-screens',
    source: "import '@renderer/screens/calendar/visibility'",
  },
  [`${renderer}/reload-screen.ts`]: {
    rule: 'renderer-shared-never-imports-screens',
    source: "import './screens/calendar/visibility'",
  },
  [`${renderer}/hooks/root.ts`]: { rule: 'renderer-nothing-imports-the-app-root', source: "import '@renderer/App'" },
  [`${renderer}/screens/auth/root.ts`]: {
    rule: 'renderer-nothing-imports-the-app-root',
    source: "import '../../main'",
  },
}

const green: Record<string, string> = {
  [`${renderer}/screens/calendar/visibility.ts`]: 'export type A = 1\n',
  [`${renderer}/screens/calendar/sidebar/tree.ts`]:
    "import '@renderer/screens/calendar/visibility'\nimport '@renderer/dates/dates'\n",
  [`${renderer}/dates/dates.ts`]: 'export const dates = 1\n',
  [`${renderer}/App.tsx`]: "import './screens/calendar/sidebar/tree'\nimport './dates/dates'\n",
  [`${renderer}/main.tsx`]: "import './App'\n",
}

let violations: CruiseViolation[]

beforeAll(() => {
  violations = cruise({
    ...green,
    ...Object.fromEntries(Object.entries(red).map(([path, { source }]) => [path, `${source}\n`])),
  })
})

test.each(Object.entries(red))('%s breaks its rule', (path, { rule }) => {
  expect(rulesBrokenBy(violations, path)).toContain(rule)
})

test('imports that point down from the app root break none', () => {
  expect(violations.filter((v) => Object.hasOwn(green, v.from))).toEqual([])
})
