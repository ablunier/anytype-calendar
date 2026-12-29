import { expect, test } from 'vitest'
import { lintWithPlugin } from '../support/biome'

const plugin = 'pure-modules-translation-free'
const renderer = 'apps/desktop/src/renderer/src'
const dates = `${renderer}/dates`
const month = `${renderer}/screens/calendar/month`

test('reports a pure module that reaches for translations, wherever it sits', () => {
  const { reported } = lintWithPlugin(plugin, {
    [`${dates}/a.ts`]: "import type { TFunction } from 'i18next'\nexport type A = TFunction\n",
    [`${dates}/b.ts`]: "import { useTranslation } from 'react-i18next'\nexport const b = useTranslation\n",
    [`${month}/c.ts`]: "import en from '@renderer/i18n/locales/en.json'\nexport const c = en\n",
    [`${month}/user-menu.ts`]: "import type { TFunction } from 'i18next'\nexport type A = TFunction\n",
  })
  expect(reported.sort()).toEqual([`${dates}/a.ts`, `${dates}/b.ts`, `${month}/c.ts`, `${month}/user-menu.ts`])
})

test('passes the *-text.ts modules, tests, hooks, components and the i18n and test setup', () => {
  const translating = "import type { TFunction } from 'i18next'\nexport type A = TFunction\n"
  const { reported } = lintWithPlugin(plugin, {
    [`${renderer}/sync/sync-text.ts`]: translating,
    [`${month}/label-text.ts`]: translating,
    [`${renderer}/screens/config/feed-text.test.ts`]:
      "import { createInstance } from 'i18next'\nexport const a = createInstance\n",
    [`${renderer}/hooks/useA.ts`]: translating,
    [`${month}/useB.ts`]: translating,
    [`${renderer}/i18n/options.ts`]: translating,
    [`${renderer}/test/fixtures.ts`]: translating,
    [`${dates}/labels.ts`]: "import { addDays } from './dates'\nexport const a = addDays\n",
    [`${month}/X.tsx`]: "import { useTranslation } from 'react-i18next'\nexport const a = useTranslation\n",
  })
  expect(reported).toEqual([])
})
