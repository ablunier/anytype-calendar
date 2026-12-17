import { expect, test } from 'vitest'
import { lintBaseline, lintWithPlugin } from '../support/biome'

const plugin = 'user-event-not-fire-event'
const screens = 'apps/desktop/src/renderer/src/screens/calendar'

test('reports a component or hook test that dispatches synthetic events', () => {
  const { reported } = lintWithPlugin(plugin, {
    [`${screens}/A.test.tsx`]:
      "import { fireEvent, screen } from '@testing-library/react'\nexport const a = [fireEvent, screen]\n",
    [`${screens}/B.test.tsx`]: "import { createEvent } from '@testing-library/dom'\nexport const a = createEvent\n",
    'apps/desktop/src/renderer/src/hooks/useA.test.ts':
      "import { fireEvent } from '@testing-library/react'\nexport const a = fireEvent\n",
  })
  expect(reported.sort()).toEqual(
    ['apps/desktop/src/renderer/src/hooks/useA.test.ts', `${screens}/A.test.tsx`, `${screens}/B.test.tsx`].sort(),
  )
})

test('passes user-event', () => {
  const { reported } = lintWithPlugin(plugin, {
    [`${screens}/A.test.tsx`]: [
      "import { screen } from '@testing-library/react'",
      "import userEvent from '@testing-library/user-event'",
      'export const a = [screen, userEvent]',
      '',
    ].join('\n'),
  })
  expect(reported).toEqual([])
})

test('every file of its baseline still breaks it', () => {
  const { reported, baseline } = lintBaseline(plugin)
  expect(new Set(reported)).toEqual(new Set(baseline))
})
