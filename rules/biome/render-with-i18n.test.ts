import { expect, test } from 'vitest'
import { lintWithPlugin } from '../support/biome'

const plugin = 'render-with-i18n'
const renderer = 'apps/desktop/src/renderer/src'

test("reports a component or hook test that imports Testing Library's render", () => {
  const { reported } = lintWithPlugin(plugin, {
    [`${renderer}/screens/calendar/A.test.tsx`]:
      "import { render, screen } from '@testing-library/react'\nexport const a = [render, screen]\n",
    [`${renderer}/hooks/useA.test.ts`]:
      "import { render as draw } from '@testing-library/react'\nexport const a = draw\n",
    [`${renderer}/screens/calendar/useB.test.ts`]:
      "import { render } from '@testing-library/react'\nexport const a = render\n",
  })
  expect(reported.sort()).toEqual([
    `${renderer}/hooks/useA.test.ts`,
    `${renderer}/screens/calendar/A.test.tsx`,
    `${renderer}/screens/calendar/useB.test.ts`,
  ])
})

test('passes renderWithI18n, renderHook, and the helper that wraps render', () => {
  const { reported } = lintWithPlugin(plugin, {
    [`${renderer}/screens/calendar/A.test.tsx`]: [
      "import { renderHook, screen } from '@testing-library/react'",
      "import { renderWithI18n } from '@renderer/test/render'",
      'export const a = [renderHook, screen, renderWithI18n]',
      '',
    ].join('\n'),
    [`${renderer}/test/render.tsx`]: "import { render } from '@testing-library/react'\nexport const a = render\n",
  })
  expect(reported).toEqual([])
})
