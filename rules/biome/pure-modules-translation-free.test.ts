import { expect, test } from 'vitest'
import { lintWithPlugin } from '../support/biome'

const plugin = 'pure-modules-translation-free'
const renderer = 'apps/desktop/src/renderer/src'
const lib = `${renderer}/lib`
const month = `${renderer}/screens/calendar/month`

test('reports a pure module that reaches for translations, in lib/ or beside a view', () => {
  const { reported } = lintWithPlugin(plugin, {
    [`${lib}/a.ts`]: "import type { TFunction } from 'i18next'\nexport type A = TFunction\n",
    [`${lib}/b.ts`]: "import { useTranslation } from 'react-i18next'\nexport const b = useTranslation\n",
    [`${month}/c.ts`]: "import en from '@renderer/i18n/locales/en.json'\nexport const c = en\n",
    [`${month}/user-menu.ts`]: "import type { TFunction } from 'i18next'\nexport type A = TFunction\n",
    [`${renderer}/i18n/locale.ts`]: "import type { TFunction } from 'i18next'\nexport type A = TFunction\n",
    [`${renderer}/i18n/json.ts`]: "import en from './locales/en.json'\nexport const a = en\n",
    [`${renderer}/i18n/setup.ts`]: "import { i18n } from './index'\nexport const a = i18n\n",
    [`${renderer}/i18n/resources.ts`]: "export const a = () => import('./options')\n",
  })
  expect(reported.sort()).toEqual([
    `${renderer}/i18n/json.ts`,
    `${renderer}/i18n/locale.ts`,
    `${renderer}/i18n/resources.ts`,
    `${renderer}/i18n/setup.ts`,
    `${lib}/a.ts`,
    `${lib}/b.ts`,
    `${month}/c.ts`,
    `${month}/user-menu.ts`,
  ])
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
    [`${lib}/calendar.ts`]: "import { addDays } from './dates'\nexport const a = addDays\n",
    [`${lib}/c.ts`]: "import type { Locale } from '@renderer/i18n/locale'\nexport type A = Locale\n",
    [`${month}/index.ts`]: "import { a } from './options'\nimport { b } from './index'\nexport const c = [a, b]\n",
    [`${month}/X.tsx`]: "import { useTranslation } from 'react-i18next'\nexport const a = useTranslation\n",
  })
  expect(reported).toEqual([])
})
