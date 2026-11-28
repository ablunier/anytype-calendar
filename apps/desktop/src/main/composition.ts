import { join } from 'node:path'
import { composeAnytype } from './anytype/compose-anytype'
import { appConfigStore } from './app-config-file'
import { atomicFileAt } from './atomic-file'
import { composeAuth } from './auth/compose-auth'
import { linkContexts } from './context-links'
import { followAgendaLength } from './events/agenda-length'
import { composeEvents } from './events/compose-events'
import { defaultEventsSpan } from './events/default-span'
import { eventsSourcesFor } from './events/event-sources'
import { composeFeeds } from './feeds/compose-feeds'
import type { CalendarPlatform } from './platform'
import { composePreferences } from './preferences/compose-preferences'
import { composeSchema } from './schema/compose-schema'
import { composeUpdates } from './updates/compose-updates'

export type CalendarServices = ReturnType<typeof composeServices>

/**
 * Each context's module chooses its adapters; this calls them all, once the app is ready:
 * safeStorage needs that.
 */
export function composeServices(platform: CalendarPlatform) {
  const anytype = composeAnytype()
  const auth = composeAuth(anytype, platform)
  const { apiKeys } = auth

  // One file holds every non-secret setting: the schema selection, the preferences, and
  // anything added later. The fake account's ids are not the real one's, so it gets its own
  // file, like the credential.
  const appConfig = appConfigStore(
    atomicFileAt(
      join(platform.userDataPath, anytype.kind === 'fake' ? 'app-config-fake.json' : 'app-config.json'),
      0o644,
    ),
  )
  const preferences = composePreferences(appConfig)

  const schema = composeSchema({ anytype, apiKeys, appConfig })
  const events = composeEvents({
    anytype,
    apiKeys,
    // Adapts schema's stores to the selection port events declares.
    sources: { current: () => eventsSourcesFor(schema.schemaSelection.get(), schema.schemaState.get()) },
    defaultSpan: (today) =>
      defaultEventsSpan(
        preferences.calendarView.state.get(),
        today,
        preferences.weekStart.state.get(),
        preferences.agendaDays.state.get(),
      ),
  })
  followAgendaLength({ agendaDays: preferences.agendaDays.state, ...events })
  const feeds = composeFeeds({ anytype, platform, shownWindow: events.shownWindow })
  const updates = composeUpdates(appConfig, platform.appVersion)

  linkContexts({ ...auth, ...schema, ...events, showFeedsForSpan: feeds.showFeedsForSpan })

  return { auth, schema, events, feeds, preferences, updates }
}

/** Reads back what the last run kept: the session, the selection, the preferences and the feeds' copies. */
export async function restoreServices({ auth, schema, feeds, preferences }: CalendarServices): Promise<void> {
  // The span a launch opens on is read from these three, and restoring the session is what
  // starts that first load, so they have to be in place before it runs. The feeds are drawn
  // over that span too, before Anytype has been asked anything.
  await Promise.all([preferences.calendarView.load(), preferences.weekStart.load(), preferences.agendaDays.load()])
  feeds.showFeedsForSpan()
  await Promise.all([
    auth.restoreAuthSession.execute(),
    schema.loadSchemaSelection.execute(),
    preferences.theme.load(),
    preferences.language.load(),
    preferences.weekNumbers.load(),
    preferences.calendarVisibility.load(),
    preferences.timeFormat.load(),
    // Only the copies cached at the last read: the network is asked once a window is open.
    feeds.loadFeeds.execute(),
  ])
}
