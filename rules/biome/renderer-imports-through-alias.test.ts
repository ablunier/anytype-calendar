import { expect, test } from 'vitest'
import { lintWithPlugin } from '../support/biome'

const plugin = 'renderer-imports-through-alias'
const screens = 'apps/desktop/src/renderer/src/screens/calendar'

test('reports every kind of import that climbs out of its directory', () => {
  const { reported } = lintWithPlugin(plugin, {
    [`${screens}/Import.tsx`]: "import { addDays } from '../../lib/calendar'\nexport const a = addDays\n",
    [`${screens}/Type.tsx`]: "import type { Space } from '../../types'\nexport type A = Space\n",
    [`${screens}/Reexport.tsx`]: "export { Button } from '../../components/ui'\n",
    [`${screens}/Dynamic.tsx`]: "export const load = () => import('../config/ConfigScreen')\n",
  })
  expect(reported.sort()).toEqual([
    `${screens}/Dynamic.tsx`,
    `${screens}/Import.tsx`,
    `${screens}/Reexport.tsx`,
    `${screens}/Type.tsx`,
  ])
})

test('passes the alias and same-directory imports, and leaves code outside the renderer alone', () => {
  const { reported } = lintWithPlugin(plugin, {
    [`${screens}/Alias.tsx`]:
      "import { addDays } from '@renderer/lib/calendar'\nimport { EventChip } from './EventChip'\nexport const a = [addDays, EventChip]\n",
    'apps/desktop/src/main/events/x.ts': "import { a } from '../context-links'\nexport const b = a\n",
  })
  expect(reported).toEqual([])
})
