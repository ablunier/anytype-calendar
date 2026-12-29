import { expect, test } from 'vitest'
import { lintRuleBaseline, lintWithRule } from '../support/biome'

const rule = 'lint/style/noDefaultExport'
const renderer = 'apps/desktop/src/renderer/src'

test('reports a default export in the renderer', () => {
  const { reported } = lintWithRule(rule, {
    [`${renderer}/screens/calendar/A.tsx`]: 'export default function A() {\n  return null\n}\n',
    [`${renderer}/dates/b.ts`]: 'const b = 1\nexport default b\n',
  })
  expect(reported.sort()).toEqual([`${renderer}/dates/b.ts`, `${renderer}/screens/calendar/A.tsx`])
})

test('passes named exports, and the config files outside the renderer that need a default', () => {
  const { reported } = lintWithRule(rule, {
    [`${renderer}/screens/calendar/A.tsx`]: 'export function A() {\n  return null\n}\n',
    'apps/desktop/playwright.config.ts': 'export default {}\n',
  })
  expect(reported).toEqual([])
})

test('every file of its baseline still breaks it', () => {
  const { reported, baseline } = lintRuleBaseline(rule)
  expect(new Set(reported)).toEqual(new Set(baseline))
})
