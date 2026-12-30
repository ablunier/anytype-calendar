import { hasOwnEnd } from '@renderer/snapshots/events'
import type { CalendarEvent, CalendarSource, CategoryHue } from '@renderer/types'
import type { TFunction } from 'i18next'
import { objectKey } from './object-key'

export interface DrawnEvent {
  key: string
  name: string
  hue: CategoryHue
  movable: boolean
  resizable: boolean
}

export function eventName(t: TFunction, title: string): string {
  return title || t('common.untitled')
}

/** `source` is absent for a feed's event, and for one whose type is no longer read. */
export function drawnEvent(t: TFunction, event: CalendarEvent, source: CalendarSource | undefined): DrawnEvent {
  const movable = event.feed === undefined
  return {
    key: objectKey(event),
    name: eventName(t, event.title),
    hue: event.category ?? source?.category ?? 'graphite',
    movable,
    resizable: movable && source !== undefined && hasOwnEnd(source),
  }
}
