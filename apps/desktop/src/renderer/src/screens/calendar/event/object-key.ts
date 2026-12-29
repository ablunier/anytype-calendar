import type { CalendarEvent } from '@renderer/types'

/** Space ids and object ids never contain a newline, so the pair cannot collide. */
export function objectKey({ space, id }: CalendarEvent): string {
  return `${space}\n${id}`
}
