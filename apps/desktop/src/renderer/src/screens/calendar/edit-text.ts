import { eventName } from '@renderer/screens/calendar/event/drawn-event-text'
import type { EditAccess } from '@renderer/types'
import type { EventsEditResult } from '@shared/ipc'
import type { TFunction } from 'i18next'

function editFailureText(t: TFunction, result: Exclude<EventsEditResult, { ok: true }>): string {
  switch (result.failure) {
    case 'unauthorized':
      return t('calendar.edit.failure.unauthorized')
    case 'not-granted':
      return t('calendar.edit.failure.notGranted')
    case 'rate-limited':
      return t('calendar.edit.failure.rateLimited')
    case 'unsupported':
      return t('calendar.edit.failure.unsupported')
    case 'unreachable':
      return t('calendar.edit.failure.unreachable')
    case 'gone':
      return t('calendar.edit.failure.gone')
    case 'invalid':
      return t('calendar.edit.failure.invalid')
    case 'rejected':
      return result.message === ''
        ? t('calendar.edit.failure.rejectedSilently')
        : t('calendar.edit.failure.rejected', { message: result.message })
  }
}

/** What went wrong with an edit, for the toast that reports it; null when nothing did. */
export function editProblemText(t: TFunction, result: EventsEditResult): string | null {
  return result.ok ? null : editFailureText(t, result)
}

/**
 * What went wrong with creating an object; null when nothing did. It names the object, since the
 * toast can come up after its dialog was cancelled, over the dialog of another.
 */
export function createProblemText(t: TFunction, name: string, result: EventsEditResult): string | null {
  const named = eventName(t, name)
  if (!result.ok) return t('calendar.create.notCreated', { name: named, reason: editFailureText(t, result) })
  if (!result.collection) return null
  const reason = editFailureText(t, { ok: false, ...result.collection })
  return t('calendar.create.notAdded', { name: named, reason })
}

/** Why the calendar cannot edit; null when it can. */
export function readOnlyText(t: TFunction, access: EditAccess): string | null {
  switch (access) {
    case 'editable':
      return null
    case 'read-only':
      return t('calendar.edit.readOnly.key')
    case 'checking':
      return t('calendar.edit.readOnly.checking')
  }
}
