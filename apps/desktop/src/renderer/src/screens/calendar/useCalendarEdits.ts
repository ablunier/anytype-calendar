import {
  createRequestFor,
  moveRequestFor,
  resizeRequestFor,
  resizeStartRequestFor,
  setDoneRequestFor,
} from '@renderer/snapshots/events'
import type { CalendarEvent, CalendarSlot, CalendarSource, EditAccess } from '@renderer/types'
import type { EventsCreateRequest, EventsEditResult, EventsRescheduleRequest, EventsSetDoneRequest } from '@shared/ipc'
import { useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { createProblemText, editProblemText, readOnlyText } from './edit-text'

export interface CalendarEditRequests {
  editAccess: EditAccess
  onReschedule: (request: EventsRescheduleRequest) => Promise<EventsEditResult>
  onCreate: (request: EventsCreateRequest) => Promise<EventsEditResult>
  onSetDone: (request: EventsSetDoneRequest) => Promise<EventsEditResult>
}

export interface CalendarEdits {
  /** Why the calendar cannot write to Anytype; null when it can. */
  readOnlyReason: string | null
  /** `id` tells apart two toasts that say the same. */
  toast: { id: number; message: string } | null
  say: (message: string) => void
  dismissToast: () => void
  /** `slot` is where it now starts. */
  move: (event: CalendarEvent, slot: CalendarSlot) => void
  /** `slot` is where it now ends. */
  resize: (event: CalendarEvent, slot: CalendarSlot) => void
  /** `slot` is where it now starts, its end staying where it is. */
  resizeStart: (event: CalendarEvent, slot: CalendarSlot) => void
  reschedule: (request: EventsRescheduleRequest) => void
  setDone: (event: CalendarEvent, done: boolean) => void
  /** Resolves whether the object was created. */
  create: (type: CalendarSource, name: string, slot: CalendarSlot, collectionId: string | null) => Promise<boolean>
}

/**
 * An edit that fails says why in a toast, since the object has already gone back to where it
 * was. The toast outlives a change of span: it reports an edit, wherever the calendar has moved.
 */
export function useCalendarEdits({
  editAccess,
  onReschedule,
  onCreate,
  onSetDone,
}: CalendarEditRequests): CalendarEdits {
  const { t } = useTranslation()
  const [toast, setToast] = useState<CalendarEdits['toast']>(null)

  const say = (message: string): void => setToast((last) => ({ id: (last?.id ?? 0) + 1, message }))
  const dismissToast = useCallback(() => setToast(null), [])

  /** Resolves whether the edit landed, having said what went wrong; `problemText` is null when nothing did. */
  const edit = async (
    request: Promise<EventsEditResult>,
    problemText = (result: EventsEditResult) => editProblemText(t, result),
  ): Promise<boolean> => {
    let result: EventsEditResult
    try {
      result = await request
    } catch {
      result = { ok: false, failure: 'unreachable' }
    }
    const problem = problemText(result)
    if (problem !== null) say(problem)
    return result.ok
  }

  const reschedule = (request: EventsRescheduleRequest): void => void edit(onReschedule(request))

  return {
    readOnlyReason: readOnlyText(t, editAccess),
    toast,
    say,
    dismissToast,
    move: (event, slot) => reschedule(moveRequestFor(event, slot)),
    resize: (event, slot) => reschedule(resizeRequestFor(event, slot)),
    resizeStart: (event, slot) => reschedule(resizeStartRequestFor(event, slot)),
    reschedule,
    setDone: (event, done) => void edit(onSetDone(setDoneRequestFor(event, done))),
    create: (type, name, slot, collectionId) =>
      edit(onCreate(createRequestFor(type, name, slot, collectionId)), (result) => createProblemText(t, name, result)),
  }
}
