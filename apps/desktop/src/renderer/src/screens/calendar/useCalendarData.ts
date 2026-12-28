import type { EventsAgendaDays, EventsSpan } from '@anytype-calendar/events/domain'
import { withDates } from '@renderer/lib/calendar'
import { eventsFor, localDate, shownSpanFor, spanStatusFor } from '@renderer/lib/events'
import { feedEventsFor, mergedEvents } from '@renderer/lib/feeds'
import {
  collectionsBySpaceFor,
  creatableTypesFor,
  selectionFor,
  spacesFor,
  tracksAnyType,
  typesFor,
} from '@renderer/lib/schema'
import { sourcesOnCalendar } from '@renderer/screens/calendar/sidebar/visibility'
import type {
  CalendarEvent,
  CalendarSelection,
  CalendarSource,
  CalendarView,
  Collection,
  Space,
  SyncView,
} from '@renderer/types'
import type { EventsSnapshot, FeedsSnapshot, SchemaSelectionSnapshot, SchemaSnapshot } from '@shared/ipc'
import { useMemo } from 'react'

export interface CalendarData {
  span: EventsSpan
  events: CalendarEvent[] | null
  status: SyncView
  types: CalendarSource[]
  spaces: Space[]
  selected: CalendarSelection
  sources: CalendarSource[]
  creatableTypes: CalendarSource[]
  collectionsBySpace: Map<string, Collection[]>
  tracksAnyType: boolean
}

interface Snapshots {
  schema?: SchemaSnapshot | undefined
  selection?: SchemaSelectionSnapshot | undefined
  events?: EventsSnapshot | undefined
  feeds?: FeedsSnapshot | undefined
}

/**
 * What the calendar draws, each value derived from the snapshots it depends on, so it stays the
 * same object until they change. Only `status` follows `now`.
 */
export function useCalendarData(
  { schema, selection, events, feeds }: Snapshots,
  view: CalendarView,
  agendaDays: EventsAgendaDays,
  now: number,
): CalendarData | null {
  const today = localDate(now)
  // eventsFor and feedEventsFor draw local times, so a change of zone must recompute them.
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone
  const fromSchema = useMemo(() => {
    if (!schema || !selection) return null
    const types = typesFor(schema)
    const selected = selectionFor(selection, types)
    const typesOnCalendar = withDates(types, selected.dates)
    return {
      types: typesOnCalendar,
      spaces: spacesFor(schema),
      selected,
      sources: sourcesOnCalendar(typesOnCalendar, selected),
      creatableTypes: creatableTypesFor(typesOnCalendar, selected),
      collectionsBySpace: collectionsBySpaceFor(schema),
      tracksAnyType: tracksAnyType(selection),
    }
  }, [schema, selection])

  const span = useMemo(
    () => (events ? shownSpanFor(events, view, today, agendaDays) : null),
    [events, view, today, agendaDays],
  )

  const status = events && span ? spanStatusFor(events, span, now) : null
  const failed = status?.state === 'error'

  // biome-ignore lint/correctness/useExhaustiveDependencies: timeZone is read through the local times these events are built with
  const merged = useMemo(() => {
    if (!events || !feeds || !span) return null
    const anytype = eventsFor(events, span)
    const feedEvents = feedEventsFor(feeds)
    if (anytype !== null) return mergedEvents(anytype, feedEvents)
    return !failed && feedEvents.length > 0 ? feedEvents : null
  }, [events, feeds, span, failed, timeZone])

  if (!fromSchema || !span || !status) return null
  return { ...fromSchema, span, status, events: merged }
}
