/* What the calendar's sidebar hides and folds. A Hidden source is still read: its events are
 * dropped from what is drawn, so showing it again needs no request. Sources go by
 * `CalendarSource.key` and `CalendarSubscription.key`, which `CalendarEvent.type` carries too. */

import { usePendingPushedState } from '@renderer/hooks/usePendingPushedState'
import { subscriptionKeysFor } from '@renderer/snapshots/feeds'
import { isOnboarded, selectedSourceKeys } from '@renderer/snapshots/schema'
import type { CalendarEvent } from '@renderer/types'
import type { CalendarVisibilitySnapshot, FeedsSnapshot, SchemaSelectionSnapshot } from '@shared/ipc'
import { useMemo } from 'react'

export type SourceVisibility = 'shown' | 'hidden' | 'mixed'

export interface HiddenAnswers {
  /** Whether all, none or some of these sources are shown; none at all counts as shown. */
  stateOf: (keys: string[]) => SourceVisibility
  /**
   * The events of the sources not Hidden, each object once, as its lowest-ranked source places
   * it. A type ranks before a query, so one a shown query brings is still drawn when its type
   * is Hidden, and as the type places it otherwise.
   */
  drawn: (events: CalendarEvent[]) => CalendarEvent[]
}

export interface CalendarVisibility extends HiddenAnswers {
  sidebarCollapsed: boolean
  /** A folded space keeps its sources' rows out of the sidebar, and hides none of them. */
  isFolded: (spaceKey: string) => boolean
  /** Shows the sources when every one is Hidden, and otherwise hides them all. */
  toggle: (keys: string[]) => void
  /** Unlike `toggle`, also reaches sources that have not been read yet. */
  showAll: () => void
  toggleFolded: (spaceKey: string) => void
  toggleSidebar: () => void
}

export interface CalendarVisibilityRead {
  selection: SchemaSelectionSnapshot | undefined
  feeds: FeedsSnapshot | undefined
}

const SHOWING_EVERYTHING: CalendarVisibilitySnapshot = { hidden: [], collapsed: false, collapsedSpaces: [] }

export function useCalendarVisibility({ selection, feeds }: CalendarVisibilityRead): CalendarVisibility {
  const [saved, change] = usePendingPushedState(window.api.calendarVisibility, () => SHOWING_EVERYTHING)
  const answers = useMemo(() => hiddenAnswers(saved.hidden), [saved.hidden])

  /* A Hidden source no longer on the calendar is forgotten by the next toggle. The saved
   * Selection says which are, not the synced sources: before a sync has been read there are
   * none, and every Hidden source would be forgotten. */
  const remembered = (hidden: string[]): string[] => {
    if (!selection || !isOnboarded(selection) || !feeds) return hidden
    const onCalendar = new Set([...selectedSourceKeys(selection), ...subscriptionKeysFor(feeds)])
    return hidden.filter((key) => onCalendar.has(key))
  }

  return {
    ...answers,
    sidebarCollapsed: saved.collapsed,
    isFolded: (spaceKey) => saved.collapsedSpaces.includes(spaceKey),
    toggle: (keys) =>
      change((current) => {
        const hidden = new Set(current.hidden)
        const show = hiddenAnswers(current.hidden).stateOf(keys) === 'hidden'
        for (const key of keys) {
          if (show) hidden.delete(key)
          else hidden.add(key)
        }
        return { ...current, hidden: remembered([...hidden]) }
      }),
    showAll: () => change((current) => ({ ...current, hidden: [] })),
    toggleFolded: (spaceKey) =>
      change((current) => ({
        ...current,
        collapsedSpaces: current.collapsedSpaces.includes(spaceKey)
          ? current.collapsedSpaces.filter((key) => key !== spaceKey)
          : [...current.collapsedSpaces, spaceKey],
      })),
    toggleSidebar: () => change((current) => ({ ...current, collapsed: !current.collapsed })),
  }
}

/** The part of `CalendarVisibility` that follows from the Hidden keys alone. */
export function hiddenAnswers(hiddenKeys: readonly string[]): HiddenAnswers {
  const hidden = new Set(hiddenKeys)
  return {
    stateOf: (keys) => {
      const count = keys.filter((key) => hidden.has(key)).length
      if (count === 0) return 'shown'
      return count === keys.length ? 'hidden' : 'mixed'
    },
    drawn: (events) => {
      const shown = hidden.size === 0 ? events : events.filter(({ type }) => !hidden.has(type))
      const first = new Map<string, number>()
      for (const event of shown) {
        const key = objectKey(event)
        const rank = first.get(key)
        if (rank === undefined || event.rank < rank) first.set(key, event.rank)
      }
      const drawn = new Set<string>()
      return shown.filter((event) => {
        const key = objectKey(event)
        if (event.rank !== first.get(key) || drawn.has(key)) return false
        drawn.add(key)
        return true
      })
    },
  }
}

/** Space ids and object ids never contain a newline, so the pair cannot collide. */
export function objectKey({ space, id }: CalendarEvent): string {
  return `${space}\n${id}`
}
