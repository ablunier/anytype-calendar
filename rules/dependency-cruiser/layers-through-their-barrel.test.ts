import { beforeAll, expect, test } from 'vitest'
import { type CruiseViolation, cruise, rulesBrokenBy } from '../support/dependency-cruiser'

const rule = 'layers-through-their-barrel'
let violations: CruiseViolation[]

beforeAll(() => {
  violations = cruise({
    'packages/auth/domain/index.ts': "export * from './model/session'\nexport * from './model/access'\n",
    'packages/auth/domain/model/session.ts':
      "import { authAccess } from './access'\nexport const authSession = authAccess\n",
    'packages/auth/domain/model/access.ts': 'export const authAccess = 1\n',
    'packages/auth/application/deep.ts':
      "import { authSession } from '../domain/model/session'\nexport const a = authSession\n",
    'packages/auth/application/barrel.ts': "import { authSession } from '../domain'\nexport const a = authSession\n",
    'packages/auth/infrastructure/in-memory/deep.ts':
      "import { authSession } from '../../domain/model/session'\nexport const a = authSession\n",
  })
})

test("reports a layer that reaches into another layer's modules", () => {
  expect(rulesBrokenBy(violations, 'packages/auth/application/deep.ts')).toContain(rule)
  expect(rulesBrokenBy(violations, 'packages/auth/infrastructure/in-memory/deep.ts')).toContain(rule)
})

test("passes the other layer's barrel and imports inside one layer", () => {
  expect(rulesBrokenBy(violations, 'packages/auth/application/barrel.ts')).toEqual([])
  expect(rulesBrokenBy(violations, 'packages/auth/domain/model/session.ts')).toEqual([])
})
