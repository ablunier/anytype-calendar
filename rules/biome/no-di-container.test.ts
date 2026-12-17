import { expect, test } from 'vitest'
import { lintWithRule } from '../support/biome'

const rule = 'lint/style/noRestrictedImports'

test('reports the DI containers docs/architecture.md turns down, anywhere', () => {
  const { reported } = lintWithRule(rule, {
    'packages/auth/application/a.ts': "import { injectable } from 'tsyringe'\nexport const a = injectable\n",
    'apps/desktop/src/main/b.ts': "import { Container } from 'inversify'\nexport const b = Container\n",
    'apps/desktop/src/main/c.ts': "import { createContainer } from 'awilix'\nexport const c = createContainer\n",
  })
  expect(reported.sort()).toEqual([
    'apps/desktop/src/main/b.ts',
    'apps/desktop/src/main/c.ts',
    'packages/auth/application/a.ts',
  ])
})

test('passes wiring by hand', () => {
  const { reported } = lintWithRule(rule, {
    'apps/desktop/src/main/composition.ts':
      "import { SubmitAuthCode } from '@anytype-calendar/auth/application'\nexport const a = SubmitAuthCode\n",
  })
  expect(reported).toEqual([])
})
