import { expect, test } from 'vitest'
import { cruise, rulesBrokenBy } from '../support/dependency-cruiser'

const rule = 'context-links-no-node-core'

test('reports Node core in context-links.ts, and only there', () => {
  const violations = cruise({
    'apps/desktop/src/main/context-links.ts': "import { setTimeout } from 'node:timers'\nexport const a = setTimeout\n",
    'apps/desktop/src/main/atomic-file.ts': "import { rename } from 'node:fs/promises'\nexport const a = rename\n",
  })
  expect(rulesBrokenBy(violations, 'apps/desktop/src/main/context-links.ts')).toContain(rule)
  expect(rulesBrokenBy(violations, 'apps/desktop/src/main/atomic-file.ts')).not.toContain(rule)
})
