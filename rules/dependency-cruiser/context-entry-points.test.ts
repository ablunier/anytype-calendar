import { beforeAll, expect, test } from 'vitest'
import { type CruiseViolation, cruise, rulesBrokenBy } from '../support/dependency-cruiser'

const main = 'apps/desktop/src/main'
const context = {
  'packages/auth/domain/index.ts': "export * from './model/session'\n",
  'packages/auth/domain/model/session.ts': 'export const authSession = 1\n',
  'packages/auth/application/index.ts': "import '../domain'\nexport const authApplication = 1\n",
}
let violations: CruiseViolation[]

beforeAll(() => {
  violations = cruise({
    ...context,
    [`${main}/deep.ts`]: "import '../../../../packages/auth/domain/model/session'\n",
    [`${main}/relative.ts`]: "import '../../../../packages/auth/domain'\n",
    [`${main}/alias.ts`]: "import '@anytype-calendar/auth/domain'\nimport '@anytype-calendar/auth/application'\n",
  })
})

test('reports a module inside a layer imported from outside the context', () => {
  expect(rulesBrokenBy(violations, `${main}/deep.ts`)).toContain('context-entry-points-only')
})

test('reports a relative path into a context from outside it', () => {
  expect(rulesBrokenBy(violations, `${main}/relative.ts`)).toContain('context-through-its-alias')
  expect(rulesBrokenBy(violations, `${main}/relative.ts`)).not.toContain('context-entry-points-only')
})

test('passes the layer entry points through the alias', () => {
  expect(rulesBrokenBy(violations, `${main}/alias.ts`)).toEqual([])
})
