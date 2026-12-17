import { expect, test } from 'vitest'
import { lintWithRule } from '../support/biome'

const rule = 'lint/style/useConsistentTypeDefinitions'

test('reports an object type written as a type alias, exported or not', () => {
  const { reported } = lintWithRule(rule, {
    'packages/feeds/domain/model/a.ts': "export type FeedsDuplicateFailure = { failure: 'duplicate'; name: string }\n",
    'apps/desktop/src/main/b.ts': 'type Reply = { status: number }\nexport const reply = (r: Reply) => r\n',
  })
  expect(reported.sort()).toEqual(['apps/desktop/src/main/b.ts', 'packages/feeds/domain/model/a.ts'])
})

test('passes interfaces, and type aliases for unions and everything else', () => {
  const { reported } = lintWithRule(rule, {
    'packages/feeds/domain/model/a.ts': [
      "export interface FeedsDuplicateFailure { failure: 'duplicate'; name: string }",
      'export type FeedsAddOutcome = { ok: true; id: string } | ({ ok: false } & FeedsDuplicateFailure)',
      'export type FeedsGrant = { all: boolean } | null',
      "export type FeedsKind = 'ics' | 'webcal'",
      '',
    ].join('\n'),
  })
  expect(reported).toEqual([])
})
