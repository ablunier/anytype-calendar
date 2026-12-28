import { expect, test } from 'vitest'
import { lintWithPlugin } from '../support/biome'

const plugin = 'pure-modules-translation-free'
const lib = 'apps/desktop/src/renderer/src/lib'

test('reports a pure lib/ module that reaches for translations', () => {
  const { reported } = lintWithPlugin(plugin, {
    [`${lib}/a.ts`]: "import type { TFunction } from 'i18next'\nexport type A = TFunction\n",
    [`${lib}/b.ts`]: "import { useTranslation } from 'react-i18next'\nexport const b = useTranslation\n",
    [`${lib}/c.ts`]: "import en from '@renderer/i18n/locales/en.json'\nexport const c = en\n",
  })
  expect(reported.sort()).toEqual([`${lib}/a.ts`, `${lib}/b.ts`, `${lib}/c.ts`])
})

test('passes the *-text.ts modules, lib/ tests and modules outside lib/', () => {
  const { reported } = lintWithPlugin(plugin, {
    [`${lib}/sync-text.ts`]: "import type { TFunction } from 'i18next'\nexport type A = TFunction\n",
    [`${lib}/feed-text.test.ts`]: "import { createInstance } from 'i18next'\nexport const a = createInstance\n",
    [`${lib}/calendar.ts`]: "import { addDays } from './dates'\nexport const a = addDays\n",
    'apps/desktop/src/renderer/src/screens/calendar/X.tsx':
      "import { useTranslation } from 'react-i18next'\nexport const a = useTranslation\n",
  })
  expect(reported).toEqual([])
})
