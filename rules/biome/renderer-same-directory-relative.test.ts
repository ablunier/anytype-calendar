import { expect, test } from 'vitest'
import { lintWithPlugin } from '../support/biome'

const plugin = 'renderer-same-directory-relative'
const renderer = 'apps/desktop/src/renderer/src'

test('reports the alias used for a module in the same directory', () => {
  const { reported } = lintWithPlugin(plugin, {
    [`${renderer}/screens/calendar/Same.tsx`]:
      "import { EventChip } from '@renderer/screens/calendar/EventChip'\nexport const a = EventChip\n",
    [`${renderer}/dates/same.ts`]: "export { addDays } from '@renderer/dates/dates'\n",
    [`${renderer}/Root.tsx`]: "import App from '@renderer/App'\nexport const a = App\n",
  })
  expect(reported.sort()).toEqual([
    `${renderer}/Root.tsx`,
    `${renderer}/dates/same.ts`,
    `${renderer}/screens/calendar/Same.tsx`,
  ])
})

test('passes the alias for other directories, a deeper one included, and relative same-directory imports', () => {
  const { reported } = lintWithPlugin(plugin, {
    [`${renderer}/screens/calendar/Other.tsx`]: [
      "import { addDays } from '@renderer/dates/dates'",
      "import { Button } from '@renderer/components/ui'",
      "import { EventChip } from './EventChip'",
      'export const a = [addDays, Button, EventChip]',
      '',
    ].join('\n'),
    [`${renderer}/screens/Parent.tsx`]:
      "import { MonthGrid } from '@renderer/screens/calendar/MonthGrid'\nexport const a = MonthGrid\n",
    [`${renderer}/Root.tsx`]: "import { addDays } from '@renderer/dates/dates'\nexport const a = addDays\n",
  })
  expect(reported).toEqual([])
})
