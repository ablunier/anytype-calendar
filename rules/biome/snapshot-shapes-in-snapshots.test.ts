import { expect, test } from 'vitest'
import { lintWithPlugin } from '../support/biome'

const plugin = 'snapshot-shapes-in-snapshots'
const renderer = 'apps/desktop/src/renderer/src'

test('reports a renderer module outside the snapshot readers that imports a snapshot shape', () => {
  const { reported } = lintWithPlugin(plugin, {
    [`${renderer}/screens/calendar/A.tsx`]:
      "import type { EventsSnapshot } from '@shared/ipc'\nexport type A = EventsSnapshot\n",
    [`${renderer}/lib/calendar.ts`]:
      "import { type SessionSnapshot } from '@shared/ipc'\nexport type A = SessionSnapshot\n",
    [`${renderer}/components/app/B.tsx`]:
      "import type { CalendarApi, SchemaSelectionSnapshot } from '@shared/ipc'\nexport type A = [CalendarApi, SchemaSelectionSnapshot]\n",
  })
  expect(reported.sort()).toEqual([
    `${renderer}/components/app/B.tsx`,
    `${renderer}/lib/calendar.ts`,
    `${renderer}/screens/calendar/A.tsx`,
  ])
})

test('passes the snapshot readers, their tests, the hooks, other IPC types and main', () => {
  const imports =
    "import type { EventsSnapshot, FeedsSnapshot, SessionSnapshot } from '@shared/ipc'\nexport type A = [EventsSnapshot, FeedsSnapshot, SessionSnapshot]\n"
  const { reported } = lintWithPlugin(plugin, {
    [`${renderer}/snapshots/events.ts`]: imports,
    [`${renderer}/snapshots/schema.test.ts`]: imports,
    [`${renderer}/hooks/useFeeds.ts`]: imports,
    [`${renderer}/screens/calendar/useCalendarData.ts`]: imports,
    [`${renderer}/screens/calendar/useEvents.ts`]: imports,
    [`${renderer}/screens/calendar/useCalendarData.test.ts`]: imports,
    [`${renderer}/screens/config/X.tsx`]:
      "import type { LanguageSnapshot } from '@shared/ipc'\nexport type A = LanguageSnapshot\n",
    'apps/desktop/src/main/events/x.ts': imports,
  })
  expect(reported).toEqual([])
})
